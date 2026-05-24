const express = require('express');
const { getMongo, toObjectId, normalizeProduct } = require('../mongo');
const { localDateStr } = require('../utils');

const router = express.Router();

router.post('/purchase', async (req, res) => {
  const { product_id, quantity, unit_price, note } = req.body;
  const qty = Number(quantity);
  if (!product_id || !qty || qty <= 0) {
    return res.status(400).json({ error: 'Valid product and quantity required' });
  }

  const db = getMongo();
  const products = db.collection('products');
  const transactions = db.collection('transactions');

  const product = await products.findOne({ _id: toObjectId(product_id) });
  if (!product) return res.status(404).json({ error: 'Product not found' });

  const price = unit_price != null && unit_price !== '' ? Number(unit_price) : product.buying_price;
  const total = price * qty;
  const now = new Date();
  const created_at = now.toISOString();
  const created_date = localDateStr(now);

  const updated = await products.findOneAndUpdate(
    { _id: toObjectId(product_id) },
    {
      $inc: { quantity: qty },
      $set: { buying_price: price, updated_at },
    },
    { returnDocument: 'after' }
  );

  await transactions.insertOne({
    product_id: toObjectId(product_id),
    type: 'purchase',
    quantity: qty,
    unit_price: price,
    total,
    note: note || 'Stock purchase',
    created_at,
    created_date,
  });

  res.json(normalizeProduct(updated.value));
});

router.post('/reduce', async (req, res) => {
  const { product_id, quantity, note } = req.body;
  const qty = Number(quantity);
  if (!product_id || !qty || qty <= 0) {
    return res.status(400).json({ error: 'Valid product and quantity required' });
  }

  const db = getMongo();
  const products = db.collection('products');
  const transactions = db.collection('transactions');

  const product = await products.findOne({ _id: toObjectId(product_id) });
  if (!product) return res.status(404).json({ error: 'Product not found' });
  if (product.quantity < qty) {
    return res.status(400).json({ error: `Not enough stock. Available: ${product.quantity}` });
  }

  const now = new Date();
  const created_at = now.toISOString();
  const created_date = localDateStr(now);

  const updated = await products.findOneAndUpdate(
    { _id: toObjectId(product_id), quantity: { $gte: qty } },
    {
      $inc: { quantity: -qty },
      $set: { updated_at },
    },
    { returnDocument: 'after' }
  );

  await transactions.insertOne({
    product_id: toObjectId(product_id),
    type: 'sale',
    quantity: qty,
    unit_price: product.selling_price,
    total: product.selling_price * qty,
    note: note || 'Manual stock reduction',
    created_at,
    created_date,
  });

  res.json(normalizeProduct(updated.value));
});

module.exports = router;

const express = require('express');
const { getMongo, toObjectId, normalizeProduct, normalizeTransaction } = require('../mongo');
const { localDateStr } = require('../utils');

const router = express.Router();

router.get('/', async (req, res) => {
  const { search, category } = req.query;
  const db = getMongo();
  const products = db.collection('products');

  const filter = {};
  if (search) {
    filter.name = { $regex: search, $options: 'i' };
  }
  if (category && category !== 'All') {
    filter.category = category;
  }

  const docs = await products.find(filter).sort({ name: 1 }).toArray();
  res.json(docs.map(normalizeProduct));
});

router.get('/:id', async (req, res) => {
  const db = getMongo();
  const products = db.collection('products');
  const product = await products.findOne({ _id: toObjectId(req.params.id) });
  if (!product) return res.status(404).json({ error: 'Product not found' });
  res.json(normalizeProduct(product));
});

router.post('/', async (req, res) => {
  const { name, category, buying_price, selling_price, quantity, supplier, low_stock_threshold } = req.body;
  if (!name || !category) {
    return res.status(400).json({ error: 'Name and category are required' });
  }

  const qty = Number(quantity) || 0;
  const buy = Number(buying_price) || 0;
  const now = new Date();
  const created_at = now.toISOString();
  const created_date = localDateStr(now);

  const db = getMongo();
  const products = db.collection('products');
  const transactions = db.collection('transactions');

  const result = await products.insertOne({
    name: name.trim(),
    category,
    buying_price: buy,
    selling_price: Number(selling_price) || 0,
    quantity: qty,
    supplier: supplier?.trim() || null,
    low_stock_threshold: Number(low_stock_threshold) || 5,
    created_at,
    updated_at: created_at,
    created_date,
  });

  if (qty > 0) {
    await transactions.insertOne({
      product_id: result.insertedId,
      type: 'purchase',
      quantity: qty,
      unit_price: buy,
      total: buy * qty,
      note: 'Initial stock',
      created_at,
      created_date,
    });
  }

  const product = await products.findOne({ _id: result.insertedId });
  res.status(201).json(normalizeProduct(product));
});

router.put('/:id', async (req, res) => {
  const db = getMongo();
  const products = db.collection('products');
  const productId = toObjectId(req.params.id);
  const existing = await products.findOne({ _id: productId });
  if (!existing) return res.status(404).json({ error: 'Product not found' });

  const { name, category, buying_price, selling_price, supplier, low_stock_threshold } = req.body;
  const update = {
    updated_at: new Date().toISOString(),
  };

  if (name != null) update.name = name.trim();
  if (category != null) update.category = category;
  if (buying_price != null) update.buying_price = Number(buying_price);
  if (selling_price != null) update.selling_price = Number(selling_price);
  update.supplier = supplier?.trim() || null;
  if (low_stock_threshold != null) update.low_stock_threshold = Number(low_stock_threshold);

  const result = await products.findOneAndUpdate(
    { _id: productId },
    { $set: update },
    { returnDocument: 'after' }
  );

  res.json(normalizeProduct(result.value));
});

router.delete('/:id', async (req, res) => {
  const db = getMongo();
  const products = db.collection('products');
  const transactions = db.collection('transactions');
  const productId = toObjectId(req.params.id);

  const existing = await products.findOne({ _id: productId });
  if (!existing) return res.status(404).json({ error: 'Product not found' });

  await transactions.deleteMany({ product_id: productId });
  await products.deleteOne({ _id: productId });
  res.json({ success: true });
});

module.exports = router;

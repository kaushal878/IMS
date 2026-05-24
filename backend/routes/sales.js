const express = require('express');
const { getMongo, toObjectId, normalizeTransaction } = require('../mongo');
const { localDateStr } = require('../utils');

const router = express.Router();

router.post('/', async (req, res) => {
  const { product_id, quantity } = req.body;
  const qty = Number(quantity);
  if (!product_id || !qty || qty <= 0) {
    return res.status(400).json({ error: 'Select product and enter quantity' });
  }

  const db = getMongo();
  const products = db.collection('products');
  const transactions = db.collection('transactions');

  const product = await products.findOne({ _id: toObjectId(product_id) });
  if (!product) return res.status(404).json({ error: 'Product not found' });
  if (product.quantity < qty) {
    return res.status(400).json({ error: `Not enough stock. Available: ${product.quantity}` });
  }

  const unitPrice = product.selling_price;
  const total = unitPrice * qty;
  const now = new Date();
  const created_at = now.toISOString();
  const created_date = localDateStr(now);

  const updatedProduct = await products.findOneAndUpdate(
    { _id: toObjectId(product_id), quantity: { $gte: qty } },
    {
      $inc: { quantity: -qty },
      $set: { updated_at: created_at },
    },
    { returnDocument: 'after' }
  );

  if (!updatedProduct.value) {
    return res.status(400).json({ error: `Not enough stock. Available: ${product.quantity}` });
  }

  const info = await transactions.insertOne({
    product_id: toObjectId(product_id),
    type: 'sale',
    quantity: qty,
    unit_price: unitPrice,
    total,
    note: 'Daily sale',
    created_at,
    created_date,
  });

  const sale = await transactions.aggregate([
    { $match: { _id: info.insertedId } },
    {
      $lookup: {
        from: 'products',
        localField: 'product_id',
        foreignField: '_id',
        as: 'product',
      },
    },
    { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
    {
      $addFields: {
        product_name: '$product.name',
        category: '$product.category',
        buying_price: '$product.buying_price',
      },
    },
    { $project: { product: 0 } },
  ]).next();

  res.status(201).json(normalizeTransaction(sale));
});

router.get('/', async (req, res) => {
  const { date } = req.query;
  const day = date || localDateStr();
  const db = getMongo();
  const transactions = db.collection('transactions');

  const sales = await transactions.aggregate([
    { $match: { type: 'sale', created_date: day } },
    {
      $lookup: {
        from: 'products',
        localField: 'product_id',
        foreignField: '_id',
        as: 'product',
      },
    },
    { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
    {
      $addFields: {
        product_name: '$product.name',
        category: '$product.category',
        buying_price: '$product.buying_price',
      },
    },
    { $project: { product: 0 } },
    { $sort: { created_at: -1 } },
  ]).toArray();

  res.json({ date: day, sales: sales.map(normalizeTransaction) });
});

module.exports = router;

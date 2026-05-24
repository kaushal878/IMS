const express = require('express');
const { getMongo, normalizeTransaction } = require('../mongo');
const { localDateStr } = require('../utils');

const router = express.Router();

router.get('/daily', async (req, res) => {
  const date = req.query.date || localDateStr();
  const db = getMongo();
  const transactions = db.collection('transactions');

  const sales = await transactions
    .aggregate([
      { $match: { type: 'sale', created_date: date } },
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
    ])
    .toArray();

  let totalRevenue = 0;
  let totalCost = 0;
  for (const s of sales) {
    totalRevenue += s.total;
    totalCost += (s.buying_price || 0) * s.quantity;
  }

  res.json({
    date,
    sales: sales.map(normalizeTransaction),
    totalRevenue,
    estimatedProfit: totalRevenue - totalCost,
    transactionCount: sales.length,
  });
});

router.get('/low-stock', async (req, res) => {
  const db = getMongo();
  const products = db.collection('products');
  const items = await products
    .find({ $expr: { $lte: ['$quantity', '$low_stock_threshold'] } })
    .sort({ quantity: 1, name: 1 })
    .toArray();
  res.json(items);
});

router.get('/export/csv', async (req, res) => {
  const db = getMongo();
  const products = await db.collection('products').find().sort({ name: 1 }).toArray();
  const headers = ['id', 'name', 'category', 'buying_price', 'selling_price', 'quantity', 'supplier', 'low_stock_threshold'];
  const lines = [headers.join(',')];
  for (const p of products) {
    const normalized = { id: p._id.toString(), ...p };
    lines.push(headers.map((h) => `"${String(normalized[h] ?? '').replace(/"/g, '""')}"`).join(','));
  }
  const csv = lines.join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="inventory-backup.csv"');
  res.send(csv);
});

router.post('/import/csv', async (req, res) => {
  const { csv } = req.body;
  if (!csv || typeof csv !== 'string') {
    return res.status(400).json({ error: 'CSV data required' });
  }

  const lines = csv.trim().split(/\r?\n/);
  if (lines.length < 2) {
    return res.status(400).json({ error: 'CSV must have header and at least one row' });
  }

  const headers = lines[0].split(',').map((h) => h.replace(/^"|"$/g, '').trim());
  const required = ['name', 'category', 'buying_price', 'selling_price', 'quantity'];
  for (const r of required) {
    if (!headers.includes(r)) {
      return res.status(400).json({ error: `Missing column: ${r}` });
    }
  }

  const parseRow = (line) => {
    const cols = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        cols.push(cur.replace(/^"|"$/g, '').replace(/""/g, '"'));
        cur = '';
      } else {
        cur += ch;
      }
    }
    cols.push(cur.replace(/^"|"$/g, '').replace(/""/g, '"'));
    const row = {};
    headers.forEach((h, i) => { row[h] = cols[i]; });
    return row;
  };

  const now = new Date();
  const created_at = now.toISOString();
  const created_date = localDateStr(now);
  const db = getMongo();
  const products = db.collection('products');

  const seedItems = [];
  for (let i = 1; i < lines.length; i++) {
    const row = parseRow(lines[i]);
    if (!row.name) continue;
    seedItems.push({
      name: row.name,
      category: row.category || 'Other',
      buying_price: Number(row.buying_price) || 0,
      selling_price: Number(row.selling_price) || 0,
      quantity: Number(row.quantity) || 0,
      supplier: row.supplier || null,
      low_stock_threshold: Number(row.low_stock_threshold) || 5,
      created_at,
      updated_at: created_at,
      created_date,
    });
  }

  if (seedItems.length === 0) {
    return res.status(400).json({ error: 'No valid records found in CSV' });
  }

  try {
    const insertResult = await products.insertMany(seedItems);
    res.json({ success: true, imported: insertResult.insertedCount });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

module.exports = router;

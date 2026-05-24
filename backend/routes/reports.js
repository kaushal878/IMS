const express = require('express');
const { db } = require('../db');
const { localDateStr } = require('../utils');

const router = express.Router();

router.get('/daily', (req, res) => {
  const date = req.query.date || localDateStr();

  const sales = db.prepare(`
    SELECT t.*, p.name AS product_name, p.category, p.buying_price
    FROM transactions t
    JOIN products p ON p.id = t.product_id
    WHERE t.type = 'sale' AND date(t.created_at) = date(?)
    ORDER BY t.created_at DESC
  `).all(date);

  let totalRevenue = 0;
  let totalCost = 0;
  for (const s of sales) {
    totalRevenue += s.total;
    totalCost += s.buying_price * s.quantity;
  }

  res.json({
    date,
    sales,
    totalRevenue,
    estimatedProfit: totalRevenue - totalCost,
    transactionCount: sales.length,
  });
});

router.get('/low-stock', (req, res) => {
  const items = db.prepare(`
    SELECT * FROM products WHERE quantity <= low_stock_threshold
    ORDER BY quantity ASC, name ASC
  `).all();
  res.json(items);
});

router.get('/export/csv', (req, res) => {
  const products = db.prepare('SELECT * FROM products ORDER BY name').all();
  const headers = ['id', 'name', 'category', 'buying_price', 'selling_price', 'quantity', 'supplier', 'low_stock_threshold'];
  const lines = [headers.join(',')];
  for (const p of products) {
    lines.push(headers.map((h) => `"${String(p[h] ?? '').replace(/"/g, '""')}"`).join(','));
  }
  const csv = lines.join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="inventory-backup.csv"');
  res.send(csv);
});

router.post('/import/csv', (req, res) => {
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

  let imported = 0;
  const insert = db.prepare(`
    INSERT INTO products (name, category, buying_price, selling_price, quantity, supplier, low_stock_threshold)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const run = db.transaction(() => {
    for (let i = 1; i < lines.length; i++) {
      const row = parseRow(lines[i]);
      if (!row.name) continue;
      insert.run(
        row.name,
        row.category || 'Other',
        Number(row.buying_price) || 0,
        Number(row.selling_price) || 0,
        Number(row.quantity) || 0,
        row.supplier || null,
        Number(row.low_stock_threshold) || 5
      );
      imported++;
    }
  });

  try {
    run();
    res.json({ success: true, imported });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

module.exports = router;

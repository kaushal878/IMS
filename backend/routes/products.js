const express = require('express');
const { db } = require('../db');

const router = express.Router();

router.get('/', (req, res) => {
  const { search, category } = req.query;
  let sql = 'SELECT * FROM products WHERE 1=1';
  const params = [];

  if (search) {
    sql += ' AND name LIKE ?';
    params.push(`%${search}%`);
  }
  if (category && category !== 'All') {
    sql += ' AND category = ?';
    params.push(category);
  }
  sql += ' ORDER BY name ASC';

  const products = db.prepare(sql).all(...params);
  res.json(products);
});

router.get('/:id', (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found' });
  res.json(product);
});

router.post('/', (req, res) => {
  const { name, category, buying_price, selling_price, quantity, supplier, low_stock_threshold } = req.body;
  if (!name || !category) {
    return res.status(400).json({ error: 'Name and category are required' });
  }

  const qty = Number(quantity) || 0;
  const buy = Number(buying_price) || 0;

  const info = db.prepare(`
    INSERT INTO products (name, category, buying_price, selling_price, quantity, supplier, low_stock_threshold)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    name.trim(),
    category,
    buy,
    Number(selling_price) || 0,
    qty,
    supplier?.trim() || null,
    Number(low_stock_threshold) || 5
  );

  if (qty > 0) {
    db.prepare(`
      INSERT INTO transactions (product_id, type, quantity, unit_price, total, note)
      VALUES (?, 'purchase', ?, ?, ?, 'Initial stock')
    `).run(info.lastInsertRowid, qty, buy, buy * qty);
  }

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(product);
});

router.put('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Product not found' });

  const { name, category, buying_price, selling_price, supplier, low_stock_threshold } = req.body;

  db.prepare(`
    UPDATE products SET
      name = COALESCE(?, name),
      category = COALESCE(?, category),
      buying_price = COALESCE(?, buying_price),
      selling_price = COALESCE(?, selling_price),
      supplier = ?,
      low_stock_threshold = COALESCE(?, low_stock_threshold),
      updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `).run(
    name?.trim(),
    category,
    buying_price != null ? Number(buying_price) : null,
    selling_price != null ? Number(selling_price) : null,
    supplier?.trim() || null,
    low_stock_threshold != null ? Number(low_stock_threshold) : null,
    req.params.id
  );

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  res.json(product);
});

router.delete('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Product not found' });

  db.prepare('DELETE FROM transactions WHERE product_id = ?').run(req.params.id);
  db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;

const express = require('express');
const { db } = require('../db');
const { localDateStr } = require('../utils');

const router = express.Router();

router.post('/', (req, res) => {
  const { product_id, quantity } = req.body;
  const qty = Number(quantity);
  if (!product_id || !qty || qty <= 0) {
    return res.status(400).json({ error: 'Select product and enter quantity' });
  }

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(product_id);
  if (!product) return res.status(404).json({ error: 'Product not found' });
  if (product.quantity < qty) {
    return res.status(400).json({ error: `Not enough stock. Available: ${product.quantity}` });
  }

  const unitPrice = product.selling_price;
  const total = unitPrice * qty;

  let txId;
  const run = db.transaction(() => {
    db.prepare('UPDATE products SET quantity = quantity - ?, updated_at = datetime(\'now\', \'localtime\') WHERE id = ?')
      .run(qty, product_id);
    const info = db.prepare(`
      INSERT INTO transactions (product_id, type, quantity, unit_price, total, note)
      VALUES (?, 'sale', ?, ?, ?, 'Daily sale')
    `).run(product_id, qty, unitPrice, total);
    txId = info.lastInsertRowid;
  });

  run();

  const sale = db.prepare(`
    SELECT t.*, p.name AS product_name, p.category, p.buying_price
    FROM transactions t
    JOIN products p ON p.id = t.product_id
    WHERE t.id = ?
  `).get(txId);

  res.status(201).json(sale);
});

router.get('/', (req, res) => {
  const { date } = req.query;
  const day = date || localDateStr();

  const sales = db.prepare(`
    SELECT t.*, p.name AS product_name, p.category, p.buying_price
    FROM transactions t
    JOIN products p ON p.id = t.product_id
    WHERE t.type = 'sale' AND date(t.created_at) = date(?)
    ORDER BY t.created_at DESC
  `).all(day);

  res.json({ date: day, sales });
});

module.exports = router;

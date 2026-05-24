const express = require('express');
const { db } = require('../db');

const router = express.Router();

router.post('/purchase', (req, res) => {
  const { product_id, quantity, unit_price, note } = req.body;
  const qty = Number(quantity);
  if (!product_id || !qty || qty <= 0) {
    return res.status(400).json({ error: 'Valid product and quantity required' });
  }

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(product_id);
  if (!product) return res.status(404).json({ error: 'Product not found' });

  const price = unit_price != null && unit_price !== '' ? Number(unit_price) : product.buying_price;
  const total = price * qty;

  const run = db.transaction(() => {
    db.prepare('UPDATE products SET quantity = quantity + ?, buying_price = ?, updated_at = datetime(\'now\', \'localtime\') WHERE id = ?')
      .run(qty, price, product_id);
    db.prepare(`
      INSERT INTO transactions (product_id, type, quantity, unit_price, total, note)
      VALUES (?, 'purchase', ?, ?, ?, ?)
    `).run(product_id, qty, price, total, note || 'Stock purchase');
  });

  run();
  const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(product_id);
  res.json(updated);
});

router.post('/reduce', (req, res) => {
  const { product_id, quantity, note } = req.body;
  const qty = Number(quantity);
  if (!product_id || !qty || qty <= 0) {
    return res.status(400).json({ error: 'Valid product and quantity required' });
  }

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(product_id);
  if (!product) return res.status(404).json({ error: 'Product not found' });
  if (product.quantity < qty) {
    return res.status(400).json({ error: `Not enough stock. Available: ${product.quantity}` });
  }

  const run = db.transaction(() => {
    db.prepare('UPDATE products SET quantity = quantity - ?, updated_at = datetime(\'now\', \'localtime\') WHERE id = ?')
      .run(qty, product_id);
    db.prepare(`
      INSERT INTO transactions (product_id, type, quantity, unit_price, total, note)
      VALUES (?, 'sale', ?, ?, ?, ?)
    `).run(product_id, qty, product.selling_price, product.selling_price * qty, note || 'Manual stock reduction');
  });

  run();
  const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(product_id);
  res.json(updated);
});

module.exports = router;

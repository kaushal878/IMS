const express = require('express');
const { db } = require('../db');
const { localDateStr } = require('../utils');

const router = express.Router();

router.get('/', (req, res) => {
  const today = localDateStr();

  const totalProducts = db.prepare('SELECT COUNT(*) AS c FROM products').get().c;

  const stockValue = db.prepare(`
    SELECT COALESCE(SUM(quantity * buying_price), 0) AS value FROM products
  `).get().value;

  const todaySales = db.prepare(`
    SELECT COALESCE(SUM(total), 0) AS total FROM transactions
    WHERE type = 'sale' AND date(created_at) = date(?)
  `).get(today).total;

  const lowStock = db.prepare(`
    SELECT * FROM products WHERE quantity <= low_stock_threshold
    ORDER BY quantity ASC, name ASC
    LIMIT 20
  `).all();

  const recentSales = db.prepare(`
    SELECT t.*, p.name AS product_name
    FROM transactions t
    JOIN products p ON p.id = t.product_id
    WHERE t.type = 'sale'
    ORDER BY t.created_at DESC
    LIMIT 5
  `).all();

  res.json({
    totalProducts,
    stockValue,
    todaySales,
    lowStock,
    recentSales,
    today,
  });
});

module.exports = router;

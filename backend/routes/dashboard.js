const express = require('express');
const { getMongo, normalizeTransaction } = require('../mongo');
const { localDateStr } = require('../utils');

const router = express.Router();

router.get('/', async (req, res) => {
  const today = localDateStr();
  const db = getMongo();
  const products = db.collection('products');
  const transactions = db.collection('transactions');

  const totalProducts = await products.countDocuments();

  const stockValueResult = await products
    .aggregate([
      {
        $group: {
          _id: null,
          value: { $sum: { $multiply: ['$quantity', '$buying_price'] } },
        },
      },
    ])
    .toArray();
  const stockValue = stockValueResult[0]?.value || 0;

  const todaySalesResult = await transactions
    .aggregate([
      { $match: { type: 'sale', created_date: today } },
      { $group: { _id: null, total: { $sum: '$total' } } },
    ])
    .toArray();
  const todaySales = todaySalesResult[0]?.total || 0;

  const lowStock = await products
    .find({ $expr: { $lte: ['$quantity', '$low_stock_threshold'] } })
    .sort({ quantity: 1, name: 1 })
    .limit(20)
    .toArray();

  const recentSales = await transactions
    .aggregate([
      { $match: { type: 'sale' } },
      { $sort: { created_at: -1 } },
      { $limit: 5 },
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
        },
      },
      { $project: { product: 0 } },
    ])
    .toArray();

  res.json({
    totalProducts,
    stockValue,
    todaySales,
    lowStock,
    recentSales: recentSales.map(normalizeTransaction),
    today,
  });
});

module.exports = router;

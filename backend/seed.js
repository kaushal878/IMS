const { db } = require('./db');

const products = [
  { name: 'Sunflower Oil 1L', category: 'Kirana', buying_price: 180, selling_price: 210, quantity: 24, supplier: 'Pashupati Traders', low_stock_threshold: 5 },
  { name: 'Cement 50kg', category: 'Hardware', buying_price: 650, selling_price: 720, quantity: 40, supplier: 'Shivam Hardware', low_stock_threshold: 10 },
  { name: 'Men Cotton Shirt', category: 'Clothes', buying_price: 450, selling_price: 650, quantity: 15, supplier: 'Fashion Hub', low_stock_threshold: 3 },
  { name: 'Surf Excel 1kg', category: 'Kirana', buying_price: 220, selling_price: 250, quantity: 8, supplier: 'Local Distributor', low_stock_threshold: 5 },
  { name: 'PVC Pipe 2 inch', category: 'Hardware', buying_price: 320, selling_price: 380, quantity: 3, supplier: 'Plumbing Depot', low_stock_threshold: 5 },
  { name: 'School Notebook', category: 'Other', buying_price: 35, selling_price: 50, quantity: 100, supplier: 'Stationery Mart', low_stock_threshold: 20 },
];

const count = db.prepare('SELECT COUNT(*) AS c FROM products').get().c;
if (count > 0) {
  console.log('Database already has products. Skipping seed.');
  process.exit(0);
}

const insertProduct = db.prepare(`
  INSERT INTO products (name, category, buying_price, selling_price, quantity, supplier, low_stock_threshold)
  VALUES (@name, @category, @buying_price, @selling_price, @quantity, @supplier, @low_stock_threshold)
`);

const insertTx = db.prepare(`
  INSERT INTO transactions (product_id, type, quantity, unit_price, total, note)
  VALUES (@product_id, 'purchase', @quantity, @unit_price, @total, 'Opening stock')
`);

const seed = db.transaction(() => {
  for (const p of products) {
    const info = insertProduct.run(p);
    insertTx.run({
      product_id: info.lastInsertRowid,
      quantity: p.quantity,
      unit_price: p.buying_price,
      total: p.buying_price * p.quantity,
    });
  }
});

seed();
console.log(`Seeded ${products.length} sample products.`);
console.log('Default admin PIN: 1234 (change in Settings if you add that later)');

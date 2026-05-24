const { connectMongo, getMongo } = require('./mongo');
const { localDateStr } = require('./utils');

const products = [
  { name: 'Sunflower Oil 1L', category: 'Kirana', buying_price: 180, selling_price: 210, quantity: 24, supplier: 'Pashupati Traders', low_stock_threshold: 5 },
  { name: 'Cement 50kg', category: 'Hardware', buying_price: 650, selling_price: 720, quantity: 40, supplier: 'Shivam Hardware', low_stock_threshold: 10 },
  { name: 'Men Cotton Shirt', category: 'Clothes', buying_price: 450, selling_price: 650, quantity: 15, supplier: 'Fashion Hub', low_stock_threshold: 3 },
  { name: 'Surf Excel 1kg', category: 'Kirana', buying_price: 220, selling_price: 250, quantity: 8, supplier: 'Local Distributor', low_stock_threshold: 5 },
  { name: 'PVC Pipe 2 inch', category: 'Hardware', buying_price: 320, selling_price: 380, quantity: 3, supplier: 'Plumbing Depot', low_stock_threshold: 5 },
  { name: 'School Notebook', category: 'Other', buying_price: 35, selling_price: 50, quantity: 100, supplier: 'Stationery Mart', low_stock_threshold: 20 },
];

async function main() {
  await connectMongo();
  const db = getMongo();
  const productsCol = db.collection('products');
  const transactions = db.collection('transactions');

  const count = await productsCol.countDocuments();
  if (count > 0) {
    console.log('Database already has products. Skipping seed.');
    process.exit(0);
  }

  const now = new Date();
  const created_at = now.toISOString();
  const created_date = localDateStr(now);

  const productDocs = products.map((product) => ({
    ...product,
    created_at,
    updated_at: created_at,
    created_date,
  }));

  const result = await productsCol.insertMany(productDocs);
  const transactionDocs = products.map((product, index) => ({
    product_id: result.insertedIds[index],
    type: 'purchase',
    quantity: product.quantity,
    unit_price: product.buying_price,
    total: product.buying_price * product.quantity,
    note: 'Opening stock',
    created_at,
    created_date,
  }));

  await transactions.insertMany(transactionDocs);

  console.log(`Seeded ${products.length} sample products.`);
  console.log('Default admin PIN: 1234 (change in Settings if you add that later)');
}

main().catch((err) => {
  console.error('Seeding failed:', err);
  process.exit(1);
});

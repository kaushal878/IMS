const express = require('express');
const cors = require('cors');
const path = require('path');

const { connectMongo } = require('./mongo');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/products', require('./routes/products'));
app.use('/api/stock', require('./routes/stock'));
app.use('/api/sales', require('./routes/sales'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/auth', require('./routes/auth'));

const frontendPath = path.join(__dirname, '..', 'frontend');
app.use(express.static(frontendPath));

app.use((req, res) => {
  if (req.path.startsWith('/api')) {
    return res.status(404).json({ error: 'Not found' });
  }
  res.status(404).send('Page not found. Open http://localhost:' + PORT);
});

async function startServer() {
  await connectMongo();
  app.listen(PORT, () => {
    console.log('');
    console.log('  Biratnagar Shop Inventory');
    console.log('  -------------------------');
    console.log(`  Open: http://localhost:${PORT}`);
    console.log('  Works offline on this computer.');
    console.log('');
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

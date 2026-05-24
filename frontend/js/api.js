const API_BASE = window.location.origin + '/api';

const DEMO_KEY = 'ems_demo_data';

function getDemoData() {
  const raw = localStorage.getItem(DEMO_KEY);
  if (raw) return JSON.parse(raw);
  const seed = {
    products: [
      { id: 1, name: 'Sunflower Oil 1L', category: 'Kirana', buying_price: 180, selling_price: 210, quantity: 24, supplier: 'Pashupati Traders', low_stock_threshold: 5 },
      { id: 2, name: 'Cement 50kg', category: 'Hardware', buying_price: 650, selling_price: 720, quantity: 40, supplier: 'Shivam Hardware', low_stock_threshold: 10 },
      { id: 3, name: 'Men Cotton Shirt', category: 'Clothes', buying_price: 450, selling_price: 650, quantity: 15, supplier: 'Fashion Hub', low_stock_threshold: 3 },
      { id: 4, name: 'Surf Excel 1kg', category: 'Kirana', buying_price: 220, selling_price: 250, quantity: 8, supplier: 'Local Distributor', low_stock_threshold: 5 },
      { id: 5, name: 'PVC Pipe 2 inch', category: 'Hardware', buying_price: 320, selling_price: 380, quantity: 3, supplier: 'Plumbing Depot', low_stock_threshold: 5 },
    ],
    transactions: [],
    nextId: 6,
    txId: 1,
  };
  localStorage.setItem(DEMO_KEY, JSON.stringify(seed));
  return seed;
}

function saveDemoData(data) {
  localStorage.setItem(DEMO_KEY, JSON.stringify(data));
}

let useDemo = false;

async function request(path, options = {}) {
  if (useDemo) return demoRequest(path, options);

  try {
    const res = await fetch(API_BASE + path, {
      headers: { 'Content-Type': 'application/json', ...options.headers },
      ...options,
    });
    const text = await res.text();
    const data = text ? JSON.parse(text) : {};
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  } catch (err) {
    if (!useDemo && path !== '/dashboard' && !path.startsWith('/auth/shop')) {
      console.warn('API unavailable, switching to demo mode:', err.message);
      useDemo = true;
      return demoRequest(path, options);
    }
    throw err;
  }
}

function demoRequest(path, options = {}) {
  const data = getDemoData();
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? JSON.parse(options.body) : {};

  if (path === '/dashboard' && method === 'GET') {
    const today = new Date().toISOString().slice(0, 10);
    const todaySales = data.transactions
      .filter((t) => t.type === 'sale' && t.created_at?.startsWith(today))
      .reduce((s, t) => s + t.total, 0);
    return Promise.resolve({
      totalProducts: data.products.length,
      stockValue: data.products.reduce((s, p) => s + p.quantity * p.buying_price, 0),
      todaySales,
      lowStock: data.products.filter((p) => p.quantity <= p.low_stock_threshold),
      recentSales: data.transactions.filter((t) => t.type === 'sale').slice(-5).reverse(),
      today,
    });
  }

  if (path === '/auth/shop' && method === 'GET') {
    return Promise.resolve({ shopName: localStorage.getItem('ems_shop_name_demo') || 'My Shop' });
  }

  if (path.startsWith('/products')) {
    if (method === 'GET' && path === '/products') {
      let list = [...data.products];
      const params = new URLSearchParams(path.includes('?') ? path.split('?')[1] : '');
      return Promise.resolve(list);
    }
    if (method === 'GET') {
      const id = Number(path.split('/').pop());
      return Promise.resolve(data.products.find((p) => p.id === id));
    }
    if (method === 'POST') {
      const p = { ...body, id: data.nextId++, quantity: Number(body.quantity) || 0 };
      data.products.push(p);
      saveDemoData(data);
      return Promise.resolve(p);
    }
    if (method === 'PUT') {
      const id = Number(path.split('/').pop());
      const i = data.products.findIndex((p) => p.id === id);
      if (i >= 0) Object.assign(data.products[i], body);
      saveDemoData(data);
      return Promise.resolve(data.products[i]);
    }
    if (method === 'DELETE') {
      const id = Number(path.split('/').pop());
      data.products = data.products.filter((p) => p.id !== id);
      saveDemoData(data);
      return Promise.resolve({ success: true });
    }
  }

  return Promise.reject(new Error('Demo mode: limited support. Start the server for full features.'));
}

const api = {
  getDashboard: () => request('/dashboard'),
  getProducts: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request('/products' + (q ? '?' + q : ''));
  },
  getProduct: (id) => request('/products/' + id),
  createProduct: (body) => request('/products', { method: 'POST', body: JSON.stringify(body) }),
  updateProduct: (id, body) => request('/products/' + id, { method: 'PUT', body: JSON.stringify(body) }),
  deleteProduct: (id) => request('/products/' + id, { method: 'DELETE' }),
  purchaseStock: (body) => request('/stock/purchase', { method: 'POST', body: JSON.stringify(body) }),
  reduceStock: (body) => request('/stock/reduce', { method: 'POST', body: JSON.stringify(body) }),
  createSale: (body) => request('/sales', { method: 'POST', body: JSON.stringify(body) }),
  getSales: (date) => request('/sales?date=' + (date || new Date().toISOString().slice(0, 10))),
  getDailyReport: (date) => request('/reports/daily?date=' + (date || new Date().toISOString().slice(0, 10))),
  getLowStock: () => request('/reports/low-stock'),
  exportCsv: () => window.open(API_BASE + '/reports/export/csv', '_blank'),
  importCsv: (csv) => request('/reports/import/csv', { method: 'POST', body: JSON.stringify({ csv }) }),
  getShop: () => request('/auth/shop'),
  login: (pin, shopName) => request('/auth/login', { method: 'POST', body: JSON.stringify({ pin, shopName }) }),
  updateShop: (pin, shopName) => request('/auth/shop', { method: 'POST', body: JSON.stringify({ pin, shopName }) }),
  changePin: (oldPin, newPin) => request('/auth/change-pin', { method: 'POST', body: JSON.stringify({ oldPin, newPin }) }),
};

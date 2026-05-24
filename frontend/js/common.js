const CATEGORIES = ['Kirana', 'Hardware', 'Clothes', 'Other'];

const APP_FEATURES = [
  { page: 'index.html', title: 'Dashboard', desc: 'Products count, stock value (cost), today’s sales, low-stock alerts', icon: 'layout-dashboard' },
  { page: 'products.html', title: 'Products', desc: 'Add, edit, delete, search, filter (Kirana / Hardware / Clothes / Other)', icon: 'package' },
  { page: 'stock.html', title: 'Stock', desc: 'Purchase (add stock) and manual reduce', icon: 'arrow-down-up' },
  { page: 'sales.html', title: 'Sales', desc: 'Select product, quantity, auto total in Rs., updates stock', icon: 'shopping-cart' },
  { page: 'reports.html', title: 'Reports', desc: 'Daily sales, estimated profit, low-stock list', icon: 'bar-chart-3' },
  { page: 'reports.html', title: 'Backup', desc: 'Export / import CSV on Reports page', icon: 'database' },
  { page: 'login.html', title: 'Login', desc: 'Simple PIN — set your shop name in the top bar', icon: 'lock' },
];

function formatRs(amount) {
  const n = Number(amount) || 0;
  return 'Rs. ' + n.toLocaleString('en-NP', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getShopName() {
  return sessionStorage.getItem('ems_shop_name') || 'My Shop';
}

function setShopName(name) {
  const n = (name || 'My Shop').trim() || 'My Shop';
  sessionStorage.setItem('ems_shop_name', n);
  document.querySelectorAll('[data-shop-name]').forEach((el) => {
    el.textContent = n;
  });
  if (document.title && !document.title.includes('—')) {
    document.title = document.title.replace(/^[^—]+/, n);
  }
}

async function refreshShopName() {
  try {
    const data = await api.getShop();
    if (data.shopName) setShopName(data.shopName);
  } catch {
    /* use session value */
  }
}

function showToast(message, type = 'info') {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.className = 'fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-lg shadow-lg text-white text-lg font-medium hidden';
    document.body.appendChild(el);
  }
  const colors = { info: 'bg-slate-800', success: 'bg-green-600', error: 'bg-red-600' };
  el.className = el.className.replace(/bg-\S+/g, '') + ' ' + (colors[type] || colors.info);
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.add('hidden'), 3000);
}

function isLoggedIn() {
  return sessionStorage.getItem('ems_auth') === '1';
}

function logout() {
  sessionStorage.removeItem('ems_auth');
  sessionStorage.removeItem('ems_skip_auth');
  window.location.href = 'login.html';
}

function renderNav(active) {
  const shopName = escapeHtml(getShopName());
  const links = [
    { href: 'index.html', label: 'Dashboard', icon: 'layout-dashboard' },
    { href: 'products.html', label: 'Products', icon: 'package' },
    { href: 'stock.html', label: 'Stock', icon: 'arrow-down-up' },
    { href: 'sales.html', label: 'Sales', icon: 'shopping-cart' },
    { href: 'reports.html', label: 'Reports', icon: 'bar-chart-3' },
  ];
  return `
    <nav class="bg-emerald-700 text-white shadow-md">
      <div class="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <a href="index.html" class="flex items-center gap-2 font-bold text-lg sm:text-xl min-w-0 max-w-[50%] sm:max-w-none">
          <i data-lucide="store" class="w-7 h-7 shrink-0"></i>
          <span data-shop-name class="truncate" title="${shopName}">${shopName}</span>
        </a>
        <div class="flex flex-wrap items-center gap-1">
          ${links.map((l) => `
            <a href="${l.href}" class="flex items-center gap-1 px-3 py-2 rounded-lg text-base ${active === l.href ? 'bg-emerald-900' : 'hover:bg-emerald-600'}">
              <i data-lucide="${l.icon}" class="w-5 h-5"></i>
              <span class="hidden sm:inline">${l.label}</span>
            </a>
          `).join('')}
          <a href="login.html" class="flex items-center gap-1 px-3 py-2 rounded-lg text-base hover:bg-emerald-600" title="Change shop name / PIN">
            <i data-lucide="settings" class="w-5 h-5"></i>
            <span class="hidden sm:inline">Shop</span>
          </a>
        </div>
      </div>
    </nav>`;
}

function renderFeaturesPanel() {
  return `
    <section class="bg-white rounded-xl shadow-sm border border-slate-200 p-5 mt-8">
      <h2 class="text-lg font-semibold text-slate-800 mb-4 flex items-center gap-2">
        <i data-lucide="list-checks" class="w-5 h-5 text-emerald-600"></i>
        What this app can do
      </h2>
      <ul class="grid sm:grid-cols-2 gap-3">
        ${APP_FEATURES.map((f) => `
          <li>
            <a href="${f.page}" class="block p-4 rounded-xl border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50 transition-colors h-full">
              <div class="flex items-start gap-3">
                <i data-lucide="${f.icon}" class="w-5 h-5 text-emerald-600 shrink-0 mt-0.5"></i>
                <div>
                  <p class="font-semibold text-slate-800">${escapeHtml(f.title)}</p>
                  <p class="text-sm text-slate-600 mt-1">${escapeHtml(f.desc)}</p>
                </div>
              </div>
            </a>
          </li>
        `).join('')}
      </ul>
    </section>`;
}

async function initPage(active) {
  const isLoginPage = window.location.pathname.endsWith('login.html');
  if (!isLoginPage && !isLoggedIn()) {
    window.location.href = 'login.html';
    return;
  }
  if (!isLoginPage) await refreshShopName();
  const navEl = document.getElementById('nav');
  if (navEl) navEl.innerHTML = renderNav(active);
  const featuresEl = document.getElementById('features-panel');
  if (featuresEl) {
    featuresEl.innerHTML = renderFeaturesPanel();
  }
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

document.addEventListener('DOMContentLoaded', () => {
  if (typeof lucide !== 'undefined') lucide.createIcons();
});

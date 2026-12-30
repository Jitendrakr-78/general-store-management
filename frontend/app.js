let authToken = localStorage.getItem('storepro_token') || '';
let currentUser = JSON.parse(localStorage.getItem('storepro_user') || 'null');

async function apiFetch(url, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;

  const res = await fetch(`${API}${url}`, { ...options, headers });
  const data = await res.json();

  if (res.status === 401 && !url.includes('/auth/login')) {
    logout();
    throw new Error('Session expired. Please sign in again.');
  }
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}
function applyAuthUI() {
  const loginScreen = document.getElementById('login-screen');
  const userBadge = document.getElementById('user-badge');
  const logoutBtn = document.getElementById('btn-logout');

  if (!authToken || !currentUser) {
    loginScreen.style.display = 'flex';
    userBadge.textContent = '';
    logoutBtn.style.display = 'none';
    return;
  }

  loginScreen.style.display = 'none';
  userBadge.textContent = `${currentUser.full_name} (${currentUser.role.toUpperCase()})`;
  logoutBtn.style.display = 'inline-block';

  // Hide Admin-only modules for Cashiers
  const adminOnly = ['suppliers', 'purchases', 'reports'];
  adminOnly.forEach((sec) => {
    const btn = document.querySelector(`#nav button[data-section="${sec}"]`);
    if (btn) btn.style.display = currentUser.role === 'admin' ? 'block' : 'none';
  });
}

function logout() {
  authToken = '';
  currentUser = null;
  localStorage.removeItem('storepro_token');
  localStorage.removeItem('storepro_user');
  applyAuthUI();
}

document.getElementById('btn-logout').addEventListener('click', logout);

document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value;
    const data = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    });
    authToken = data.token;
    currentUser = data.user;
    localStorage.setItem('storepro_token', authToken);
    localStorage.setItem('storepro_user', JSON.stringify(currentUser));
    applyAuthUI();
    loadDashboard();
    showToast(`Welcome, ${currentUser.full_name}`);
  } catch (err) {
    showToast(`Login failed: ${err.message}`);
  }
});

const API = '/api';
//let authToken = localStorage.getItem('storepro_token') || '';
//let currentUser = JSON.parse(localStorage.getItem('storepro_user') || 'null');

let productsCache = [];
let customersCache = [];
let cart = [];

const fmt = (n) => Number(n || 0).toFixed(2);

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 2800);
}

async function apiFetch(url, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;

  const res = await fetch(`${API}${url}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  if (res.status === 401 && !url.includes('/auth/login')) {
    logout();
    throw new Error('Session expired. Please sign in again.');
  }
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function applyAuthUI() {
  const loginScreen = document.getElementById('login-screen');
  const userBadge = document.getElementById('user-badge');
  const logoutBtn = document.getElementById('btn-logout');

  if (!authToken || !currentUser) {
    loginScreen.style.display = 'flex';
    userBadge.textContent = '';
    logoutBtn.style.display = 'none';
    return;
  }

  loginScreen.style.display = 'none';
  userBadge.textContent = `${currentUser.full_name} (${currentUser.role.toUpperCase()})`;
  logoutBtn.style.display = 'inline-block';

  const adminOnly = ['suppliers', 'purchases', 'reports'];
  adminOnly.forEach((sec) => {
    const btn = document.querySelector(`#nav button[data-section="${sec}"]`);
    if (btn) btn.style.display = currentUser.role === 'admin' ? 'block' : 'none';
  });
}

function logout() {
  authToken = '';
  currentUser = null;
  localStorage.removeItem('storepro_token');
  localStorage.removeItem('storepro_user');
  applyAuthUI();
}

document.getElementById('btn-logout').addEventListener('click', logout);

document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value;
    const data = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    });
    authToken = data.token;
    currentUser = data.user;
    localStorage.setItem('storepro_token', authToken);
    localStorage.setItem('storepro_user', JSON.stringify(currentUser));
    applyAuthUI();
    await loadDashboard();
    showToast(`Welcome, ${currentUser.full_name}`);
  } catch (err) {
    showToast(`Login failed: ${err.message}`);
  }
});

// Checkout fix
document.getElementById('btn-checkout').addEventListener('click', async () => {
  if (!cart.length) return showToast('Cart is empty');
  try {
    const res = await apiFetch('/sales', {
      method: 'POST',
      body: JSON.stringify({
        customer_id: document.getElementById('pos-customer').value,
        discount: Number(document.getElementById('pos-discount').value || 0),
        payment_method: document.getElementById('pos-payment').value,
        items: cart.map((c) => ({ product_id: c.product_id, quantity: c.quantity }))
      })
    });
    cart = [];
    document.getElementById('pos-discount').value = 0;
    showToast(`Sale completed: ${res.invoice_no}`);
    if (res.sale_id) await openReceiptModal(res.sale_id);
    await loadPOS();
  } catch (err) {
    showToast(`Checkout error: ${err.message}`);
  }
});
// Navigation
document.querySelectorAll('#nav button').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#nav button').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.section').forEach((s) => s.classList.remove('active'));
    btn.classList.add('active');
    const sec = btn.dataset.section;
    document.getElementById(sec).classList.add('active');
    document.getElementById('page-title').textContent = btn.textContent;
    loadSection(sec);
  });
});

async function checkHealth() {
  const badge = document.getElementById('status-badge');
  try {
    await apiFetch('/health');
    badge.textContent = 'API & MySQL Connected';
  } catch {
    badge.textContent = 'Backend Disconnected';
    badge.style.background = '#fee2e2';
    badge.style.color = '#991b1b';
  }
}

async function loadSection(sec) {
  try {
    if (sec === 'dashboard') await loadDashboard();
    if (sec === 'pos') await loadPOS();
    if (sec === 'products' || sec === 'inventory') await loadProducts();
    if (sec === 'customers') await loadCustomers();
    if (sec === 'suppliers') await loadSuppliers();
    if (sec === 'purchases') await loadPurchases();
    if (sec === 'sales') await loadSales();
    if (sec === 'reports') await loadReports();
  } catch (err) {
    showToast(`Error: ${err.message}`);
  }
}

// Dashboard
async function loadDashboard() {
  const data = await apiFetch('/dashboard');
  document.getElementById('kpi-cards').innerHTML = `
    <div class="card"><div class="label">Total Revenue</div><div class="value">${fmt(data.total_sales)}</div></div>
    <div class="card"><div class="label">Today's Sales</div><div class="value">${fmt(data.today_sales)}</div></div>
    <div class="card"><div class="label">Total Products</div><div class="value">${data.total_products}</div></div>
    <div class="card"><div class="label">Low Stock Alerts</div><div class="value">${data.low_stock}</div></div>
    <div class="card"><div class="label">Customers</div><div class="value">${data.total_customers}</div></div>
  `;
  document.querySelector('#recent-sales-table tbody').innerHTML = data.recentSales.map(s => `
    <tr><td>${s.invoice_no}</td><td>${s.customer_name}</td><td>${s.payment_method}</td><td>${fmt(s.total_amount)}</td></tr>
  `).join('') || '<tr><td colspan="4">No sales yet</td></tr>';

  document.querySelector('#low-stock-table tbody').innerHTML = data.lowStockItems.map(p => `
    <tr><td>${p.sku}</td><td>${p.name}</td><td class="status-low">${p.stock_qty}</td><td>${p.reorder_level}</td></tr>
  `).join('') || '<tr><td colspan="4">All stock healthy</td></tr>';
}

// Products & Inventory
async function loadProducts() {
  productsCache = await apiFetch('/products');
  document.querySelector('#products-table tbody').innerHTML = productsCache.map(p => `
    <tr>
      <td>${p.sku}</td><td>${p.name}</td><td>${p.category}</td>
      <td>${fmt(p.cost_price)}</td><td>${fmt(p.selling_price)}</td><td>${p.stock_qty}</td>
      <td><button class="btn danger" onclick="deleteProduct(${p.id})">Delete</button></td>
    </tr>
  `).join('');

  document.querySelector('#inventory-table tbody').innerHTML = productsCache.map(p => {
    const low = p.stock_qty <= p.reorder_level;
    return `
      <tr>
        <td>${p.sku}</td><td>${p.name}</td><td>${p.category}</td>
        <td>${p.stock_qty}</td><td>${p.reorder_level}</td>
        <td class="${low ? 'status-low' : 'status-ok'}">${low ? 'Low Stock' : 'In Stock'}</td>
      </tr>
    `;
  }).join('');
}

async function deleteProduct(id) {
  await apiFetch(`/products/${id}`, { method: 'DELETE' });
  showToast('Product deleted');
  loadProducts();
}

document.getElementById('product-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = Object.fromEntries(new FormData(e.target).entries());
  await apiFetch('/products', { method: 'POST', body: JSON.stringify(payload) });
  e.target.reset();
  showToast('Product added');
  loadProducts();
});

// Customers
async function loadCustomers() {
  customersCache = await apiFetch('/customers');
  document.querySelector('#customers-table tbody').innerHTML = customersCache.map(c => `
    <tr>
      <td>${c.name}</td><td>${c.phone || '-'}</td><td>${c.email || '-'}</td><td>${c.address || '-'}</td>
      <td><button class="btn danger" onclick="deleteCustomer(${c.id})">Delete</button></td>
    </tr>
  `).join('');
}

async function deleteCustomer(id) {
  await apiFetch(`/customers/${id}`, { method: 'DELETE' });
  showToast('Customer deleted');
  loadCustomers();
}

document.getElementById('customer-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = Object.fromEntries(new FormData(e.target).entries());
  await apiFetch('/customers', { method: 'POST', body: JSON.stringify(payload) });
  e.target.reset();
  showToast('Customer added');
  loadCustomers();
});

// Suppliers
async function loadSuppliers() {
  const suppliers = await apiFetch('/suppliers');
  document.querySelector('#suppliers-table tbody').innerHTML = suppliers.map(s => `
    <tr>
      <td>${s.company_name}</td><td>${s.contact_person || '-'}</td><td>${s.phone || '-'}</td><td>${s.email || '-'}</td>
      <td><button class="btn danger" onclick="deleteSupplier(${s.id})">Delete</button></td>
    </tr>
  `).join('');
}

async function deleteSupplier(id) {
  await apiFetch(`/suppliers/${id}`, { method: 'DELETE' });
  showToast('Supplier deleted');
  loadSuppliers();
}

document.getElementById('supplier-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = Object.fromEntries(new FormData(e.target).entries());
  await apiFetch('/suppliers', { method: 'POST', body: JSON.stringify(payload) });
  e.target.reset();
  showToast('Supplier added');
  loadSuppliers();
});

// Purchases
async function loadPurchases() {
  const [suppliers, products, purchases] = await Promise.all([
    apiFetch('/suppliers'), apiFetch('/products'), apiFetch('/purchases')
  ]);
  document.getElementById('purchase-supplier').innerHTML = suppliers.map(s => `<option value="${s.id}">${s.company_name}</option>`).join('');
  document.getElementById('purchase-product').innerHTML = products.map(p => `<option value="${p.id}">${p.name} (${p.sku})</option>`).join('');
  document.querySelector('#purchases-table tbody').innerHTML = purchases.map(pu => `
    <tr>
      <td>${new Date(pu.purchase_date).toLocaleDateString()}</td>
      <td>${pu.company_name || '-'}</td><td>${pu.product_name}</td>
      <td>${pu.quantity}</td><td>${fmt(pu.unit_cost)}</td><td>${fmt(pu.total_cost)}</td>
    </tr>
  `).join('') || '<tr><td colspan="6">No purchases recorded</td></tr>';
}

document.getElementById('purchase-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = Object.fromEntries(new FormData(e.target).entries());
  await apiFetch('/purchases', { method: 'POST', body: JSON.stringify(payload) });
  e.target.reset();
  showToast('Purchase saved & stock updated');
  loadPurchases();
});

// POS
async function loadPOS() {
  await Promise.all([loadProducts(), loadCustomers()]);
  document.getElementById('pos-customer').innerHTML = customersCache.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
  renderPOSProducts('');
  renderCart();
}

function renderPOSProducts(query) {
  const q = query.toLowerCase();
  const list = productsCache.filter(p => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q));
  document.getElementById('pos-products').innerHTML = list.map(p => `
    <div class="pos-item" onclick="addToCart(${p.id})">
      <strong>${p.name}</strong>
      <span>${p.sku} • Stock: ${p.stock_qty}</span>
      <div><b>${fmt(p.selling_price)}</b></div>
    </div>
  `).join('');
}

document.getElementById('pos-search').addEventListener('input', (e) => renderPOSProducts(e.target.value));
document.getElementById('pos-discount').addEventListener('input', renderCart);

function addToCart(productId) {
  const product = productsCache.find(p => p.id === productId);
  if (!product || product.stock_qty <= 0) return showToast('Out of stock');
  const existing = cart.find(c => c.product_id === productId);
  if (existing) {
    if (existing.quantity < product.stock_qty) existing.quantity++;
  } else {
    cart.push({ product_id: product.id, name: product.name, price: Number(product.selling_price), quantity: 1 });
  }
  renderCart();
}

function removeFromCart(idx) {
  cart.splice(idx, 1);
  renderCart();
}

function renderCart() {
  const tbody = document.querySelector('#cart-table tbody');
  let subtotal = 0;
  tbody.innerHTML = cart.map((item, i) => {
    const total = item.price * item.quantity;
    subtotal += total;
    return `
      <tr>
        <td>${item.name}</td>
        <td>${item.quantity}</td>
        <td>${fmt(total)}</td>
        <td><button class="btn danger" onclick="removeFromCart(${i})">x</button></td>
      </tr>
    `;
  }).join('') || '<tr><td colspan="4">Cart empty</td></tr>';

  const discount = Number(document.getElementById('pos-discount').value || 0);
  document.getElementById('cart-subtotal').textContent = fmt(subtotal);
  document.getElementById('cart-total').textContent = fmt(Math.max(0, subtotal - discount));
}

document.getElementById('btn-checkout').addEventListener('click', async () => {
  if (!cart.length) return showToast('Cart is empty');
  try {
    const res = await apiFetch('/sales', {
      method: 'POST',
      body: JSON.stringify({
        customer_id: document.getElementById('pos-customer').value,
        discount: Number(document.getElementById('pos-discount').value || 0),
        payment_method: document.getElementById('pos-payment').value,
        items: cart.map(c => ({ product_id: c.product_id, quantity: c.quantity }))
      })
    });
    cart = [];
    document.getElementById('pos-discount').value = 0;
    showToast(`Sale completed: ${res.invoice_no}`);
    await loadPOS();
  } catch (err) {
    showToast(`Error: ${err.message}`);
    showToast(`Sale completed: ${res.invoice_no}`);
    await openReceiptModal(res.sale_id);
    await loadPOS();

  }

  
});


// Sales History
async function loadSales() {
  const sales = await apiFetch('/sales');
  document.querySelector('#sales-table tbody').innerHTML = sales.map(s => `
    <tr>
      <td>${s.invoice_no}</td>
      <td>${new Date(s.sale_date).toLocaleString()}</td>
      <td>${s.customer_name}</td>
      <td>${s.payment_method}</td>
      <td>${fmt(s.discount)}</td>
      <td><strong>${fmt(s.total_amount)}</strong></td>
      <td><button class="btn primary" style="padding:4px 8px;font-size:0.8rem;" onclick="openReceiptModal(${s.id})">Receipt</button></td>
    </tr>
  `).join('') || '<tr><td colspan="7">No sales yet</td></tr>';
}

// Reports
async function loadReports() {
  const data = await apiFetch('/reports/summary');
  document.getElementById('report-cards').innerHTML = `
    <div class="card"><div class="label">Total Invoices</div><div class="value">${data.invoice_count}</div></div>
    <div class="card"><div class="label">Total Revenue</div><div class="value">${fmt(data.revenue)}</div></div>
    <div class="card"><div class="label">Total Purchases</div><div class="value">${data.purchase_count}</div></div>
    <div class="card"><div class="label">Purchase Spend</div><div class="value">${fmt(data.total_spend)}</div></div>
    <div class="card"><div class="label">Inventory Cost Value</div><div class="value">${fmt(data.stock_value)}</div></div>
  `;
  document.querySelector('#top-products-table tbody').innerHTML = data.topProducts.map(p => `
    <tr><td>${p.sku}</td><td>${p.name}</td><td>${p.units_sold}</td><td>${fmt(p.total_revenue)}</td></tr>
  `).join('') || '<tr><td colspan="4">No sales data yet</td></tr>';
}

// Init
checkHealth();
applyAuthUI();
if (authToken) loadDashboard();

async function openReceiptModal(saleId) {
  try {
    const sale = await apiFetch(`/sales/${saleId}`);
    document.getElementById('rec-invoice').textContent = sale.invoice_no;
    document.getElementById('rec-date').textContent = new Date(sale.sale_date).toLocaleString();
    document.getElementById('rec-customer').textContent = sale.customer_name;
    document.getElementById('rec-payment').textContent = sale.payment_method;
    document.getElementById('rec-subtotal').textContent = fmt(sale.subtotal);
    document.getElementById('rec-discount').textContent = fmt(sale.discount);
    document.getElementById('rec-total').textContent = fmt(sale.total_amount);

    document.getElementById('rec-items').innerHTML = sale.items.map(it => `
      <tr>
        <td>${it.product_name}</td>
        <td>${it.quantity}</td>
        <td>${fmt(it.unit_price)}</td>
        <td>${fmt(it.line_total)}</td>
      </tr>
    `).join('');

    document.getElementById('receipt-modal').classList.remove('hidden');
  } catch (err) {
    showToast(`Receipt error: ${err.message}`);
  }
}

function closeReceiptModal() {
  document.getElementById('receipt-modal').classList.add('hidden');
}

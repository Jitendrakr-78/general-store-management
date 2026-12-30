const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_me';


const pool = require('./db');

const app = express();
app.use(cors());
app.use(express.json());

// Serve frontend static files
app.use(express.static(path.join(__dirname, '../frontend')));

// Seed default Admin & Cashier accounts if users table is empty
async function seedDefaultUsers() {
  try {
    const [[{ cnt }]] = await pool.query('SELECT COUNT(*) AS cnt FROM users');
    if (cnt === 0) {
      const adminHash = await bcrypt.hash('admin123', 10);
      const cashierHash = await bcrypt.hash('cashier123', 10);
      await pool.query(
        `INSERT INTO users (username, password_hash, full_name, role) VALUES
         ('admin', ?, 'Store Manager', 'admin'),
         ('cashier', ?, 'Front Counter Cashier', 'cashier')`,
        [adminHash, cashierHash]
      );
      console.log('Seeded default users: admin/admin123, cashier/cashier123');
    }
  } catch (err) {
  console.error('User seeding skipped:', err.code || err.message || err);
  }
}
seedDefaultUsers();

// JWT Verification Middleware
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Authentication required' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

// Role Guard Middleware
function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
}
// ================= AUTH =================
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const [[user]] = await pool.query('SELECT * FROM users WHERE username = ?', [username]);
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'Invalid credentials' });

    const token = jwt.sign(
      { id: user.id, username: user.username, full_name: user.full_name, role: user.role },
      JWT_SECRET,
      { expiresIn: '12h' }
    );

    res.json({
      token,
      user: { id: user.id, username: user.username, full_name: user.full_name, role: user.role }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ================= SINGLE SALE INVOICE (FOR RECEIPT) =================
app.get('/api/sales/:id', requireAuth, async (req, res) => {
  try {
    const [[sale]] = await pool.query(`
      SELECT s.*, COALESCE(c.name, 'Walk-in Customer') AS customer_name, c.phone AS customer_phone
      FROM sales s
      LEFT JOIN customers c ON s.customer_id = c.id
      WHERE s.id = ?
    `, [req.params.id]);
    if (!sale) return res.status(404).json({ error: 'Invoice not found' });

    const [items] = await pool.query(`
      SELECT si.*, p.name AS product_name, p.sku
      FROM sale_items si
      JOIN products p ON si.product_id = p.id
      WHERE si.sale_id = ?
    `, [sale.id]);

    res.json({ ...sale, items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// Health check
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// ================= DASHBOARD =================
app.get('/api/dashboard', async (req, res) => {
  try {
    const [[{ total_products }]] = await pool.query('SELECT COUNT(*) AS total_products FROM products');
    const [[{ low_stock }]] = await pool.query('SELECT COUNT(*) AS low_stock FROM products WHERE stock_qty <= reorder_level');
    const [[{ total_customers }]] = await pool.query('SELECT COUNT(*) AS total_customers FROM customers');
    const [[{ total_sales }]] = await pool.query('SELECT COALESCE(SUM(total_amount), 0) AS total_sales FROM sales');
    const [[{ today_sales }]] = await pool.query(
      'SELECT COALESCE(SUM(total_amount), 0) AS today_sales FROM sales WHERE DATE(sale_date) = CURDATE()'
    );
    const [recentSales] = await pool.query(`
      SELECT s.id, s.invoice_no, s.total_amount, s.payment_method, s.sale_date,
             COALESCE(c.name, 'Walk-in Customer') AS customer_name
      FROM sales s
      LEFT JOIN customers c ON s.customer_id = c.id
      ORDER BY s.sale_date DESC
      LIMIT 5
    `);
    const [lowStockItems] = await pool.query(
      'SELECT id, sku, name, stock_qty, reorder_level FROM products WHERE stock_qty <= reorder_level ORDER BY stock_qty ASC LIMIT 5'
    );

    res.json({
      total_products,
      low_stock,
      total_customers,
      total_sales: Number(total_sales),
      today_sales: Number(today_sales),
      recentSales,
      lowStockItems
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ================= PRODUCTS & INVENTORY =================
app.get('/api/products', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM products ORDER BY id DESC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/products', async (req, res) => {
  try {
    const { sku, name, category, cost_price, selling_price, stock_qty, reorder_level } = req.body;
    const [result] = await pool.query(
      `INSERT INTO products (sku, name, category, cost_price, selling_price, stock_qty, reorder_level)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [sku, name, category, cost_price, selling_price, stock_qty || 0, reorder_level || 10]
    );
    res.status(201).json({ id: result.insertId, message: 'Product added' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/products/:id', async (req, res) => {
  try {
    const { sku, name, category, cost_price, selling_price, stock_qty, reorder_level } = req.body;
    await pool.query(
      `UPDATE products
       SET sku=?, name=?, category=?, cost_price=?, selling_price=?, stock_qty=?, reorder_level=?
       WHERE id=?`,
      [sku, name, category, cost_price, selling_price, stock_qty, reorder_level, req.params.id]
    );
    res.json({ message: 'Product updated' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/products/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM products WHERE id=?', [req.params.id]);
    res.json({ message: 'Product deleted' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ================= CUSTOMERS =================
app.get('/api/customers', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM customers ORDER BY id DESC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/customers', async (req, res) => {
  try {
    const { name, phone, email, address } = req.body;
    const [result] = await pool.query(
      'INSERT INTO customers (name, phone, email, address) VALUES (?, ?, ?, ?)',
      [name, phone, email, address]
    );
    res.status(201).json({ id: result.insertId, message: 'Customer added' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/customers/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM customers WHERE id=?', [req.params.id]);
    res.json({ message: 'Customer deleted' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ================= SUPPLIERS =================
app.get('/api/suppliers', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM suppliers ORDER BY id DESC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/suppliers', async (req, res) => {
  try {
    const { company_name, contact_person, phone, email, address } = req.body;
    const [result] = await pool.query(
      'INSERT INTO suppliers (company_name, contact_person, phone, email, address) VALUES (?, ?, ?, ?, ?)',
      [company_name, contact_person, phone, email, address]
    );
    res.status(201).json({ id: result.insertId, message: 'Supplier added' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/suppliers/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM suppliers WHERE id=?', [req.params.id]);
    res.json({ message: 'Supplier deleted' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ================= PURCHASES (Stock In Transaction) =================
app.get('/api/purchases', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT pu.*, s.company_name, p.name AS product_name, p.sku
      FROM purchases pu
      LEFT JOIN suppliers s ON pu.supplier_id = s.id
      JOIN products p ON pu.product_id = p.id
      ORDER BY pu.purchase_date DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/purchases', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { supplier_id, product_id, quantity, unit_cost } = req.body;
    const qty = Number(quantity);
    const cost = Number(unit_cost);
    const total_cost = qty * cost;

    await conn.beginTransaction();

    await conn.query(
      'INSERT INTO purchases (supplier_id, product_id, quantity, unit_cost, total_cost) VALUES (?, ?, ?, ?, ?)',
      [supplier_id || null, product_id, qty, cost, total_cost]
    );

    await conn.query(
      'UPDATE products SET stock_qty = stock_qty + ?, cost_price = ? WHERE id = ?',
      [qty, cost, product_id]
    );

    await conn.commit();
    res.status(201).json({ message: 'Purchase recorded & inventory updated' });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ error: err.message });
  } finally {
    conn.release();
  }
});

// ================= POS & SALES (Atomic Checkout Transaction) =================
app.get('/api/sales', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT s.*, COALESCE(c.name, 'Walk-in Customer') AS customer_name
      FROM sales s
      LEFT JOIN customers c ON s.customer_id = c.id
      ORDER BY s.sale_date DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/sales', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { customer_id, items, discount = 0, payment_method = 'Cash' } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Cart is empty' });
    }

    await conn.beginTransaction();

    let subtotal = 0;
    const validatedItems = [];

    for (const item of items) {
      const [[product]] = await conn.query(
        'SELECT id, name, selling_price, stock_qty FROM products WHERE id = ? FOR UPDATE',
        [item.product_id]
      );
      if (!product) throw new Error(`Product ID ${item.product_id} not found`);
      if (product.stock_qty < item.quantity) {
        throw new Error(`Insufficient stock for ${product.name} (Available: ${product.stock_qty})`);
      }

      const unit_price = Number(product.selling_price);
      const line_total = unit_price * Number(item.quantity);
      subtotal += line_total;

      validatedItems.push({
        product_id: product.id,
        quantity: Number(item.quantity),
        unit_price,
        line_total
      });
    }

    const total_amount = Math.max(0, subtotal - Number(discount));
    const invoice_no = `INV-${Date.now()}`;

    const [saleResult] = await conn.query(
      `INSERT INTO sales (invoice_no, customer_id, subtotal, discount, total_amount, payment_method)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [invoice_no, customer_id || null, subtotal, Number(discount), total_amount, payment_method]
    );

    const saleId = saleResult.insertId;

    for (const vi of validatedItems) {
      await conn.query(
        'INSERT INTO sale_items (sale_id, product_id, quantity, unit_price, line_total) VALUES (?, ?, ?, ?, ?)',
        [saleId, vi.product_id, vi.quantity, vi.unit_price, vi.line_total]
      );
      await conn.query(
        'UPDATE products SET stock_qty = stock_qty - ? WHERE id = ?',
        [vi.quantity, vi.product_id]
      );
    }

    await conn.commit();
    res.status(201).json({ message: 'Sale completed', invoice_no, sale_id: saleId, total_amount });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ error: err.message });
  } finally {
    conn.release();
  }
});

// ================= REPORTS =================
app.get('/api/reports/summary', async (req, res) => {
  try {
    const [[salesStats]] = await pool.query(
      'SELECT COUNT(*) AS invoice_count, COALESCE(SUM(total_amount), 0) AS revenue FROM sales'
    );
    const [[purchaseStats]] = await pool.query(
      'SELECT COUNT(*) AS purchase_count, COALESCE(SUM(total_cost), 0) AS total_spend FROM purchases'
    );
    const [[inventoryStats]] = await pool.query(
      'SELECT COALESCE(SUM(stock_qty * cost_price), 0) AS stock_value FROM products'
    );
    const [topProducts] = await pool.query(`
      SELECT p.name, p.sku, SUM(si.quantity) AS units_sold, SUM(si.line_total) AS total_revenue
      FROM sale_items si
      JOIN products p ON si.product_id = p.id
      GROUP BY p.id, p.name, p.sku
      ORDER BY units_sold DESC
      LIMIT 5
    `);

    res.json({
      invoice_count: salesStats.invoice_count,
      revenue: Number(salesStats.revenue),
      purchase_count: purchaseStats.purchase_count,
      total_spend: Number(purchaseStats.total_spend),
      stock_value: Number(inventoryStats.stock_value),
      topProducts
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Fallback route to index.html for SPA
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

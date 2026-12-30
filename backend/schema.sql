SQL
CREATE DATABASE IF NOT EXISTS general_store_db;
USE general_store_db;

-- 1. Products & Inventory
CREATE TABLE IF NOT EXISTS products (
    id INT AUTO_INCREMENT PRIMARY KEY,
    sku VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(150) NOT NULL,
    category VARCHAR(100) NOT NULL,
    cost_price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    selling_price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    stock_qty INT NOT NULL DEFAULT 0,
    reorder_level INT NOT NULL DEFAULT 10,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Customers
CREATE TABLE IF NOT EXISTS customers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    phone VARCHAR(30),
    email VARCHAR(150),
    address VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Suppliers
CREATE TABLE IF NOT EXISTS suppliers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    company_name VARCHAR(150) NOT NULL,
    contact_person VARCHAR(150),
    phone VARCHAR(30),
    email VARCHAR(150),
    address VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. Purchases (Stock In from Suppliers)
CREATE TABLE IF NOT EXISTS purchases (
    id INT AUTO_INCREMENT PRIMARY KEY,
    supplier_id INT,
    product_id INT NOT NULL,
    quantity INT NOT NULL,
    unit_cost DECIMAL(10, 2) NOT NULL,
    total_cost DECIMAL(10, 2) NOT NULL,
    purchase_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

-- 5. Sales (POS Checkout Invoices)
CREATE TABLE IF NOT EXISTS sales (
    id INT AUTO_INCREMENT PRIMARY KEY,
    invoice_no VARCHAR(50) UNIQUE NOT NULL,
    customer_id INT,
    subtotal DECIMAL(10, 2) NOT NULL,
    discount DECIMAL(10, 2) DEFAULT 0.00,
    total_amount DECIMAL(10, 2) NOT NULL,
    payment_method ENUM('Cash', 'Card', 'QR/Online') DEFAULT 'Cash',
    sale_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
);

-- 6. Sale Items (Line items per invoice)
CREATE TABLE IF NOT EXISTS sale_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    sale_id INT NOT NULL,
    product_id INT NOT NULL,
    quantity INT NOT NULL,
    unit_price DECIMAL(10, 2) NOT NULL,
    line_total DECIMAL(10, 2) NOT NULL,
    FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

-- 7. Users (Admin & Cashier Authentication)
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    role ENUM('admin', 'cashier') NOT NULL DEFAULT 'cashier',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);


-- Dummy Data for Portfolio Demo
INSERT IGNORE INTO products (sku, name, category, cost_price, selling_price, stock_qty, reorder_level) VALUES
('GRC-001', 'Basmati Rice 5kg', 'Groceries', 420.00, 520.00, 35, 10),
('GRC-002', 'Sunflower Oil 1L', 'Groceries', 180.00, 220.00, 8, 12),
('BEV-001', 'Instant Coffee 200g', 'Beverages', 300.00, 380.00, 24, 8),
('BEV-002', 'Green Tea Pack (25 bags)', 'Beverages', 140.00, 190.00, 40, 10),
('DAI-001', 'UHT Full Cream Milk 1L', 'Dairy', 85.00, 110.00, 5, 15),
('HPC-001', 'Herbal Shampoo 340ml', 'Personal Care', 210.00, 275.00, 18, 6);

INSERT IGNORE INTO customers (name, phone, email, address) VALUES
('Walk-in Customer', '0000000000', '', 'Store Counter'),
('Aarav Sharma', '9800000001', 'aarav@example.com', 'Main Road'),
('Maya Thapa', '9800000002', 'maya@example.com', 'Lakeview Lane');

INSERT IGNORE INTO suppliers (company_name, contact_person, phone, email, address) VALUES
('Global Agro Distributors', 'Ramesh Gupta', '9811112222', 'sales@globalagro.example.com', 'Industrial Area'),
('DailyFresh Wholesale', 'Sita Rai', '9822223333', 'orders@dailyfresh.example.com', 'Wholesale Market');

import { DatabaseSync } from 'node:sqlite'
import { getPaths } from './storage.js'

let db = null

const DEFAULT_SETTINGS = {
  shop_name: 'EspressoShot',
  shop_address: '',
  shop_phone: '',
  shop_footer: 'Merci et à bientôt !',
  logo: '',
  language: 'fr',
  printer_mode: 'windows',
  printer_name: '',
  receipt_width: '80'
}

function now() {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace('T', ' ')
}

export function initDb() {
  const { dbPath } = getPaths()
  db = new DatabaseSync(dbPath)
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = DELETE;

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name_fr TEXT NOT NULL,
      name_ar TEXT NOT NULL DEFAULT '',
      image TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
      name_fr TEXT NOT NULL,
      name_ar TEXT NOT NULL DEFAULT '',
      description_fr TEXT NOT NULL DEFAULT '',
      description_ar TEXT NOT NULL DEFAULT '',
      price_cents INTEGER NOT NULL DEFAULT 0,
      image TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      number TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      total_cents INTEGER NOT NULL DEFAULT 0,
      payment_method TEXT NOT NULL DEFAULT 'cash',
      note TEXT NOT NULL DEFAULT '',
      printed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      name_fr TEXT NOT NULL,
      name_ar TEXT NOT NULL DEFAULT '',
      unit_price_cents INTEGER NOT NULL,
      qty INTEGER NOT NULL,
      line_total_cents INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL DEFAULT ''
    );

    CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
    CREATE INDEX IF NOT EXISTS idx_items_order ON order_items(order_id);
  `)

  const columns = db.prepare('PRAGMA table_info(orders)').all().map((c) => c.name)
  if (!columns.includes('cancelled_at')) db.exec('ALTER TABLE orders ADD COLUMN cancelled_at TEXT')

  const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)')
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) insertSetting.run(key, value)

  globalThis.__espressoDb = { checkpoint: () => { try { db.exec('PRAGMA wal_checkpoint(TRUNCATE)') } catch { /* no WAL */ } } }
  return db
}

export function closeDb() {
  if (db) {
    try { db.close() } catch { /* ignore */ }
    db = null
  }
}

function stmt(sql) {
  if (!db) throw new Error('Base de données non initialisée.')
  return db.prepare(sql)
}

// ---------------------------------------------------------------- settings
export function getSettings() {
  const rows = stmt('SELECT key, value FROM settings').all()
  return Object.fromEntries(rows.map((r) => [r.key, r.value]))
}

export function setSettings(values) {
  const upsert = stmt('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
  db.exec('BEGIN')
  try {
    for (const [key, value] of Object.entries(values || {})) {
      if (key in DEFAULT_SETTINGS) upsert.run(key, String(value ?? ''))
    }
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
  return getSettings()
}

// -------------------------------------------------------------- categories
function categoryRow(r) {
  return { id: r.id, nameFr: r.name_fr, nameAr: r.name_ar, image: r.image, sortOrder: r.sort_order, active: !!r.active, productCount: r.product_count ?? 0 }
}

export function listCategories({ includeInactive = true } = {}) {
  const rows = stmt(`
    SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.active = 1) AS product_count
    FROM categories c
    ${includeInactive ? '' : 'WHERE c.active = 1'}
    ORDER BY c.sort_order ASC, c.id ASC
  `).all()
  return rows.map(categoryRow)
}

export function saveCategory(data) {
  const nameFr = String(data?.nameFr || '').trim()
  if (!nameFr) throw new Error('Le nom de la catégorie est obligatoire.')
  const values = [
    nameFr,
    String(data?.nameAr || '').trim(),
    String(data?.image || ''),
    Number(data?.sortOrder) || 0,
    data?.active === false ? 0 : 1
  ]
  if (data?.id) {
    stmt(`UPDATE categories SET name_fr = ?, name_ar = ?, image = ?, sort_order = ?, active = ? WHERE id = ?`)
      .run(...values, data.id)
    return { id: Number(data.id) }
  }
  const result = stmt('INSERT INTO categories (name_fr, name_ar, image, sort_order, active) VALUES (?, ?, ?, ?, ?)').run(...values)
  return { id: Number(result.lastInsertRowid) }
}

/**
 * mode: 'deactivate' (category + its products hidden) or 'move' (products moved then category removed)
 */
export function deleteCategory(id, { mode = 'deactivate', targetId = null } = {}) {
  const count = stmt('SELECT COUNT(*) AS n FROM products WHERE category_id = ?').get(id)?.n || 0
  db.exec('BEGIN')
  try {
    if (mode === 'move' && targetId) {
      stmt('UPDATE products SET category_id = ?, updated_at = ? WHERE category_id = ?').run(targetId, now(), id)
      stmt('DELETE FROM categories WHERE id = ?').run(id)
    } else {
      stmt('UPDATE categories SET active = 0 WHERE id = ?').run(id)
      stmt('UPDATE products SET active = 0, updated_at = ? WHERE category_id = ?').run(now(), id)
    }
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
  return { affectedProducts: Number(count) }
}

// ----------------------------------------------------------------- products
function productRow(r) {
  return {
    id: r.id,
    categoryId: r.category_id,
    nameFr: r.name_fr,
    nameAr: r.name_ar,
    descriptionFr: r.description_fr,
    descriptionAr: r.description_ar,
    price: Number(r.price_cents) / 100,
    image: r.image,
    active: !!r.active,
    sortOrder: r.sort_order,
    categoryNameFr: r.category_name_fr || '',
    categoryNameAr: r.category_name_ar || ''
  }
}

export function listProducts({ categoryId = null, includeInactive = true, search = '' } = {}) {
  const where = []
  const args = []
  if (!includeInactive) where.push('p.active = 1')
  if (categoryId) { where.push('p.category_id = ?'); args.push(categoryId) }
  if (search) {
    where.push('(LOWER(p.name_fr) LIKE ? OR LOWER(p.name_ar) LIKE ?)')
    args.push(`%${String(search).toLowerCase()}%`, `%${String(search).toLowerCase()}%`)
  }
  const rows = stmt(`
    SELECT p.*, c.name_fr AS category_name_fr, c.name_ar AS category_name_ar
    FROM products p LEFT JOIN categories c ON c.id = p.category_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY c.sort_order ASC, p.sort_order ASC, p.id ASC
  `).all(...args)
  return rows.map(productRow)
}

export function saveProduct(data) {
  const nameFr = String(data?.nameFr || '').trim()
  if (!nameFr) throw new Error('Le nom du produit est obligatoire.')
  const price = Number(data?.price)
  if (!Number.isFinite(price) || price < 0) throw new Error('Prix invalide.')
  const values = [
    data?.categoryId ? Number(data.categoryId) : null,
    nameFr,
    String(data?.nameAr || '').trim(),
    String(data?.descriptionFr || '').trim(),
    String(data?.descriptionAr || '').trim(),
    Math.round(price * 100),
    String(data?.image || ''),
    data?.active === false ? 0 : 1,
    Number(data?.sortOrder) || 0,
    now()
  ]
  if (data?.id) {
    stmt(`UPDATE products SET category_id = ?, name_fr = ?, name_ar = ?, description_fr = ?, description_ar = ?,
          price_cents = ?, image = ?, active = ?, sort_order = ?, updated_at = ? WHERE id = ?`).run(...values, data.id)
    return { id: Number(data.id) }
  }
  const result = stmt(`INSERT INTO products (category_id, name_fr, name_ar, description_fr, description_ar,
    price_cents, image, active, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(...values.slice(0, 9), now(), now())
  return { id: Number(result.lastInsertRowid) }
}

export function deleteProduct(id, mode = 'deactivate') {
  const used = stmt('SELECT COUNT(*) AS n FROM order_items WHERE product_id = ?').get(id)?.n || 0
  if (mode === 'hard' && used === 0) {
    stmt('DELETE FROM products WHERE id = ?').run(id)
    return { deleted: true, usedHistory: 0 }
  }
  stmt('UPDATE products SET active = 0, updated_at = ? WHERE id = ?').run(now(), id)
  return { deleted: false, usedHistory: Number(used) }
}

// ------------------------------------------------------------------- orders
export function createOrder({ items = [], note = '', paymentMethod = 'cash' } = {}) {
  const clean = items
    .map((i) => ({
      productId: i.productId || null,
      nameFr: String(i.nameFr || ''),
      nameAr: String(i.nameAr || ''),
      unitPrice: Math.round(Number(i.unitPrice) * 100),
      qty: Math.max(1, Math.round(Number(i.qty) || 1))
    }))
    .filter((i) => i.nameFr && i.unitPrice > 0)
  if (!clean.length) throw new Error('Le panier est vide.')

  const total = clean.reduce((sum, i) => sum + i.unitPrice * i.qty, 0)
  const stamp = now()
  const day = stamp.slice(0, 10).replace(/-/g, '')
  const countToday = stmt('SELECT COUNT(*) AS n FROM orders WHERE created_at LIKE ?').get(`${stamp.slice(0, 10)}%`)?.n || 0
  const number = `CMD-${day}-${String(countToday + 1).padStart(3, '0')}`

  let orderId
  db.exec('BEGIN')
  try {
    const result = stmt(`INSERT INTO orders (number, created_at, total_cents, payment_method, note) VALUES (?, ?, ?, ?, ?)`)
      .run(number, stamp, total, paymentMethod === 'cash' ? 'cash' : String(paymentMethod), String(note || '').trim())
    orderId = Number(result.lastInsertRowid)
    const insertItem = stmt(`INSERT INTO order_items (order_id, product_id, name_fr, name_ar, unit_price_cents, qty, line_total_cents)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
    for (const item of clean) {
      insertItem.run(orderId, item.productId, item.nameFr, item.nameAr, item.unitPrice, item.qty, item.unitPrice * item.qty)
    }
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
  return getOrder(orderId)
}

function orderRow(r) {
  return {
    id: r.id,
    number: r.number,
    createdAt: r.created_at,
    total: Number(r.total_cents) / 100,
    paymentMethod: r.payment_method,
    note: r.note,
    printedAt: r.printed_at,
    cancelledAt: r.cancelled_at,
    itemCount: r.item_count ?? 0
  }
}

export function listOrders({ from = '', to = '', search = '', limit = 300 } = {}) {
  const where = []
  const args = []
  if (from) { where.push('created_at >= ?'); args.push(`${from} 00:00:00`) }
  if (to) { where.push('created_at <= ?'); args.push(`${to} 23:59:59`) }
  if (search) { where.push('(LOWER(number) LIKE ? OR LOWER(note) LIKE ?)'); args.push(`%${search.toLowerCase()}%`, `%${search.toLowerCase()}%`) }
  const rows = stmt(`
    SELECT o.*, (SELECT COUNT(*) FROM order_items i WHERE i.order_id = o.id) AS item_count
    FROM orders o ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY o.id DESC LIMIT ?
  `).all(...args, Math.min(Number(limit) || 300, 1000))
  return rows.map(orderRow)
}

export function getOrder(id) {
  const row = stmt('SELECT * FROM orders WHERE id = ?').get(id)
  if (!row) return null
  const items = stmt('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC').all(id).map((i) => ({
    id: i.id,
    productId: i.product_id,
    nameFr: i.name_fr,
    nameAr: i.name_ar,
    unitPrice: Number(i.unit_price_cents) / 100,
    qty: i.qty,
    lineTotal: Number(i.line_total_cents) / 100
  }))
  return { ...orderRow(row), items }
}

export function markPrinted(id) {
  stmt('UPDATE orders SET printed_at = ? WHERE id = ?').run(now(), id)
  return true
}

export function cancelOrder(id, cancelled = true) {
  stmt('UPDATE orders SET cancelled_at = ? WHERE id = ?').run(cancelled ? now() : null, id)
  return getOrder(id)
}

export function deleteOrder(id) {
  const result = stmt('DELETE FROM orders WHERE id = ?').run(id)
  return Number(result.changes) > 0
}

export function dailyReport(date) {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : now().slice(0, 10)
  const next = new Date(`${day}T12:00:00`)
  next.setDate(next.getDate() + 1)
  const pad = (n) => String(n).padStart(2, '0')
  const nextDay = `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`

  const orders = stmt('SELECT * FROM orders WHERE cancelled_at IS NULL AND created_at >= ? AND created_at < ? ORDER BY id DESC')
    .all(`${day} 00:00:00`, `${nextDay} 00:00:00`)
  const totalCents = orders.reduce((s, o) => s + Number(o.total_cents), 0)
  const items = stmt(`
    SELECT i.name_fr, i.name_ar, SUM(i.qty) AS qty, SUM(i.line_total_cents) AS total
    FROM order_items i JOIN orders o ON o.id = i.order_id
    WHERE o.cancelled_at IS NULL AND o.created_at >= ? AND o.created_at < ?
    GROUP BY i.product_id, i.name_fr, i.name_ar ORDER BY qty DESC LIMIT 10
  `).all(`${day} 00:00:00`, `${nextDay} 00:00:00`)
  const hours = stmt(`
    SELECT SUBSTR(created_at, 12, 2) AS hour, SUM(total_cents) AS total, COUNT(*) AS count
    FROM orders WHERE cancelled_at IS NULL AND created_at >= ? AND created_at < ? GROUP BY hour ORDER BY hour ASC
  `).all(`${day} 00:00:00`, `${nextDay} 00:00:00`)
  const payments = stmt(`
    SELECT payment_method, SUM(total_cents) AS total, COUNT(*) AS count
    FROM orders WHERE cancelled_at IS NULL AND created_at >= ? AND created_at < ? GROUP BY payment_method
  `).all(`${day} 00:00:00`, `${nextDay} 00:00:00`)

  const cancelled = stmt('SELECT COUNT(*) AS n FROM orders WHERE cancelled_at IS NOT NULL AND created_at >= ? AND created_at < ?')
    .get(`${day} 00:00:00`, `${nextDay} 00:00:00`)

  return {
    date: day,
    total: totalCents / 100,
    count: orders.length,
    cancelled: Number(cancelled?.n || 0),
    average: orders.length ? totalCents / orders.length / 100 : 0,
    top: items.map((i) => ({ nameFr: i.name_fr, nameAr: i.name_ar, qty: Number(i.qty), total: Number(i.total) / 100 })),
    hourly: hours.map((h) => ({ hour: `${h.hour}h`, total: Number(h.total) / 100, count: Number(h.count) })),
    payments: payments.map((p) => ({ method: p.payment_method, total: Number(p.total) / 100, count: Number(p.count) })),
    orders: orders.map(orderRow)
  }
}

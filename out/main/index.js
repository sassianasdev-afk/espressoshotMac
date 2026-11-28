// \0rolldown/runtime.js
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
	if (from && typeof from === "object" || typeof from === "function") {
		for (let key of __getOwnPropNames(from)) if (!__hasOwnProp.call(to, key) && key !== except) {
			desc = __getOwnPropDesc(from, key);
			__defProp(to, key, {
				get: desc && desc.get && !desc.configurable ? desc.get : () => from[key],
				enumerable: !desc || desc.enumerable
			});
		}
	}
	return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", {
	value: mod,
	enumerable: true
}) : target, mod));
let electron = require("electron");
let node_path = require("node:path");
let node_sqlite = require("node:sqlite");
let node_fs = require("node:fs");
let node_crypto = require("node:crypto");
node_path = __toESM(node_path);
node_fs = __toESM(node_fs);
node_crypto = __toESM(node_crypto);
// src/main/storage.js
var baseDir = null;
function getPaths() {
	if (!baseDir) baseDir = electron.app.getPath("userData");
	return {
		baseDir,
		dbPath: node_path.default.join(baseDir, "database.sqlite"),
		imagesDir: node_path.default.join(baseDir, "images"),
		productsDir: node_path.default.join(baseDir, "images", "products"),
		categoriesDir: node_path.default.join(baseDir, "images", "categories"),
		settingsDir: node_path.default.join(baseDir, "images", "settings"),
		backupsDir: node_path.default.join(baseDir, "backups"),
		tmpDir: node_path.default.join(baseDir, "tmp")
	};
}
function ensureDirs() {
	const p = getPaths();
	for (const dir of [
		p.baseDir,
		p.imagesDir,
		p.productsDir,
		p.categoriesDir,
		p.settingsDir,
		p.backupsDir,
		p.tmpDir
	]) node_fs.default.mkdirSync(dir, { recursive: true });
}
var MIME_EXT = {
	"image/jpeg": ".jpg",
	"image/jpg": ".jpg",
	"image/png": ".png",
	"image/webp": ".webp"
};
var EXT_MIME = {
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".png": "image/png",
	".webp": "image/webp"
};
/** Save a base64 data URL (or raw base64) coming from the renderer canvas. */
function saveImage(dataUrl, kind = "products") {
	if (typeof dataUrl !== "string" || !dataUrl.trim()) return "";
	const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.*)$/s);
	if (!match) throw new Error("Format d’image non supporté (utilisez JPG, PNG ou WebP).");
	const ext = MIME_EXT[match[1].toLowerCase()];
	const buffer = Buffer.from(match[2], "base64");
	if (!buffer.length || buffer.length > 0xc00000) throw new Error("Image vide ou trop volumineuse (max 12 Mo).");
	const folder = ["categories", "settings"].includes(kind) ? kind : "products";
	const targetDir = node_path.default.join(getPaths().imagesDir, folder);
	const name = `${node_crypto.default.randomUUID()}${ext}`;
	node_fs.default.mkdirSync(targetDir, { recursive: true });
	node_fs.default.writeFileSync(node_path.default.join(targetDir, name), buffer);
	return `${folder}/${name}`;
}
function resolveImage(rel) {
	if (!rel || typeof rel !== "string") return null;
	const safe = rel.replace(/\\/g, "/");
	if (safe.includes("..") || node_path.default.isAbsolute(safe)) return null;
	const full = node_path.default.resolve(getPaths().imagesDir, safe);
	const root = node_path.default.resolve(getPaths().imagesDir);
	if (!full.startsWith(root + node_path.default.sep)) return null;
	return full;
}
function readImage(rel) {
	const full = resolveImage(rel);
	if (!full || !node_fs.default.existsSync(full)) return "";
	return `data:${EXT_MIME[node_path.default.extname(full).toLowerCase()] || "image/jpeg"};base64,${node_fs.default.readFileSync(full).toString("base64")}`;
}
function deleteImage(rel) {
	const full = resolveImage(rel);
	if (full && node_fs.default.existsSync(full)) try {
		node_fs.default.unlinkSync(full);
	} catch {}
}
/** Checkpoint + copy into <backupsDir>/<timestamp> (or a user-chosen folder). */
function createBackup(destination) {
	const p = getPaths();
	const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-").slice(0, 19);
	const target = destination ? node_path.default.join(destination, `EspressoShot-backup-${stamp}`) : node_path.default.join(p.backupsDir, stamp);
	node_fs.default.mkdirSync(node_path.default.join(target, "images"), { recursive: true });
	try {
		const { checkpoint } = globalThis.__espressoDb || {};
		if (checkpoint) checkpoint();
	} catch {}
	node_fs.default.copyFileSync(p.dbPath, node_path.default.join(target, "database.sqlite"));
	node_fs.default.cpSync(p.imagesDir, node_path.default.join(target, "images"), {
		recursive: true,
		force: true
	});
	node_fs.default.writeFileSync(node_path.default.join(target, "manifest.json"), JSON.stringify({
		app: "EspressoShot",
		version: electron.app.getVersion(),
		createdAt: (/* @__PURE__ */ new Date()).toISOString()
	}, null, 2));
	return target;
}
function listBackups() {
	const p = getPaths();
	if (!node_fs.default.existsSync(p.backupsDir)) return [];
	return node_fs.default.readdirSync(p.backupsDir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => ({
		name: e.name,
		path: node_path.default.join(p.backupsDir, e.name),
		date: node_fs.default.statSync(node_path.default.join(p.backupsDir, e.name)).mtime.toISOString()
	})).sort((a, b) => b.name.localeCompare(a.name));
}
function pruneBackups(keep = 7) {
	const all = listBackups();
	for (const backup of all.slice(keep)) node_fs.default.rmSync(backup.path, {
		recursive: true,
		force: true
	});
}
/** Copy from a backup folder into the live data directory. DB must be closed by caller. */
function restoreBackup(source) {
	const dbFile = node_path.default.join(source, "database.sqlite");
	if (!node_fs.default.existsSync(dbFile)) throw new Error("Ce dossier ne contient pas de base de données EspressoShot.");
	const p = getPaths();
	node_fs.default.mkdirSync(p.baseDir, { recursive: true });
	node_fs.default.copyFileSync(dbFile, p.dbPath);
	const srcImages = node_path.default.join(source, "images");
	if (node_fs.default.existsSync(srcImages)) {
		node_fs.default.rmSync(p.imagesDir, {
			recursive: true,
			force: true
		});
		node_fs.default.cpSync(srcImages, p.imagesDir, {
			recursive: true,
			force: true
		});
	}
	return true;
}
// src/main/db.js
var db = null;
var DEFAULT_SETTINGS = {
	shop_name: "EspressoShot",
	shop_address: "",
	shop_phone: "",
	shop_footer: "Merci et à bientôt !",
	logo: "",
	language: "fr",
	printer_mode: "windows",
	printer_name: "",
	receipt_width: "80"
};
function now() {
	const d = /* @__PURE__ */ new Date();
	return (/* @__PURE__ */ new Date(d.getTime() - d.getTimezoneOffset() * 6e4)).toISOString().slice(0, 19).replace("T", " ");
}
function initDb() {
	const { dbPath } = getPaths();
	db = new node_sqlite.DatabaseSync(dbPath);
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
  `);
	if (!db.prepare("PRAGMA table_info(orders)").all().map((c) => c.name).includes("cancelled_at")) db.exec("ALTER TABLE orders ADD COLUMN cancelled_at TEXT");
	const insertSetting = db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)");
	for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) insertSetting.run(key, value);
	globalThis.__espressoDb = { checkpoint: () => {
		try {
			db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
		} catch {}
	} };
	return db;
}
function closeDb() {
	if (db) {
		try {
			db.close();
		} catch {}
		db = null;
	}
}
function stmt(sql) {
	if (!db) throw new Error("Base de données non initialisée.");
	return db.prepare(sql);
}
function getSettings() {
	const rows = stmt("SELECT key, value FROM settings").all();
	return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}
function setSettings(values) {
	const upsert = stmt("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value");
	db.exec("BEGIN");
	try {
		for (const [key, value] of Object.entries(values || {})) if (key in DEFAULT_SETTINGS) upsert.run(key, String(value ?? ""));
		db.exec("COMMIT");
	} catch (e) {
		db.exec("ROLLBACK");
		throw e;
	}
	return getSettings();
}
function categoryRow(r) {
	return {
		id: r.id,
		nameFr: r.name_fr,
		nameAr: r.name_ar,
		image: r.image,
		sortOrder: r.sort_order,
		active: !!r.active,
		productCount: r.product_count ?? 0
	};
}
function listCategories({ includeInactive = true } = {}) {
	return stmt(`
    SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.active = 1) AS product_count
    FROM categories c
    ${includeInactive ? "" : "WHERE c.active = 1"}
    ORDER BY c.sort_order ASC, c.id ASC
  `).all().map(categoryRow);
}
function saveCategory(data) {
	const nameFr = String(data?.nameFr || "").trim();
	if (!nameFr) throw new Error("Le nom de la catégorie est obligatoire.");
	const values = [
		nameFr,
		String(data?.nameAr || "").trim(),
		String(data?.image || ""),
		Number(data?.sortOrder) || 0,
		data?.active === false ? 0 : 1
	];
	if (data?.id) {
		stmt(`UPDATE categories SET name_fr = ?, name_ar = ?, image = ?, sort_order = ?, active = ? WHERE id = ?`).run(...values, data.id);
		return { id: Number(data.id) };
	}
	const result = stmt("INSERT INTO categories (name_fr, name_ar, image, sort_order, active) VALUES (?, ?, ?, ?, ?)").run(...values);
	return { id: Number(result.lastInsertRowid) };
}
/**
* mode: 'deactivate' (category + its products hidden) or 'move' (products moved then category removed)
*/
function deleteCategory(id, { mode = "deactivate", targetId = null } = {}) {
	const count = stmt("SELECT COUNT(*) AS n FROM products WHERE category_id = ?").get(id)?.n || 0;
	db.exec("BEGIN");
	try {
		if (mode === "move" && targetId) {
			stmt("UPDATE products SET category_id = ?, updated_at = ? WHERE category_id = ?").run(targetId, now(), id);
			stmt("DELETE FROM categories WHERE id = ?").run(id);
		} else {
			stmt("UPDATE categories SET active = 0 WHERE id = ?").run(id);
			stmt("UPDATE products SET active = 0, updated_at = ? WHERE category_id = ?").run(now(), id);
		}
		db.exec("COMMIT");
	} catch (e) {
		db.exec("ROLLBACK");
		throw e;
	}
	return { affectedProducts: Number(count) };
}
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
		categoryNameFr: r.category_name_fr || "",
		categoryNameAr: r.category_name_ar || ""
	};
}
function listProducts({ categoryId = null, includeInactive = true, search = "" } = {}) {
	const where = [];
	const args = [];
	if (!includeInactive) where.push("p.active = 1");
	if (categoryId) {
		where.push("p.category_id = ?");
		args.push(categoryId);
	}
	if (search) {
		where.push("(LOWER(p.name_fr) LIKE ? OR LOWER(p.name_ar) LIKE ?)");
		args.push(`%${String(search).toLowerCase()}%`, `%${String(search).toLowerCase()}%`);
	}
	return stmt(`
    SELECT p.*, c.name_fr AS category_name_fr, c.name_ar AS category_name_ar
    FROM products p LEFT JOIN categories c ON c.id = p.category_id
    ${where.length ? "WHERE " + where.join(" AND ") : ""}
    ORDER BY c.sort_order ASC, p.sort_order ASC, p.id ASC
  `).all(...args).map(productRow);
}
function saveProduct(data) {
	const nameFr = String(data?.nameFr || "").trim();
	if (!nameFr) throw new Error("Le nom du produit est obligatoire.");
	const price = Number(data?.price);
	if (!Number.isFinite(price) || price < 0) throw new Error("Prix invalide.");
	const values = [
		data?.categoryId ? Number(data.categoryId) : null,
		nameFr,
		String(data?.nameAr || "").trim(),
		String(data?.descriptionFr || "").trim(),
		String(data?.descriptionAr || "").trim(),
		Math.round(price * 100),
		String(data?.image || ""),
		data?.active === false ? 0 : 1,
		Number(data?.sortOrder) || 0,
		now()
	];
	if (data?.id) {
		stmt(`UPDATE products SET category_id = ?, name_fr = ?, name_ar = ?, description_fr = ?, description_ar = ?,
          price_cents = ?, image = ?, active = ?, sort_order = ?, updated_at = ? WHERE id = ?`).run(...values, data.id);
		return { id: Number(data.id) };
	}
	const result = stmt(`INSERT INTO products (category_id, name_fr, name_ar, description_fr, description_ar,
    price_cents, image, active, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(...values.slice(0, 9), now(), now());
	return { id: Number(result.lastInsertRowid) };
}
function deleteProduct(id, mode = "deactivate") {
	const used = stmt("SELECT COUNT(*) AS n FROM order_items WHERE product_id = ?").get(id)?.n || 0;
	if (mode === "hard" && used === 0) {
		stmt("DELETE FROM products WHERE id = ?").run(id);
		return {
			deleted: true,
			usedHistory: 0
		};
	}
	stmt("UPDATE products SET active = 0, updated_at = ? WHERE id = ?").run(now(), id);
	return {
		deleted: false,
		usedHistory: Number(used)
	};
}
function createOrder({ items = [], note = "", paymentMethod = "cash" } = {}) {
	const clean = items.map((i) => ({
		productId: i.productId || null,
		nameFr: String(i.nameFr || ""),
		nameAr: String(i.nameAr || ""),
		unitPrice: Math.round(Number(i.unitPrice) * 100),
		qty: Math.max(1, Math.round(Number(i.qty) || 1))
	})).filter((i) => i.nameFr && i.unitPrice > 0);
	if (!clean.length) throw new Error("Le panier est vide.");
	const total = clean.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);
	const stamp = now();
	const day = stamp.slice(0, 10).replace(/-/g, "");
	const countToday = stmt("SELECT COUNT(*) AS n FROM orders WHERE created_at LIKE ?").get(`${stamp.slice(0, 10)}%`)?.n || 0;
	const number = `CMD-${day}-${String(countToday + 1).padStart(3, "0")}`;
	let orderId;
	db.exec("BEGIN");
	try {
		const result = stmt(`INSERT INTO orders (number, created_at, total_cents, payment_method, note) VALUES (?, ?, ?, ?, ?)`).run(number, stamp, total, paymentMethod === "cash" ? "cash" : String(paymentMethod), String(note || "").trim());
		orderId = Number(result.lastInsertRowid);
		const insertItem = stmt(`INSERT INTO order_items (order_id, product_id, name_fr, name_ar, unit_price_cents, qty, line_total_cents)
      VALUES (?, ?, ?, ?, ?, ?, ?)`);
		for (const item of clean) insertItem.run(orderId, item.productId, item.nameFr, item.nameAr, item.unitPrice, item.qty, item.unitPrice * item.qty);
		db.exec("COMMIT");
	} catch (e) {
		db.exec("ROLLBACK");
		throw e;
	}
	return getOrder(orderId);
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
	};
}
function listOrders({ from = "", to = "", search = "", limit = 300 } = {}) {
	const where = [];
	const args = [];
	if (from) {
		where.push("created_at >= ?");
		args.push(`${from} 00:00:00`);
	}
	if (to) {
		where.push("created_at <= ?");
		args.push(`${to} 23:59:59`);
	}
	if (search) {
		where.push("(LOWER(number) LIKE ? OR LOWER(note) LIKE ?)");
		args.push(`%${search.toLowerCase()}%`, `%${search.toLowerCase()}%`);
	}
	return stmt(`
    SELECT o.*, (SELECT COUNT(*) FROM order_items i WHERE i.order_id = o.id) AS item_count
    FROM orders o ${where.length ? "WHERE " + where.join(" AND ") : ""}
    ORDER BY o.id DESC LIMIT ?
  `).all(...args, Math.min(Number(limit) || 300, 1e3)).map(orderRow);
}
function getOrder(id) {
	const row = stmt("SELECT * FROM orders WHERE id = ?").get(id);
	if (!row) return null;
	const items = stmt("SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC").all(id).map((i) => ({
		id: i.id,
		productId: i.product_id,
		nameFr: i.name_fr,
		nameAr: i.name_ar,
		unitPrice: Number(i.unit_price_cents) / 100,
		qty: i.qty,
		lineTotal: Number(i.line_total_cents) / 100
	}));
	return {
		...orderRow(row),
		items
	};
}
function markPrinted(id) {
	stmt("UPDATE orders SET printed_at = ? WHERE id = ?").run(now(), id);
	return true;
}
function cancelOrder(id, cancelled = true) {
	stmt("UPDATE orders SET cancelled_at = ? WHERE id = ?").run(cancelled ? now() : null, id);
	return getOrder(id);
}
function deleteOrder(id) {
	const result = stmt("DELETE FROM orders WHERE id = ?").run(id);
	return Number(result.changes) > 0;
}
function dailyReport(date) {
	const day = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : now().slice(0, 10);
	const next = /* @__PURE__ */ new Date(`${day}T12:00:00`);
	next.setDate(next.getDate() + 1);
	const pad = (n) => String(n).padStart(2, "0");
	const nextDay = `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`;
	const orders = stmt("SELECT * FROM orders WHERE cancelled_at IS NULL AND created_at >= ? AND created_at < ? ORDER BY id DESC").all(`${day} 00:00:00`, `${nextDay} 00:00:00`);
	const totalCents = orders.reduce((s, o) => s + Number(o.total_cents), 0);
	const items = stmt(`
    SELECT i.name_fr, i.name_ar, SUM(i.qty) AS qty, SUM(i.line_total_cents) AS total
    FROM order_items i JOIN orders o ON o.id = i.order_id
    WHERE o.cancelled_at IS NULL AND o.created_at >= ? AND o.created_at < ?
    GROUP BY i.product_id, i.name_fr, i.name_ar ORDER BY qty DESC LIMIT 10
  `).all(`${day} 00:00:00`, `${nextDay} 00:00:00`);
	const hours = stmt(`
    SELECT SUBSTR(created_at, 12, 2) AS hour, SUM(total_cents) AS total, COUNT(*) AS count
    FROM orders WHERE cancelled_at IS NULL AND created_at >= ? AND created_at < ? GROUP BY hour ORDER BY hour ASC
  `).all(`${day} 00:00:00`, `${nextDay} 00:00:00`);
	const payments = stmt(`
    SELECT payment_method, SUM(total_cents) AS total, COUNT(*) AS count
    FROM orders WHERE cancelled_at IS NULL AND created_at >= ? AND created_at < ? GROUP BY payment_method
  `).all(`${day} 00:00:00`, `${nextDay} 00:00:00`);
	const cancelled = stmt("SELECT COUNT(*) AS n FROM orders WHERE cancelled_at IS NOT NULL AND created_at >= ? AND created_at < ?").get(`${day} 00:00:00`, `${nextDay} 00:00:00`);
	return {
		date: day,
		total: totalCents / 100,
		count: orders.length,
		cancelled: Number(cancelled?.n || 0),
		average: orders.length ? totalCents / orders.length / 100 : 0,
		top: items.map((i) => ({
			nameFr: i.name_fr,
			nameAr: i.name_ar,
			qty: Number(i.qty),
			total: Number(i.total) / 100
		})),
		hourly: hours.map((h) => ({
			hour: `${h.hour}h`,
			total: Number(h.total) / 100,
			count: Number(h.count)
		})),
		payments: payments.map((p) => ({
			method: p.payment_method,
			total: Number(p.total) / 100,
			count: Number(p.count)
		})),
		orders: orders.map(orderRow)
	};
}
// src/main/receipt.js
var esc = (value) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
var money = (centsOrDirhams, isCents = true) => {
	return `${(isCents ? Number(centsOrDirhams) / 100 : Number(centsOrDirhams)).toFixed(2).replace(".", ",")} DH`;
};
function logoHtml(settings) {
	const src = readImage(settings.logo);
	if (!src) return "";
	return `<img class="logo" src="${src}" alt="" />`;
}
function baseHtml(settings, dir, body) {
	const ar = dir === "rtl";
	return `<!doctype html><html lang="${ar ? "ar" : "fr"}" dir="${dir}"><head><meta charset="utf-8" />
<title>Ticket</title><style>
@page { size: ${settings.receipt_width === "58" ? "58mm" : "80mm"} auto; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { width: ${settings.receipt_width === "58" ? "58mm" : "80mm"}; padding: 4mm 3mm; background: #fff; color: #000;
  font-family: ${ar ? "'Segoe UI', Tahoma, Arial" : "'Consolas', 'Courier New', monospace"}; font-size: 10.5px; line-height: 1.35; }
.center { text-align: center; }
.logo { display: block; max-width: 26mm; max-height: 16mm; margin: 0 auto 2mm auto; object-fit: contain; }
.shop { font-size: 15px; font-weight: 700; letter-spacing: .3px; }
.meta { font-size: 10px; margin-top: 1mm; }
.dash { border-top: 1px dashed #000; margin: 3mm 0; }
table { width: 100%; border-collapse: collapse; }
th, td { padding: 1.1mm 0; vertical-align: top; }
th { text-align: ${ar ? "right" : "left"}; border-bottom: 1px dashed #000; font-size: 10px; }
td.qty, td.price { text-align: ${ar ? "left" : "right"}; white-space: nowrap; }
td.price { width: 22mm; }
.total { display: flex; justify-content: space-between; font-size: 14px; font-weight: 700; margin-top: 2mm; }
.footer { margin-top: 4mm; font-size: 10px; }
.small { font-size: 9px; color: #444; }
h2 { font-size: 13px; margin: 0 0 2mm; }
.stats { display: flex; justify-content: space-between; padding: 1mm 0; border-bottom: 1px dotted #999; }
.bar { height: 4px; background: #000; margin: .5mm 0 1.5mm; }
</style></head><body>${body}</body></html>`;
}
function orderReceiptHtml(order, settings, lang = "fr") {
	const dir = lang === "ar" ? "rtl" : "ltr";
	const ar = lang === "ar";
	const rows = (order.items || []).map((i) => {
		const name = ar && i.nameAr ? i.nameAr : i.nameFr;
		return `<tr><td class="qty">${i.qty} x</td><td>${esc(name)}</td><td class="price">${esc(money(i.lineTotal, false))}</td></tr>`;
	}).join("");
	return baseHtml(settings, dir, `
    ${logoHtml(settings)}
    <div class="center shop">${esc(settings.shop_name || "EspressoShot")}</div>
    ${settings.shop_address ? `<div class="center meta">${esc(settings.shop_address)}</div>` : ""}
    ${settings.shop_phone ? `<div class="center meta">${esc(settings.shop_phone)}</div>` : ""}
    <div class="dash"></div>
    <div class="stats"><span>${ar ? "رقم" : "N°"}</span><span>${esc(order.number)}</span></div>
    <div class="stats"><span>${ar ? "التاريخ" : "Date"}</span><span>${esc(order.createdAt?.replace("T", " ").slice(0, 16))}</span></div>
    <div class="dash"></div>
    <table><thead><tr><th class="qty">${ar ? "العدد" : "Qté"}</th><th>${ar ? "المنتوج" : "Désignation"}</th><th class="price">${ar ? "المبلغ" : "Prix"}</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="dash"></div>
    <div class="total"><span>${ar ? "الإجمالي" : "TOTAL"}</span><span>${esc(money(order.total, false))}</span></div>
    <div class="center small">${ar ? "دفع نقدي" : "Payé en espèces"}</div>
    ${order.note ? `<div class="dash"></div><div class="small">${ar ? "ملاحظة" : "Note"} : ${esc(order.note)}</div>` : ""}
    <div class="dash"></div>
    <div class="center footer">${esc(settings.shop_footer || "")}</div>
    <div class="center small">${ar ? "شكرا لزيارتكم" : "Merci pour votre visite !"}</div>
  `);
}
function reportHtml(report, settings, lang = "fr") {
	const ar = lang === "ar";
	const max = Math.max(1, ...report.hourly.map((h) => h.total));
	const rows = report.top.map((t) => `<div class="stats"><span>${esc(ar && t.nameAr ? t.nameAr : t.nameFr)} × ${t.qty}</span><span>${esc(money(t.total, false))}</span></div>`).join("");
	const bars = report.hourly.map((h) => `<div class="small">${esc(h.hour)} — ${esc(money(h.total, false))}</div><div class="bar" style="width:${Math.max(2, h.total / max * 100)}%"></div>`).join("");
	const body = `
    ${logoHtml(settings)}
    <div class="center shop">${esc(settings.shop_name || "EspressoShot")}</div>
    <div class="center meta">${ar ? "تقرير اليوم" : "Rapport journalier"} — ${esc(report.date)}</div>
    <div class="dash"></div>
    <h2>${ar ? "الملخص" : "Résumé"}</h2>
    <div class="stats"><span>${ar ? "المبيعات" : "Ventes"}</span><span>${esc(money(report.total, false))}</span></div>
    <div class="stats"><span>${ar ? "عدد الطلبات" : "Commandes"}</span><span>${report.count}</span></div>
    <div class="stats"><span>${ar ? "متوسط الطلب" : "Panier moyen"}</span><span>${esc(money(report.average, false))}</span></div>
    <div class="dash"></div>
    <h2>${ar ? "الأكثر مبيعا" : "Top produits"}</h2>${rows || `<div class="small">${ar ? "لا توجد بيانات" : "Aucune donnée"}</div>`}
    <div class="dash"></div>
    <h2>${ar ? "حسب الساعة" : "Par heure"}</h2>${bars || `<div class="small">${ar ? "لا توجد بيانات" : "Aucune donnée"}</div>`}
    <div class="dash"></div>
    <div class="center small">EspressoShot — ${(/* @__PURE__ */ new Date()).toLocaleString(ar ? "ar-MA" : "fr-FR")}</div>
  `;
	return baseHtml(settings, ar ? "rtl" : "ltr", body);
}
function writeTempHtml(html) {
	const { tmpDir } = getPaths();
	const file = `${tmpDir}/ticket-${Date.now()}-${Math.random().toString(36).slice(2)}.html`;
	node_fs.default.writeFileSync(file, html, "utf8");
	return file;
}
// src/main/printer.js
var mainWindowRef = null;
function setMainWindow(win) {
	mainWindowRef = win;
}
async function listPrinters() {
	if (!mainWindowRef || mainWindowRef.isDestroyed()) return [];
	try {
		return (await mainWindowRef.webContents.getPrintersAsync()).map((p) => ({
			name: p.name,
			displayName: p.displayName || p.name,
			isDefault: !!p.isDefault
		}));
	} catch {
		return [];
	}
}
function printOptions(settings, silent) {
	const options = {
		silent,
		printBackground: true,
		margins: { marginType: "none" }
	};
	if (settings?.printer_name) options.deviceName = settings.printer_name;
	return options;
}
/** Render an HTML receipt in a hidden window and send it to the system printer (Windows/macOS). */
async function sendToPrinter(html, settings, silent = true) {
	const file = writeTempHtml(html);
	const win = new electron.BrowserWindow({
		show: false,
		width: 380,
		height: 700,
		webPreferences: {
			nodeIntegration: false,
			contextIsolation: true
		}
	});
	try {
		await win.loadFile(file);
		await new Promise((resolve) => setTimeout(resolve, 180));
		return await new Promise((resolve) => {
			win.webContents.print(printOptions(settings, silent), (success, failureReason) => {
				resolve({
					success: !!success,
					failureReason: failureReason || ""
				});
			});
		});
	} catch (error) {
		return {
			success: false,
			failureReason: error.message
		};
	} finally {
		if (!win.isDestroyed()) win.destroy();
		try {
			node_fs.default.rmSync(file, { force: true });
		} catch {}
	}
}
async function printOrder(order, settings, lang = "fr", silent = true) {
	if (settings?.printer_mode === "escpos") return {
		success: false,
		failureReason: "Mode ESC/POS indisponible : choisissez le mode « Imprimante système » dans les paramètres."
	};
	const html = orderReceiptHtml(order, settings, lang);
	const first = await sendToPrinter(html, settings, silent);
	if (first.success) return first;
	if (silent) {
		const fallback = await sendToPrinter(html, settings, false);
		if (fallback.success) return {
			...fallback,
			usedDialog: true
		};
		return fallback;
	}
	return first;
}
async function printReport(report, settings, lang = "fr", silent = true) {
	if (settings?.printer_mode === "escpos") return {
		success: false,
		failureReason: "Mode ESC/POS non disponible pour le rapport."
	};
	return sendToPrinter(reportHtml(report, settings, lang), settings, silent);
}
async function testPrint(settings, lang = "fr") {
	const d = /* @__PURE__ */ new Date();
	return printOrder({
		number: "TEST",
		createdAt: (/* @__PURE__ */ new Date(d.getTime() - d.getTimezoneOffset() * 6e4)).toISOString().slice(0, 19).replace("T", " "),
		note: "",
		total: 0,
		items: [{
			nameFr: "Ticket de test",
			nameAr: "تذكرة اختبار",
			qty: 1,
			lineTotal: 0
		}]
	}, settings, lang, true);
}
// src/main/ipc.js
function handle(channel, fn) {
	electron.ipcMain.handle(channel, async (_event, ...args) => {
		try {
			return {
				ok: true,
				data: await fn(...args)
			};
		} catch (error) {
			return {
				ok: false,
				error: error?.message || String(error)
			};
		}
	});
}
function registerIpc() {
	handle("categories:list", (opts) => listCategories(opts));
	handle("categories:save", (data) => saveCategory(data));
	handle("categories:delete", (id, opts) => deleteCategory(id, opts));
	handle("products:list", (opts) => listProducts(opts));
	handle("products:save", (data) => saveProduct(data));
	handle("products:delete", (id, mode) => deleteProduct(id, mode));
	handle("orders:create", (data) => createOrder(data));
	handle("orders:list", (opts) => listOrders(opts));
	handle("orders:get", (id) => getOrder(id));
	handle("orders:printed", (id) => markPrinted(id));
	handle("orders:cancel", (id) => cancelOrder(id, true));
	handle("orders:restore", (id) => cancelOrder(id, false));
	handle("orders:delete", (id) => deleteOrder(id));
	handle("report:daily", (date) => dailyReport(date));
	handle("receipt:html", (id, settings, lang) => {
		const order = getOrder(id);
		if (!order) throw new Error("Commande introuvable.");
		return orderReceiptHtml(order, settings || getSettings(), lang);
	});
	handle("settings:get", () => getSettings());
	handle("settings:save", (values) => setSettings(values));
	handle("image:save", (dataUrl, kind) => saveImage(dataUrl, kind));
	handle("image:read", (rel) => readImage(rel));
	handle("image:delete", (rel) => deleteImage(rel));
	handle("printer:list", () => listPrinters());
	handle("printer:test", (settings, lang) => testPrint(settings, lang));
	handle("printer:printOrder", (id, settings, lang) => {
		const order = getOrder(id);
		if (!order) throw new Error("Commande introuvable.");
		return printOrder(order, settings, lang);
	});
	handle("printer:printReport", (report, settings, lang) => printReport(report, settings, lang));
	handle("backup:create", () => {
		const path = createBackup();
		pruneBackups(7);
		return path;
	});
	handle("backup:list", () => listBackups());
	handle("backup:pickFolder", async () => {
		const result = await electron.dialog.showOpenDialog({
			properties: ["openDirectory"],
			title: "Choisir un dossier"
		});
		return result.canceled ? null : result.filePaths[0];
	});
	handle("backup:export", async () => {
		const result = await electron.dialog.showOpenDialog({
			properties: ["openDirectory"],
			title: "Choisir le dossier de sauvegarde"
		});
		if (result.canceled) return null;
		return createBackup(result.filePaths[0]);
	});
	handle("backup:restore", async (folder) => {
		if ((await electron.dialog.showMessageBox({
			type: "warning",
			buttons: ["Annuler", "Restaurer"],
			defaultId: 0,
			cancelId: 0,
			title: "Restaurer la sauvegarde",
			message: "Toutes les données actuelles seront remplacées. Continuer ?"
		})).response !== 1) return false;
		closeDb();
		try {
			restoreBackup(folder);
		} finally {
			initDb();
		}
		return true;
	});
	handle("app:paths", () => getPaths());
	handle("app:version", () => electron.app.getVersion());
	handle("app:relaunch", () => {
		electron.app.relaunch();
		setTimeout(() => electron.app.exit(0), 150);
		return true;
	});
	handle("app:openFolder", (folder) => {
		import("electron").then(({ shell }) => shell.openPath(folder));
		return true;
	});
	handle("app:minimize", () => electron.BrowserWindow.getAllWindows()[0]?.minimize());
}
// src/main/index.js
var isDev = !!process.env["ELECTRON_RENDERER_URL"];
electron.app.setName("EspressoShot");
if (!electron.app.requestSingleInstanceLock()) electron.app.quit();
else {
	let mainWindow = null;
	function createWindow() {
		mainWindow = new electron.BrowserWindow({
			width: 1360,
			height: 860,
			minWidth: 940,
			minHeight: 620,
			show: false,
			backgroundColor: "#f6f5f2",
			title: "EspressoShot — Gestion Café",
			icon: node_path.default.join(electron.app.getAppPath(), "assets", process.platform === "darwin" ? "icon-mac.png" : "icon.png"),
			webPreferences: {
				preload: node_path.default.join(electron.app.getAppPath(), "out", "preload", "index.js"),
				contextIsolation: true,
				nodeIntegration: false,
				sandbox: false
			}
		});
		setMainWindow(mainWindow);
		if (isDev) {
			mainWindow.loadURL(process.env["ELECTRON_RENDERER_URL"]);
			mainWindow.webContents.openDevTools({ mode: "detach" });
		} else mainWindow.loadFile(node_path.default.join(electron.app.getAppPath(), "out", "renderer", "index.html"));
		mainWindow.once("ready-to-show", () => mainWindow.show());
		mainWindow.on("closed", () => {
			mainWindow = null;
		});
		mainWindow.webContents.setWindowOpenHandler(({ url }) => {
			electron.shell.openExternal(url);
			return { action: "deny" };
		});
	}
	electron.app.whenReady().then(() => {
		ensureDirs();
		initDb();
		try {
			createBackup();
			pruneBackups(7);
		} catch (error) {
			console.warn("Sauvegarde automatique ignorée:", error.message);
		}
		registerIpc();
		if (!isDev) electron.Menu.setApplicationMenu(null);
		createWindow();
		electron.app.on("activate", () => {
			if (electron.BrowserWindow.getAllWindows().length === 0) createWindow();
		});
	});
	electron.app.on("second-instance", () => {
		if (mainWindow) {
			if (mainWindow.isMinimized()) mainWindow.restore();
			mainWindow.focus();
		}
	});
	electron.app.on("window-all-closed", () => {
		if (process.platform !== "darwin") electron.app.quit();
	});
	electron.app.on("before-quit", () => closeDb());
}

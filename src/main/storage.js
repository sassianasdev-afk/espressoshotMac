import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

let baseDir = null

export function getPaths() {
  if (!baseDir) {
    baseDir = app.getPath('userData')
  }
  return {
    baseDir,
    dbPath: path.join(baseDir, 'database.sqlite'),
    imagesDir: path.join(baseDir, 'images'),
    productsDir: path.join(baseDir, 'images', 'products'),
    categoriesDir: path.join(baseDir, 'images', 'categories'),
    settingsDir: path.join(baseDir, 'images', 'settings'),
    backupsDir: path.join(baseDir, 'backups'),
    tmpDir: path.join(baseDir, 'tmp')
  }
}

export function ensureDirs() {
  const p = getPaths()
  for (const dir of [p.baseDir, p.imagesDir, p.productsDir, p.categoriesDir, p.settingsDir, p.backupsDir, p.tmpDir]) {
    fs.mkdirSync(dir, { recursive: true })
  }
}

const MIME_EXT = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp'
}
const EXT_MIME = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp'
}

/** Save a base64 data URL (or raw base64) coming from the renderer canvas. */
export function saveImage(dataUrl, kind = 'products') {
  if (typeof dataUrl !== 'string' || !dataUrl.trim()) return ''
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.*)$/s)
  if (!match) throw new Error('Format d’image non supporté (utilisez JPG, PNG ou WebP).')
  const ext = MIME_EXT[match[1].toLowerCase()]
  const buffer = Buffer.from(match[2], 'base64')
  if (!buffer.length || buffer.length > 12 * 1024 * 1024) {
    throw new Error('Image vide ou trop volumineuse (max 12 Mo).')
  }
  const folder = ['categories', 'settings'].includes(kind) ? kind : 'products'
  const targetDir = path.join(getPaths().imagesDir, folder)
  const name = `${crypto.randomUUID()}${ext}`
  fs.mkdirSync(targetDir, { recursive: true })
  fs.writeFileSync(path.join(targetDir, name), buffer)
  return `${folder}/${name}`
}

function resolveImage(rel) {
  if (!rel || typeof rel !== 'string') return null
  const safe = rel.replace(/\\/g, '/')
  if (safe.includes('..') || path.isAbsolute(safe)) return null
  const full = path.resolve(getPaths().imagesDir, safe)
  const root = path.resolve(getPaths().imagesDir)
  if (!full.startsWith(root + path.sep)) return null
  return full
}

export function readImage(rel) {
  const full = resolveImage(rel)
  if (!full || !fs.existsSync(full)) return ''
  const ext = path.extname(full).toLowerCase()
  const mime = EXT_MIME[ext] || 'image/jpeg'
  return `data:${mime};base64,${fs.readFileSync(full).toString('base64')}`
}

export function deleteImage(rel) {
  const full = resolveImage(rel)
  if (full && fs.existsSync(full)) {
    try { fs.unlinkSync(full) } catch { /* ignore */ }
  }
}

/** Checkpoint + copy into <backupsDir>/<timestamp> (or a user-chosen folder). */
export function createBackup(destination) {
  const p = getPaths()
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const target = destination ? path.join(destination, `EspressoShot-backup-${stamp}`) : path.join(p.backupsDir, stamp)
  fs.mkdirSync(path.join(target, 'images'), { recursive: true })

  // Force a clean checkpoint so the single .sqlite file is self-contained.
  try {
    const { checkpoint } = globalThis.__espressoDb || {}
    if (checkpoint) checkpoint()
  } catch { /* ignore */ }

  fs.copyFileSync(p.dbPath, path.join(target, 'database.sqlite'))
  fs.cpSync(p.imagesDir, path.join(target, 'images'), { recursive: true, force: true })
  fs.writeFileSync(path.join(target, 'manifest.json'), JSON.stringify({
    app: 'EspressoShot',
    version: app.getVersion(),
    createdAt: new Date().toISOString()
  }, null, 2))
  return target
}

export function listBackups() {
  const p = getPaths()
  if (!fs.existsSync(p.backupsDir)) return []
  return fs.readdirSync(p.backupsDir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => ({
      name: e.name,
      path: path.join(p.backupsDir, e.name),
      date: fs.statSync(path.join(p.backupsDir, e.name)).mtime.toISOString()
    }))
    .sort((a, b) => b.name.localeCompare(a.name))
}

export function pruneBackups(keep = 7) {
  const all = listBackups()
  for (const backup of all.slice(keep)) {
    fs.rmSync(backup.path, { recursive: true, force: true })
  }
}

/** Copy from a backup folder into the live data directory. DB must be closed by caller. */
export function restoreBackup(source) {
  const dbFile = path.join(source, 'database.sqlite')
  if (!fs.existsSync(dbFile)) throw new Error('Ce dossier ne contient pas de base de données EspressoShot.')
  const p = getPaths()
  fs.mkdirSync(p.baseDir, { recursive: true })
  fs.copyFileSync(dbFile, p.dbPath)
  const srcImages = path.join(source, 'images')
  if (fs.existsSync(srcImages)) {
    fs.rmSync(p.imagesDir, { recursive: true, force: true })
    fs.cpSync(srcImages, p.imagesDir, { recursive: true, force: true })
  }
  return true
}

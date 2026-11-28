import { ipcMain, dialog, app, BrowserWindow } from 'electron'
import * as db from './db.js'
import * as storage from './storage.js'
import * as printer from './printer.js'
import { orderReceiptHtml } from './receipt.js'

function handle(channel, fn) {
  ipcMain.handle(channel, async (_event, ...args) => {
    try {
      return { ok: true, data: await fn(...args) }
    } catch (error) {
      return { ok: false, error: error?.message || String(error) }
    }
  })
}

export function registerIpc() {
  // Categories
  handle('categories:list', (opts) => db.listCategories(opts))
  handle('categories:save', (data) => db.saveCategory(data))
  handle('categories:delete', (id, opts) => db.deleteCategory(id, opts))

  // Products
  handle('products:list', (opts) => db.listProducts(opts))
  handle('products:save', (data) => db.saveProduct(data))
  handle('products:delete', (id, mode) => db.deleteProduct(id, mode))

  // Orders
  handle('orders:create', (data) => db.createOrder(data))
  handle('orders:list', (opts) => db.listOrders(opts))
  handle('orders:get', (id) => db.getOrder(id))
  handle('orders:printed', (id) => db.markPrinted(id))
  handle('orders:cancel', (id) => db.cancelOrder(id, true))
  handle('orders:restore', (id) => db.cancelOrder(id, false))
  handle('orders:delete', (id) => db.deleteOrder(id))
  handle('report:daily', (date) => db.dailyReport(date))

  // Ticket preview (HTML rendered by React in an iframe)
  handle('receipt:html', (id, settings, lang) => {
    const order = db.getOrder(id)
    if (!order) throw new Error('Commande introuvable.')
    return orderReceiptHtml(order, settings || db.getSettings(), lang)
  })

  // Settings
  handle('settings:get', () => db.getSettings())
  handle('settings:save', (values) => db.setSettings(values))

  // Images
  handle('image:save', (dataUrl, kind) => storage.saveImage(dataUrl, kind))
  handle('image:read', (rel) => storage.readImage(rel))
  handle('image:delete', (rel) => storage.deleteImage(rel))

  // Printing
  handle('printer:list', () => printer.listPrinters())
  handle('printer:test', (settings, lang) => printer.testPrint(settings, lang))
  handle('printer:printOrder', (id, settings, lang) => {
    const order = db.getOrder(id)
    if (!order) throw new Error('Commande introuvable.')
    return printer.printOrder(order, settings, lang)
  })
  handle('printer:printReport', (report, settings, lang) => printer.printReport(report, settings, lang))

  // Backup
  handle('backup:create', () => { const path = storage.createBackup(); storage.pruneBackups(7); return path })
  handle('backup:list', () => storage.listBackups())
  handle('backup:pickFolder', async () => {
    const result = await dialog.showOpenDialog({ properties: ['openDirectory'], title: 'Choisir un dossier' })
    return result.canceled ? null : result.filePaths[0]
  })
  handle('backup:export', async () => {
    const result = await dialog.showOpenDialog({ properties: ['openDirectory'], title: 'Choisir le dossier de sauvegarde' })
    if (result.canceled) return null
    return storage.createBackup(result.filePaths[0])
  })
  handle('backup:restore', async (folder) => {
    const result = await dialog.showMessageBox({
      type: 'warning',
      buttons: ['Annuler', 'Restaurer'],
      defaultId: 0,
      cancelId: 0,
      title: 'Restaurer la sauvegarde',
      message: 'Toutes les données actuelles seront remplacées. Continuer ?'
    })
    if (result.response !== 1) return false
    db.closeDb()
    try {
      storage.restoreBackup(folder)
    } finally {
      db.initDb()
    }
    return true
  })

  // App
  handle('app:paths', () => storage.getPaths())
  handle('app:version', () => app.getVersion())
  handle('app:relaunch', () => {
    app.relaunch()
    setTimeout(() => app.exit(0), 150)
    return true
  })
  handle('app:openFolder', (folder) => {
    import('electron').then(({ shell }) => shell.openPath(folder))
    return true
  })
  handle('app:minimize', () => BrowserWindow.getAllWindows()[0]?.minimize())
}

export function removeIpc() {
  const channels = [
    'categories:list', 'categories:save', 'categories:delete',
    'products:list', 'products:save', 'products:delete',
    'orders:create', 'orders:list', 'orders:get', 'orders:printed', 'orders:cancel', 'orders:restore', 'orders:delete',
    'report:daily', 'receipt:html',
    'settings:get', 'settings:save',
    'image:save', 'image:read', 'image:delete',
    'printer:list', 'printer:test', 'printer:printOrder', 'printer:printReport',
    'backup:create', 'backup:list', 'backup:pickFolder', 'backup:export', 'backup:restore',
    'app:paths', 'app:version', 'app:relaunch', 'app:openFolder', 'app:minimize'
  ]
  for (const channel of channels) ipcMain.removeHandler(channel)
}

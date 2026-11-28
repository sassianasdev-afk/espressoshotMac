import fs from 'node:fs'
import { BrowserWindow } from 'electron'
import { orderReceiptHtml, reportHtml, writeTempHtml } from './receipt.js'

let mainWindowRef = null

export function setMainWindow(win) {
  mainWindowRef = win
}

export async function listPrinters() {
  if (!mainWindowRef || mainWindowRef.isDestroyed()) return []
  try {
    const printers = await mainWindowRef.webContents.getPrintersAsync()
    return printers.map((p) => ({ name: p.name, displayName: p.displayName || p.name, isDefault: !!p.isDefault }))
  } catch {
    return []
  }
}

function printOptions(settings, silent) {
  const options = {
    silent,
    printBackground: true,
    margins: { marginType: 'none' }
  }
  if (settings?.printer_name) options.deviceName = settings.printer_name
  return options
}

/** Render an HTML receipt in a hidden window and send it to the system printer (Windows/macOS). */
async function sendToPrinter(html, settings, silent = true) {
  const file = writeTempHtml(html)
  const win = new BrowserWindow({
    show: false,
    width: 380,
    height: 700,
    webPreferences: { nodeIntegration: false, contextIsolation: true }
  })
  try {
    await win.loadFile(file)
    await new Promise((resolve) => setTimeout(resolve, 180)) // let the logo image decode
    const result = await new Promise((resolve) => {
      win.webContents.print(printOptions(settings, silent), (success, failureReason) => {
        resolve({ success: !!success, failureReason: failureReason || '' })
      })
    })
    return result
  } catch (error) {
    return { success: false, failureReason: error.message }
  } finally {
    if (!win.isDestroyed()) win.destroy()
    try { fs.rmSync(file, { force: true }) } catch { /* ignore */ }
  }
}

export async function printOrder(order, settings, lang = 'fr', silent = true) {
  if (settings?.printer_mode === 'escpos') {
    return { success: false, failureReason: 'Mode ESC/POS indisponible : choisissez le mode « Imprimante système » dans les paramètres.' }
  }
  const html = orderReceiptHtml(order, settings, lang)
  const first = await sendToPrinter(html, settings, silent)
  if (first.success) return first
  // Silent failure (wrong device name / no default printer): let the user pick one.
  if (silent) {
    const fallback = await sendToPrinter(html, settings, false)
    if (fallback.success) return { ...fallback, usedDialog: true }
    return fallback
  }
  return first
}

export async function printReport(report, settings, lang = 'fr', silent = true) {
  if (settings?.printer_mode === 'escpos') {
    return { success: false, failureReason: 'Mode ESC/POS non disponible pour le rapport.' }
  }
  return sendToPrinter(reportHtml(report, settings, lang), settings, silent)
}

export async function testPrint(settings, lang = 'fr') {
  const d = new Date()
  const stamp = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace('T', ' ')
  const order = {
    number: 'TEST',
    createdAt: stamp,
    note: '',
    total: 0,
    items: [{ nameFr: 'Ticket de test', nameAr: 'تذكرة اختبار', qty: 1, lineTotal: 0 }]
  }
  return printOrder(order, settings, lang, true)
}

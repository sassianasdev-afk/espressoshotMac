import { app, BrowserWindow, Menu, shell } from 'electron'
import path from 'node:path'
import { initDb, closeDb } from './db.js'
import { ensureDirs, createBackup, pruneBackups } from './storage.js'
import { registerIpc } from './ipc.js'
import { setMainWindow } from './printer.js'

const isDev = !!process.env['ELECTRON_RENDERER_URL']
app.setName('EspressoShot')
const gotLock = app.requestSingleInstanceLock()

if (!gotLock) {
  app.quit()
} else {
  let mainWindow = null

  function createWindow() {
    mainWindow = new BrowserWindow({
      width: 1360,
      height: 860,
      minWidth: 940,
      minHeight: 620,
      show: false,
      backgroundColor: '#f6f5f2',
      title: 'EspressoShot — Gestion Café',
      icon: path.join(app.getAppPath(), 'assets', process.platform === 'darwin' ? 'icon-mac.png' : 'icon.png'),
      webPreferences: {
        preload: path.join(app.getAppPath(), 'out', 'preload', 'index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false
      }
    })

    setMainWindow(mainWindow)

    if (isDev) {
      mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
      mainWindow.webContents.openDevTools({ mode: 'detach' })
    } else {
      mainWindow.loadFile(path.join(app.getAppPath(), 'out', 'renderer', 'index.html'))
    }

    mainWindow.once('ready-to-show', () => mainWindow.show())
    mainWindow.on('closed', () => { mainWindow = null })

    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
      shell.openExternal(url)
      return { action: 'deny' }
    })
  }

  app.whenReady().then(() => {
    ensureDirs()
    initDb()
    try {
      createBackup()
      pruneBackups(7)
    } catch (error) {
      console.warn('Sauvegarde automatique ignorée:', error.message)
    }
    registerIpc()
    if (!isDev) Menu.setApplicationMenu(null)
    createWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  app.on('before-quit', () => closeDb())
}

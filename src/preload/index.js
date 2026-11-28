import { contextBridge, ipcRenderer } from 'electron'

const invoke = (channel, ...args) =>
  ipcRenderer.invoke(channel, ...args).then((result) => {
    if (!result || result.ok === false) throw new Error(result?.error || 'Erreur inconnue')
    return result.data
  })

contextBridge.exposeInMainWorld('api', {
  categories: {
    list: (opts) => invoke('categories:list', opts),
    save: (data) => invoke('categories:save', data),
    remove: (id, opts) => invoke('categories:delete', id, opts)
  },
  products: {
    list: (opts) => invoke('products:list', opts),
    save: (data) => invoke('products:save', data),
    remove: (id, mode) => invoke('products:delete', id, mode)
  },
  orders: {
    create: (data) => invoke('orders:create', data),
    list: (opts) => invoke('orders:list', opts),
    get: (id) => invoke('orders:get', id),
    markPrinted: (id) => invoke('orders:printed', id),
    cancel: (id) => invoke('orders:cancel', id),
    restore: (id) => invoke('orders:restore', id),
    remove: (id) => invoke('orders:delete', id)
  },
  receipt: {
    html: (id, settings, lang) => invoke('receipt:html', id, settings, lang)
  },
  report: {
    daily: (date) => invoke('report:daily', date)
  },
  settings: {
    get: () => invoke('settings:get'),
    save: (values) => invoke('settings:save', values)
  },
  image: {
    save: (dataUrl, kind) => invoke('image:save', dataUrl, kind),
    read: (rel) => invoke('image:read', rel),
    remove: (rel) => invoke('image:delete', rel)
  },
  printer: {
    list: () => invoke('printer:list'),
    test: (settings, lang) => invoke('printer:test', settings, lang),
    printOrder: (id, settings, lang) => invoke('printer:printOrder', id, settings, lang),
    printReport: (report, settings, lang) => invoke('printer:printReport', report, settings, lang)
  },
  backup: {
    create: () => invoke('backup:create'),
    list: () => invoke('backup:list'),
    pickFolder: () => invoke('backup:pickFolder'),
    export: () => invoke('backup:export'),
    restore: (folder) => invoke('backup:restore', folder)
  },
  app: {
    paths: () => invoke('app:paths'),
    version: () => invoke('app:version'),
    relaunch: () => invoke('app:relaunch'),
    openFolder: (folder) => invoke('app:openFolder', folder),
    minimize: () => invoke('app:minimize')
  }
})

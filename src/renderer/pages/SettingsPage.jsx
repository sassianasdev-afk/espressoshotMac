import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Save, Printer, RotateCcw, RefreshCw, FolderOpen, Download, Database, CheckCircle2, Info } from 'lucide-react'
import ImagePicker from '../components/ImagePicker.jsx'
import { useToast } from '../components/Toast.jsx'
import { changeLanguage } from '../i18n/index.js'
import { displayDate } from '../utils.js'

export default function SettingsPage({ settings, reload }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const [form, setForm] = useState(settings)
  const [printers, setPrinters] = useState([])
  const [backups, setBackups] = useState([])
  const [paths, setPaths] = useState({})
  const [version, setVersion] = useState('')
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)

  useEffect(() => { setForm(settings) }, [settings])

  const loadExtras = async () => {
    try {
      const [p, b, pathsData, v] = await Promise.all([
        window.api.printer.list(), window.api.backup.list(), window.api.app.paths(), window.api.app.version()
      ])
      setPrinters(p)
      setBackups(b)
      setPaths(pathsData)
      setVersion(v)
    } catch (error) {
      toast.error(error.message)
    }
  }

  useEffect(() => { loadExtras() }, [])

  function setField(key, value) { setForm((f) => ({ ...f, [key]: value })) }

  async function save() {
    setSaving(true)
    try {
      let logo = form.logo
      if (logo && String(logo).startsWith('data:')) {
        const old = settings.logo
        logo = await window.api.image.save(logo, 'settings')
        if (old && old !== logo) await window.api.image.remove(old)
      }
      const next = await window.api.settings.save({ ...form, logo })
      await changeLanguage(next.language || 'fr')
      toast.success(t('common.saved'))
      reload()
      loadExtras()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setSaving(false)
    }
  }

  async function testPrinter() {
    setTesting(true)
    try {
      const result = await window.api.printer.test(form, i18n.language)
      toast[result.success ? 'success' : 'error'](result.success
        ? t('settings.testOk')
        : t('settings.testFail', { error: result.failureReason || t('common.error') }))
    } catch (error) {
      toast.error(t('settings.testFail', { error: error.message }))
    } finally {
      setTesting(false)
    }
  }

  async function doBackup(exportMode = false) {
    try {
      const result = exportMode ? await window.api.backup.export() : await window.api.backup.create()
      if (result) {
        toast.success(t('settings.backupDone'))
        loadExtras()
      }
    } catch (error) {
      toast.error(error.message)
    }
  }

  async function doRestore(folder) {
    try {
      const ok = await window.api.backup.restore(folder)
      if (ok) await window.api.app.relaunch()
    } catch (error) {
      toast.error(error.message)
    }
  }

  async function pickAndRestore() {
    try {
      const folder = await window.api.backup.pickFolder()
      if (folder) await doRestore(folder)
    } catch (error) {
      toast.error(error.message)
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{t('settings.title')}</h1>
          <p>{t('settings.subtitle')}</p>
        </div>
        <button type="button" className="btn btn-primary" disabled={saving} onClick={save}>
          <Save size={17} /> {t('settings.save')}
        </button>
      </div>

      <div className="settings-grid">
        <section className="panel">
          <div className="panel-title"><Database size={18} /> {t('settings.shopSection')}</div>
          <div className="form-grid two">
            <div className="field">
              <label>{t('settings.shopName')}</label>
              <input value={form.shop_name || ''} onChange={(e) => setField('shop_name', e.target.value)} />
            </div>
            <div className="field">
              <label>{t('settings.phone')}</label>
              <input value={form.shop_phone || ''} onChange={(e) => setField('shop_phone', e.target.value)} />
            </div>
            <div className="field span-two">
              <label>{t('settings.address')}</label>
              <input value={form.shop_address || ''} onChange={(e) => setField('shop_address', e.target.value)} />
            </div>
            <div className="field span-two">
              <label>{t('settings.footer')}</label>
              <input value={form.shop_footer || ''} onChange={(e) => setField('shop_footer', e.target.value)} />
            </div>
          </div>
          <ImagePicker value={form.logo || ''} onChange={(v) => setField('logo', v)} label={t('settings.logo')} />

          <div className="separator" />
          <div className="field">
            <label>{t('settings.defaultLanguage')}</label>
            <select value={form.language || 'fr'} onChange={(e) => { setField('language', e.target.value); changeLanguage(e.target.value) }}>
              <option value="fr">Français</option>
              <option value="ar">العربية</option>
            </select>
          </div>
        </section>

        <section className="panel">
          <div className="panel-title"><Printer size={18} /> {t('settings.printerSection')}</div>
          <div className="field">
            <label>{t('settings.printerMode')}</label>
            <select value={form.printer_mode || 'windows'} onChange={(e) => setField('printer_mode', e.target.value)}>
              <option value="windows">{t('settings.windowsMode')}</option>
              <option value="escpos">{t('settings.escposMode')}</option>
            </select>
          </div>
          {form.printer_mode === 'escpos' && <p className="hint"><Info size={15} /> {t('settings.escposNote')}</p>}
          <div className="field">
            <label>{t('settings.printerDevice')}</label>
            <div className="inline-row">
              <select value={form.printer_name || ''} onChange={(e) => setField('printer_name', e.target.value)} disabled={form.printer_mode !== 'windows'}>
                <option value="">{t('common.none')}</option>
                {printers.map((p) => <option key={p.name} value={p.name}>{p.displayName}{p.isDefault ? ' •' : ''}</option>)}
              </select>
              <button type="button" className="icon-btn" onClick={loadExtras} title={t('settings.refreshPrinters')}><RefreshCw size={16} /></button>
            </div>
            {!printers.length && <small className="hint-text">{t('settings.noPrinters')}</small>}
          </div>
          <div className="field">
            <label>Taille du papier</label>
            <select value={form.receipt_width || '80'} onChange={(e) => setField('receipt_width', e.target.value)}>
              <option value="80">80 mm</option>
              <option value="58">58 mm</option>
            </select>
          </div>
          <button type="button" className="btn btn-soft" disabled={testing} onClick={testPrinter}>
            <Printer size={16} /> {t('settings.testPrint')}
          </button>
        </section>

        <section className="panel span-two">
          <div className="panel-title"><Database size={18} /> {t('settings.backupSection')}</div>
          <p className="hint"><CheckCircle2 size={15} /> {t('settings.backupAuto')}</p>
          <div className="button-row">
            <button type="button" className="btn btn-soft" onClick={() => doBackup(false)}><Database size={16} /> {t('settings.backupNow')}</button>
            <button type="button" className="btn btn-soft" onClick={() => doBackup(true)}><Download size={16} /> {t('settings.backupExport')}</button>
            <button type="button" className="btn btn-danger-outline" onClick={pickAndRestore}><RotateCcw size={16} /> {t('settings.restore')}</button>
          </div>
          <p className="hint-text">{t('settings.restoreNote')}</p>
          {backups.length > 0 && (
            <div className="backup-list">
              <strong>{t('settings.backupList')}</strong>
              {backups.slice(0, 7).map((b) => (
                <div key={b.path} className="backup-row">
                  <span>{b.name}</span>
                  <small>{displayDate(b.date, i18n.language)}</small>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => doRestore(b.path)}>{t('settings.restore')}</button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel span-two">
          <div className="panel-title"><Info size={18} /> {t('settings.dataSection')}</div>
          <div className="info-row"><span>{t('settings.dataPath')}</span><code>{paths.baseDir || '…'}</code></div>
          <div className="info-row"><span>{t('settings.version')}</span><code>{version || '…'}</code></div>
          {paths.baseDir && (
            <button type="button" className="btn btn-soft btn-sm" onClick={() => window.api.app.openFolder(paths.baseDir)}>
              <FolderOpen size={15} /> {t('settings.openFolder')}
            </button>
          )}
        </section>
      </div>
    </div>
  )
}

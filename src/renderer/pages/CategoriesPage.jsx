import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pencil, Trash2, Plus, LayoutGrid } from 'lucide-react'
import Modal from '../components/Modal.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import ImagePicker from '../components/ImagePicker.jsx'
import { useToast } from '../components/Toast.jsx'
import { useImage } from '../hooks.js'

const emptyDraft = { nameFr: '', nameAr: '', image: '', sortOrder: 0, active: true }

function CatThumb({ rel }) {
  const src = useImage(rel)
  return <div className="table-thumb">{src ? <img src={src} alt="" /> : <LayoutGrid size={18} />}</div>
}

export default function CategoriesPage({ categories, reload }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const lang = i18n.language
  const [draft, setDraft] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [targetId, setTargetId] = useState('')
  const [saving, setSaving] = useState(false)

  function setName(field, value) { setDraft((d) => ({ ...d, [field]: value })) }

  async function save() {
    if (!draft.nameFr.trim()) return toast.error(t('categories.nameFr'))
    setSaving(true)
    try {
      let image = draft.image
      if (image && String(image).startsWith('data:')) {
        const old = draft.originalImage
        image = await window.api.image.save(image, 'categories')
        if (old && old !== image) await window.api.image.remove(old)
      }
      await window.api.categories.save({
        ...draft,
        id: draft.id || undefined,
        image,
        sortOrder: Number(draft.sortOrder) || 0
      })
      toast.success(draft.id ? t('common.updated') : t('common.created'))
      setDraft(null)
      reload()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setSaving(false)
    }
  }

  async function remove(mode) {
    try {
      if (mode === 'move' && !targetId) return toast.error(t('categories.chooseTarget'))
      await window.api.categories.remove(confirm.id, { mode, targetId: targetId ? Number(targetId) : null })
      toast.success(mode === 'move' ? t('categories.deleted') : t('categories.deactivated'))
      if (confirm.image) await window.api.image.remove(confirm.image)
      setConfirm(null)
      setTargetId('')
      reload()
    } catch (error) {
      toast.error(error.message)
    }
  }

  const others = categories.filter((c) => confirm && c.id !== confirm.id)

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{t('categories.title')}</h1>
          <p>{t('categories.subtitle')}</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setDraft({ ...emptyDraft })}>
          <Plus size={17} /> {t('categories.new')}
        </button>
      </div>

      <div className="panel">
        {categories.length === 0 ? (
          <div className="empty-state"><LayoutGrid size={36} /><p>{t('categories.empty')}</p></div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th></th>
                  <th>{t('common.name')}</th>
                  <th>{t('common.status')}</th>
                  <th>{t('categories.sort')}</th>
                  <th className="align-end">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.id} className={!c.active ? 'row-inactive' : ''}>
                    <td><CatThumb rel={c.image} /></td>
                    <td>
                      <strong>{c.nameFr}</strong>
                      {c.nameAr && <small className="sub" dir="rtl">{c.nameAr}</small>}
                    </td>
                    <td>
                      <span className={`pill ${c.active ? 'ok' : 'off'}`}>{c.active ? t('common.active') : t('common.inactive')}</span>
                      <small className="sub">{t('categories.productsCount', { count: c.productCount })}</small>
                    </td>
                    <td>{c.sortOrder}</td>
                    <td className="align-end">
                      <button type="button" className="icon-btn" onClick={() => setDraft({ ...c, originalImage: c.image })}><Pencil size={16} /></button>
                      <button type="button" className="icon-btn danger-text" onClick={() => { setConfirm(c); setTargetId('') }}><Trash2 size={16} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {draft && (
        <Modal
          title={draft.id ? t('categories.edit') : t('categories.new')}
          onClose={() => setDraft(null)}
          wide
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setDraft(null)}>{t('common.cancel')}</button>
              <button type="button" className="btn btn-primary" disabled={saving} onClick={save}>{t('common.save')}</button>
            </>
          }
        >
          <div className="form-grid two">
            <div className="field">
              <label>{t('categories.nameFr')} *</label>
              <input value={draft.nameFr} onChange={(e) => setName('nameFr', e.target.value)} />
            </div>
            <div className="field">
              <label>{t('categories.nameAr')}</label>
              <input dir="rtl" value={draft.nameAr} onChange={(e) => setName('nameAr', e.target.value)} />
            </div>
            <div className="field">
              <label>{t('categories.sort')}</label>
              <input type="number" value={draft.sortOrder} onChange={(e) => setName('sortOrder', e.target.value)} />
            </div>
          </div>
          <ImagePicker value={draft.image} onChange={(v) => setName('image', v)} label={t('categories.image')} />
          <label className="check-line">
            <input type="checkbox" checked={draft.active} onChange={(e) => setName('active', e.target.checked)} />
            {t('categories.active')}
          </label>
        </Modal>
      )}

      {confirm && (
        <ConfirmDialog
          title={t('categories.deleteTitle')}
          message={confirm.productCount > 0
            ? t('categories.deleteMsgDeactivate', { name: confirm.nameFr, count: confirm.productCount })
            : t('categories.deleteMsgSimple', { name: confirm.nameFr })}
          onClose={() => setConfirm(null)}
          onConfirm={confirm.productCount > 0 ? null : () => remove('deactivate')}
          confirmLabel={t('common.delete')}
          extra={confirm.productCount > 0 ? (
            <>
              <button type="button" className="btn btn-ghost" onClick={() => remove('deactivate')}>{t('categories.deactivate')}</button>
              <select value={targetId} onChange={(e) => setTargetId(e.target.value)} className="inline-select">
                <option value="">{t('categories.chooseTarget')}</option>
                {others.map((c) => <option key={c.id} value={c.id}>{lang === 'ar' && c.nameAr ? c.nameAr : c.nameFr}</option>)}
              </select>
              <button type="button" className="btn btn-danger" onClick={() => remove('move')}>{t('categories.moveAndDelete')}</button>
            </>
          ) : null}
        />
      )}
    </div>
  )
}

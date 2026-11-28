import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pencil, Trash2, Plus, Search, Package } from 'lucide-react'
import Modal from '../components/Modal.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import ImagePicker from '../components/ImagePicker.jsx'
import { useToast } from '../components/Toast.jsx'
import { useImage } from '../hooks.js'
import { money } from '../utils.js'

const emptyDraft = {
  nameFr: '', nameAr: '', descriptionFr: '', descriptionAr: '', price: '',
  categoryId: '', image: '', active: true, sortOrder: 0
}

function Thumb({ rel }) {
  const src = useImage(rel)
  return <div className="table-thumb">{src ? <img src={src} alt="" /> : <Package size={18} />}</div>
}

export default function ProductsPage({ products, categories, reload }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const lang = i18n.language
  const [search, setSearch] = useState('')
  const [draft, setDraft] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [saving, setSaving] = useState(false)

  const list = useMemo(() => products.filter((p) => {
    if (!search) return true
    const q = search.toLowerCase()
    return p.nameFr.toLowerCase().includes(q) || (p.nameAr || '').includes(q)
  }), [products, search])

  function setName(field, value) { setDraft((d) => ({ ...d, [field]: value })) }

  async function save() {
    if (!draft.nameFr.trim()) return toast.error(t('products.nameFr'))
    if (!(Number(draft.price) >= 0)) return toast.error(t('products.price'))
    setSaving(true)
    try {
      let image = draft.image
      if (image && String(image).startsWith('data:')) {
        const old = draft.originalImage
        image = await window.api.image.save(image, 'products')
        if (old && old !== image) await window.api.image.remove(old)
      }
      await window.api.products.save({
        ...draft,
        id: draft.id || undefined,
        image,
        price: Number(draft.price),
        categoryId: draft.categoryId ? Number(draft.categoryId) : null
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

  async function remove() {
    try {
      const result = await window.api.products.remove(confirm.id, 'hard')
      toast.success(result.deleted ? t('products.hardDeleteDone') : t('products.deleteDone'))
      if (!result.deleted && result.usedHistory) {
        // promoted to active=false but image kept for history safety
      } else if (confirm.image) {
        await window.api.image.remove(confirm.image)
      }
      setConfirm(null)
      reload()
    } catch (error) {
      toast.error(error.message)
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{t('products.title')}</h1>
          <p>{t('products.subtitle')}</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setDraft({ ...emptyDraft })}>
          <Plus size={17} /> {t('products.new')}
        </button>
      </div>

      <div className="panel">
        <div className="panel-toolbar">
          <div className="search-box">
            <Search size={17} />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('products.search')} />
          </div>
          <span className="muted">{list.length} {t('products.title').toLowerCase()}</span>
        </div>

        {list.length === 0 ? (
          <div className="empty-state"><Package size={36} /><p>{t('products.empty')}</p></div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th></th>
                  <th>{t('common.name')}</th>
                  <th>{t('common.category')}</th>
                  <th>{t('common.price')}</th>
                  <th>{t('common.status')}</th>
                  <th className="align-end">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {list.map((p) => (
                  <tr key={p.id} className={!p.active ? 'row-inactive' : ''}>
                    <td><Thumb rel={p.image} /></td>
                    <td>
                      <strong>{p.nameFr}</strong>
                      {p.nameAr && <small className="sub">{p.nameAr}</small>}
                    </td>
                    <td>{lang === 'ar' && p.categoryNameAr ? p.categoryNameAr : (p.categoryNameFr || t('products.unassigned'))}</td>
                    <td className="strong">{money(p.price)}</td>
                    <td><span className={`pill ${p.active ? 'ok' : 'off'}`}>{p.active ? t('common.active') : t('common.inactive')}</span></td>
                    <td className="align-end">
                      <button type="button" className="icon-btn" onClick={() => setDraft({ ...p, originalImage: p.image, price: String(p.price) })}>
                        <Pencil size={16} />
                      </button>
                      <button type="button" className="icon-btn danger-text" onClick={() => setConfirm(p)}>
                        <Trash2 size={16} />
                      </button>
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
          title={draft.id ? t('products.edit') : t('products.new')}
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
              <label>{t('products.nameFr')} *</label>
              <input value={draft.nameFr} onChange={(e) => setName('nameFr', e.target.value)} />
            </div>
            <div className="field">
              <label>{t('products.nameAr')}</label>
              <input dir="rtl" value={draft.nameAr} onChange={(e) => setName('nameAr', e.target.value)} />
            </div>
            <div className="field">
              <label>{t('products.price')} *</label>
              <input type="number" min="0" step="0.01" value={draft.price} onChange={(e) => setName('price', e.target.value)} />
            </div>
            <div className="field">
              <label>{t('common.category')}</label>
              <select value={draft.categoryId || ''} onChange={(e) => setName('categoryId', e.target.value)}>
                <option value="">{t('products.noCategory')}</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{lang === 'ar' && c.nameAr ? c.nameAr : c.nameFr}</option>)}
              </select>
            </div>
            <div className="field">
              <label>{t('products.descFr')}</label>
              <input value={draft.descriptionFr} onChange={(e) => setName('descriptionFr', e.target.value)} />
            </div>
            <div className="field">
              <label>{t('products.descAr')}</label>
              <input dir="rtl" value={draft.descriptionAr} onChange={(e) => setName('descriptionAr', e.target.value)} />
            </div>
          </div>
          <ImagePicker value={draft.image} onChange={(v) => setName('image', v)} label={t('products.image')} />
          <label className="check-line">
            <input type="checkbox" checked={draft.active} onChange={(e) => setName('active', e.target.checked)} />
            {t('products.active')}
          </label>
        </Modal>
      )}

      {confirm && (
        <ConfirmDialog
          title={t('products.deleteTitle')}
          message={t('products.deleteMsg', { name: confirm.nameFr })}
          onClose={() => setConfirm(null)}
          onConfirm={remove}
        />
      )}
    </div>
  )
}

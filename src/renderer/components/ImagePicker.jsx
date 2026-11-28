import { ImagePlus, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useImage } from '../hooks.js'
import { resizeImage } from '../utils.js'
import { useToast } from './Toast.jsx'

export default function ImagePicker({ value, onChange, label }) {
  const { t } = useTranslation()
  const toast = useToast()
  const stored = useImage(value && !String(value).startsWith('data:') ? value : '')
  const src = value && String(value).startsWith('data:') ? value : stored

  async function handleFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      onChange(await resizeImage(file))
    } catch (error) {
      toast.error(error.message)
    }
  }

  return (
    <div className="field">
      <label>{label || t('common.image')}</label>
      <div className="image-picker">
        <div className="image-preview">
          {src ? <img src={src} alt="preview" /> : <ImagePlus size={30} />}
        </div>
        <div className="image-actions">
          <label className="btn btn-soft btn-sm">
            {t('common.image')}
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleFile} hidden />
          </label>
          {value && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange('')}>
              <X size={14} /> {t('common.delete')}
            </button>
          )}
          <small>{t('products.imageHint')}</small>
        </div>
      </div>
    </div>
  )
}

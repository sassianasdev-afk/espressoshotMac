import { useTranslation } from 'react-i18next'
import { Printer, Trash2 } from 'lucide-react'
import Modal from './Modal.jsx'

export default function ReceiptPreviewModal({ html, number, onClose, onPrint, onDelete, printing }) {
  const { t } = useTranslation()
  return (
    <Modal
      title={`${t('pos.previewTitle')} — ${number}`}
      onClose={onClose}
      wide
      footer={
        <>
          {onDelete && (
            <button type="button" className="btn btn-danger-outline" disabled={printing} onClick={onDelete}>
              <Trash2 size={15} /> {t('pos.previewDelete')}
            </button>
          )}
          <button type="button" className="btn btn-ghost" disabled={printing} onClick={onClose}>
            {t('pos.previewClose')}
          </button>
          <button type="button" className="btn btn-primary" disabled={printing} onClick={onPrint}>
            <Printer size={16} /> {printing ? t('pos.processing') : t('pos.previewPrint')}
          </button>
        </>
      }
    >
      <div className="receipt-preview">
        <iframe title="ticket-preview" srcDoc={html} sandbox="allow-same-origin" />
      </div>
    </Modal>
  )
}

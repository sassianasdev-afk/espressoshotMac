import Modal from './Modal.jsx'
import { useTranslation } from 'react-i18next'

export default function ConfirmDialog({ title, message, onClose, onConfirm, confirmLabel, extra }) {
  const { t } = useTranslation()
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
          {extra}
          {onConfirm && <button type="button" className="btn btn-danger" onClick={onConfirm}>
            {confirmLabel || t('common.delete')}
          </button>}
        </>
      }
    >
      <p className="confirm-message">{message}</p>
    </Modal>
  )
}

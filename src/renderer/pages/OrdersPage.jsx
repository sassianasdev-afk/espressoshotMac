import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Search, Receipt, Printer, CalendarDays, Ban, Undo2, Trash2, Eye } from 'lucide-react'
import Modal from '../components/Modal.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import ReceiptPreviewModal from '../components/ReceiptPreviewModal.jsx'
import { useToast } from '../components/Toast.jsx'
import { money, localDate, displayDate } from '../utils.js'

export default function OrdersPage({ settings }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const lang = i18n.language
  const today = localDate()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [search, setSearch] = useState('')
  const [orders, setOrders] = useState([])
  const [detail, setDetail] = useState(null)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(null)
  const [preview, setPreview] = useState(null)
  const [hideCancelled, setHideCancelled] = useState(false)

  const load = useCallback(async () => {
    try {
      const data = await window.api.orders.list({ from, to, search })
      setOrders(hideCancelled ? data.filter((o) => !o.cancelledAt) : data)
    } catch (error) {
      toast.error(error.message)
    }
  }, [from, to, search, hideCancelled, toast])

  useEffect(() => { load() }, [load])

  async function openDetail(id) {
    try {
      setDetail(await window.api.orders.get(id))
    } catch (error) {
      toast.error(error.message)
    }
  }

  async function reprint(id) {
    setBusy(true)
    try {
      const result = await window.api.printer.printOrder(id, settings, lang)
      if (result.success) {
        await window.api.orders.markPrinted(id)
        toast.success(t('orders.reprintOk'))
        setDetail((d) => d ? { ...d, printedAt: new Date().toISOString() } : d)
      } else {
        toast.error(`${t('orders.reprintFail')}${result.failureReason ? ` — ${result.failureReason}` : ''}`)
      }
    } catch (error) {
      toast.error(error.message)
    } finally {
      setBusy(false)
    }
  }

  async function openPreview(id) {
    try {
      const [order, html] = await Promise.all([
        window.api.orders.get(id),
        window.api.receipt.html(id, settings, lang)
      ])
      setPreview({ order, html })
    } catch (error) {
      toast.error(error.message)
    }
  }

  async function applyConfirm() {
    if (!confirm) return
    setBusy(true)
    try {
      if (confirm.type === 'cancel') {
        await window.api.orders.cancel(confirm.order.id)
        toast.success(t('orders.cancelDone'))
      } else if (confirm.type === 'restore') {
        await window.api.orders.restore(confirm.order.id)
        toast.success(t('orders.restoreDone'))
      } else {
        await window.api.orders.remove(confirm.order.id)
        toast.success(t('orders.deleteDone'))
        setDetail(null)
      }
      setConfirm(null)
      if (detail) setDetail(await window.api.orders.get(detail.id))
      await load()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setBusy(false)
    }
  }

  function confirmContent() {
    if (!confirm) return null
    if (confirm.type === 'cancel') return t('orders.cancelConfirm', { number: confirm.order.number })
    if (confirm.type === 'restore') return `${t('orders.restore')} ${confirm.order.number} ?`
    return t('orders.deleteConfirm', { number: confirm.order.number })
  }

  const periodTotal = orders.filter((o) => !o.cancelledAt).reduce((sum, o) => sum + o.total, 0)

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{t('orders.title')}</h1>
          <p>{t('orders.subtitle')}</p>
        </div>
      </div>

      <div className="panel">
        <div className="panel-toolbar wrap">
          <div className="filter-group">
            <CalendarDays size={16} />
            <input type="date" value={from} max={today} onChange={(e) => setFrom(e.target.value)} aria-label={t('orders.from')} />
            <span>—</span>
            <input type="date" value={to} max={today} onChange={(e) => setTo(e.target.value)} aria-label={t('orders.to')} />
            {(from || to) && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setFrom(''); setTo('') }}>{t('common.all')}</button>}
          </div>
          <div className="search-box">
            <Search size={17} />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('orders.search')} />
          </div>
          <label className="check-line compact-check">
            <input type="checkbox" checked={hideCancelled} onChange={(e) => setHideCancelled(e.target.checked)} />
            {t('orders.hideCancelled')}
          </label>
          <div className="toolbar-stats">
            <span>{t('orders.count', { count: orders.length })}</span>
            <strong>{money(periodTotal)}</strong>
          </div>
        </div>

        {orders.length === 0 ? (
          <div className="empty-state"><Receipt size={36} /><p>{t('orders.empty')}</p></div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t('common.number')}</th>
                  <th>{t('common.date')}</th>
                  <th>{t('orders.items')}</th>
                  <th>{t('orders.payment')}</th>
                  <th>{t('common.status')}</th>
                  <th>{t('common.total')}</th>
                  <th className="align-end">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="strong">{o.number}</td>
                    <td>{displayDate(o.createdAt, lang)}</td>
                    <td>{o.itemCount}</td>
                    <td>{t('orders.cash')}</td>
                    <td>
                      <span className={`pill ${o.cancelledAt ? 'cancelled' : o.printedAt ? 'ok' : 'off'}`}>
                        {o.cancelledAt ? t('orders.cancelled') : o.printedAt ? t('orders.printed') : t('orders.notPrinted')}
                      </span>
                    </td>
                    <td className="strong">{money(o.total)}</td>
                    <td className="align-end">
                      <button type="button" className="btn btn-soft btn-sm" onClick={() => openDetail(o.id)}>{t('common.view')}</button>
                      <button type="button" className="icon-btn" disabled={busy} onClick={() => openPreview(o.id)} title={t('orders.preview')}>
                        <Eye size={16} />
                      </button>
                      <button type="button" className="icon-btn" disabled={busy || !!o.cancelledAt} onClick={() => reprint(o.id)} title={t('common.reprint')}>
                        <Printer size={16} />
                      </button>
                      {o.cancelledAt ? (
                        <button type="button" className="icon-btn" disabled={busy} onClick={() => setConfirm({ type: 'restore', order: o })} title={t('orders.restore')}>
                          <Undo2 size={16} />
                        </button>
                      ) : (
                        <button type="button" className="icon-btn" disabled={busy} onClick={() => setConfirm({ type: 'cancel', order: o })} title={t('orders.cancel')}>
                          <Ban size={16} />
                        </button>
                      )}
                      <button type="button" className="icon-btn danger-text" disabled={busy} onClick={() => setConfirm({ type: 'delete', order: o })} title={t('orders.delete')}>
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

      {detail && (
        <Modal
          title={`${t('orders.detail')} — ${detail.number}`}
          onClose={() => setDetail(null)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)}>{t('common.close')}</button>
              <button type="button" className="btn btn-soft" disabled={busy} onClick={() => openPreview(detail.id)}>
                <Eye size={15} /> {t('orders.preview')}
              </button>
              {detail.cancelledAt ? (
                <button type="button" className="btn btn-soft" disabled={busy} onClick={() => setConfirm({ type: 'restore', order: detail })}>
                  <Undo2 size={15} /> {t('orders.restore')}
                </button>
              ) : (
                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => reprint(detail.id)}>
                  <Printer size={16} /> {t('common.reprint')}
                </button>
              )}
              <button type="button" className="btn btn-danger-outline" disabled={busy} onClick={() => setConfirm({ type: 'delete', order: detail })}>
                <Trash2 size={15} /> {t('orders.delete')}
              </button>
            </>
          }
        >
          <div className="detail-meta">
            <span>{displayDate(detail.createdAt, lang)}</span>
            <span className={`pill ${detail.cancelledAt ? 'cancelled' : 'ok'}`}>
              {detail.cancelledAt ? t('orders.cancelled') : t('orders.cash')}
            </span>
          </div>
          <table className="data-table detail-table">
            <thead><tr><th>{t('orders.items')}</th><th>{t('common.quantity')}</th><th>{t('common.total')}</th></tr></thead>
            <tbody>
              {detail.items.map((i) => (
                <tr key={i.id}>
                  <td>{lang === 'ar' && i.nameAr ? i.nameAr : i.nameFr}</td>
                  <td>{i.qty}</td>
                  <td>{money(i.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {detail.note && <p className="detail-note"><strong>{t('orders.note')} :</strong> {detail.note}</p>}
          <div className="detail-total"><span>{t('common.total')}</span><strong>{money(detail.total)}</strong></div>
        </Modal>
      )}

      {confirm && (
        <ConfirmDialog
          title={confirm.type === 'delete' ? t('orders.delete') : t(confirm.type === 'cancel' ? 'orders.cancel' : 'orders.restore')}
          message={confirmContent()}
          onClose={() => setConfirm(null)}
          onConfirm={applyConfirm}
          confirmLabel={t(confirm.type === 'restore' ? 'orders.restore' : confirm.type === 'delete' ? 'orders.delete' : 'orders.cancel')}
        />
      )}

      {preview && (
        <ReceiptPreviewModal
          html={preview.html}
          number={preview.order.number}
          printing={busy}
          onPrint={async () => {
            setBusy(true)
            try {
              const result = await window.api.printer.printOrder(preview.order.id, settings, lang)
              if (result.success) {
                await window.api.orders.markPrinted(preview.order.id)
                toast.success(t('orders.reprintOk'))
                setPreview(null)
                await load()
              } else {
                toast.error(`${t('orders.reprintFail')}${result.failureReason ? ` — ${result.failureReason}` : ''}`)
              }
            } catch (error) {
              toast.error(error.message)
            } finally {
              setBusy(false)
            }
          }}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  )
}

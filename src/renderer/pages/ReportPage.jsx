import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Printer, TrendingUp, Receipt, Coins, Wallet, BarChart3 } from 'lucide-react'
import { useToast } from '../components/Toast.jsx'
import { money, localDate } from '../utils.js'

export default function ReportPage({ settings }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const lang = i18n.language
  const [date, setDate] = useState(localDate())
  const [report, setReport] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setReport(await window.api.report.daily(date))
    } catch (error) {
      toast.error(error.message)
    }
  }, [date, toast])

  useEffect(() => { load() }, [load])

  async function printReport() {
    if (!report) return
    setBusy(true)
    try {
      const result = await window.api.printer.printReport(report, settings, lang)
      toast[result.success ? 'success' : 'error'](result.success ? t('report.printOk') : t('report.printFail'))
    } catch (error) {
      toast.error(error.message)
    } finally {
      setBusy(false)
    }
  }

  const maxHour = Math.max(1, ...(report?.hourly || []).map((h) => h.total))

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{t('report.title')}</h1>
          <p>{t('report.subtitle')}</p>
        </div>
        <div className="head-actions">
          <input type="date" value={date} max={localDate()} onChange={(e) => setDate(e.target.value)} aria-label={t('common.date')} />
          <button type="button" className="btn btn-primary" disabled={busy || !report?.count} onClick={printReport}>
            <Printer size={17} /> {t('report.print')}
          </button>
        </div>
      </div>

      {report && (
        <>
          <p className="today-label">
            {date === localDate() ? `${t('report.today')} · ` : ''}{report.date}
            {report.cancelled > 0 && <span className="cancelled-note"> · {t('report.cancelled', { count: report.cancelled })}</span>}
          </p>
          <div className="stat-grid">
            <div className="stat-card accent">
              <div className="stat-icon"><TrendingUp size={21} /></div>
              <span>{t('report.sales')}</span>
              <strong>{money(report.total)}</strong>
            </div>
            <div className="stat-card">
              <div className="stat-icon"><Receipt size={21} /></div>
              <span>{t('report.orders')}</span>
              <strong>{report.count}</strong>
            </div>
            <div className="stat-card">
              <div className="stat-icon"><Coins size={21} /></div>
              <span>{t('report.average')}</span>
              <strong>{money(report.average)}</strong>
            </div>
            <div className="stat-card">
              <div className="stat-icon"><Wallet size={21} /></div>
              <span>{t('report.cash')}</span>
              <strong>{money(report.payments.find((p) => p.method === 'cash')?.total || 0)}</strong>
            </div>
          </div>

          <div className="report-grid">
            <div className="panel">
              <div className="panel-title"><BarChart3 size={18} /> {t('report.top')}</div>
              {report.top.length ? (
                <div className="rank-list">
                  {report.top.map((item, index) => (
                    <div key={`${item.nameFr}-${index}`} className="rank-row">
                      <span className="rank-index">{index + 1}</span>
                      <div className="rank-info">
                        <strong>{lang === 'ar' && item.nameAr ? item.nameAr : item.nameFr}</strong>
                        <small>{t('report.qty')} : {item.qty}</small>
                      </div>
                      <strong>{money(item.total)}</strong>
                    </div>
                  ))}
                </div>
              ) : <div className="empty-state small-empty"><p>{t('report.noData')}</p></div>}
            </div>

            <div className="panel">
              <div className="panel-title"><BarChart3 size={18} /> {t('report.hourly')}</div>
              {report.hourly.length ? (
                <div className="hour-chart">
                  {report.hourly.map((h) => (
                    <div key={h.hour} className="hour-row">
                      <span>{h.hour}</span>
                      <div className="hour-bar-track">
                        <div className="hour-bar" style={{ width: `${Math.max(3, (h.total / maxHour) * 100)}%` }} />
                      </div>
                      <strong>{money(h.total)}</strong>
                    </div>
                  ))}
                </div>
              ) : <div className="empty-state small-empty"><p>{t('report.noData')}</p></div>}
            </div>
          </div>

          <div className="panel">
            <div className="panel-title"><Receipt size={18} /> {t('report.ordersList')}</div>
            {report.orders.length ? (
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>{t('common.number')}</th><th>{t('common.date')}</th><th>{t('common.total')}</th></tr></thead>
                  <tbody>
                    {report.orders.slice(0, 20).map((o) => (
                      <tr key={o.id}>
                        <td className="strong">{o.number}</td>
                        <td>{o.createdAt.slice(11, 16)}</td>
                        <td>{money(o.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <div className="empty-state small-empty"><p>{t('report.noData')}</p></div>}
          </div>
        </>
      )}
    </div>
  )
}

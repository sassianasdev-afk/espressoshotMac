import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Minus, Plus, Trash2, Search, ShoppingBag, Printer } from 'lucide-react'
import { useImage } from '../hooks.js'
import { money } from '../utils.js'
import { useToast } from '../components/Toast.jsx'
import ReceiptPreviewModal from '../components/ReceiptPreviewModal.jsx'

function ProductTile({ product, lang, onAdd }) {
  const src = useImage(product.image)
  const name = lang === 'ar' && product.nameAr ? product.nameAr : product.nameFr
  return (
    <button type="button" className="product-tile" onClick={() => onAdd(product)}>
      <div className="tile-image">
        {src ? <img src={src} alt="" /> : <span className="tile-emoji">☕</span>}
      </div>
      <span className="tile-name" title={name}>{name}</span>
      <span className="tile-price">{money(product.price)}</span>
      <span className="tile-add"><Plus size={16} /></span>
    </button>
  )
}

export default function PosPage({ products, categories, settings, reload }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const [categoryId, setCategoryId] = useState(null)
  const [search, setSearch] = useState('')
  const [cart, setCart] = useState({})
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState(null)
  const [printing, setPrinting] = useState(false)

  const lang = i18n.language
  const visibleProducts = useMemo(() => products.filter((p) => {
    if (!p.active) return false
    if (categoryId && p.categoryId !== categoryId) return false
    if (search) {
      const q = search.toLowerCase()
      return p.nameFr.toLowerCase().includes(q) || (p.nameAr || '').includes(q)
    }
    return true
  }), [products, categoryId, search])

  const lines = useMemo(() => Object.values(cart).map((line) => ({
    productId: line.product.id,
    nameFr: line.product.nameFr,
    nameAr: line.product.nameAr,
    unitPrice: line.product.price,
    qty: line.qty
  })), [cart])
  const total = lines.reduce((sum, l) => sum + l.unitPrice * l.qty, 0)
  const count = lines.reduce((sum, l) => sum + l.qty, 0)

  function add(product) {
    setCart((prev) => ({
      ...prev,
      [product.id]: { product, qty: (prev[product.id]?.qty || 0) + 1 }
    }))
  }

  function changeQty(id, delta) {
    setCart((prev) => {
      const current = prev[id]
      if (!current) return prev
      const qty = current.qty + delta
      if (qty <= 0) {
        const next = { ...prev }
        delete next[id]
        return next
      }
      return { ...prev, [id]: { ...current, qty } }
    })
  }

  async function checkout() {
    if (!lines.length || busy) return
    setBusy(true)
    try {
      const order = await window.api.orders.create({ items: lines, note, paymentMethod: 'cash' })
      const html = await window.api.receipt.html(order.id, settings, lang)
      setCart({})
      setNote('')
      setPreview({ order, html })
      reload()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setBusy(false)
    }
  }

  async function printPreview() {
    if (!preview || printing) return
    setPrinting(true)
    try {
      const result = await window.api.printer.printOrder(preview.order.id, settings, lang)
      if (result.success) {
        await window.api.orders.markPrinted(preview.order.id)
        toast.success(t('pos.orderCreated', { number: preview.order.number }))
        setPreview(null)
        reload()
      } else {
        toast.error(t('pos.previewPrintFail', { error: result.failureReason || t('common.error') }))
      }
    } catch (error) {
      toast.error(t('pos.previewPrintFail', { error: error.message }))
    } finally {
      setPrinting(false)
    }
  }

  async function closePreview() {
    toast.info(t('pos.previewSaved', { number: preview.order.number }))
    setPreview(null)
    reload()
  }

  async function deletePreviewOrder() {
    try {
      await window.api.orders.remove(preview.order.id)
      toast.success(t('orders.deleteDone'))
      setPreview(null)
      reload()
    } catch (error) {
      toast.error(error.message)
    }
  }

  const cartName = (line) => (lang === 'ar' && line.nameAr ? line.nameAr : line.nameFr)

  return (
    <div className="page pos-page">
      <div className="page-head">
        <div>
          <h1>{t('pos.title')}</h1>
          <p>{t('pos.subtitle')}</p>
        </div>
      </div>

      <div className="pos-layout">
        <div className="pos-main">
          <div className="pos-toolbar">
            <div className="chips">
              <button type="button" className={`chip ${!categoryId ? 'active' : ''}`} onClick={() => setCategoryId(null)}>
                {t('pos.allCategories')}
              </button>
              {categories.filter((c) => c.active).map((c) => (
                <button key={c.id} type="button" className={`chip ${categoryId === c.id ? 'active' : ''}`} onClick={() => setCategoryId(c.id)}>
                  {lang === 'ar' && c.nameAr ? c.nameAr : c.nameFr}
                </button>
              ))}
            </div>
            <div className="search-box">
              <Search size={17} />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('pos.search')} />
            </div>
          </div>

          {visibleProducts.length ? (
            <div className="product-grid">
              {visibleProducts.map((product) => <ProductTile key={product.id} product={product} lang={lang} onAdd={add} />)}
            </div>
          ) : (
            <div className="empty-state">
              <ShoppingBag size={38} />
              <p>{t('pos.noProducts')}</p>
            </div>
          )}
        </div>

        <aside className="cart-panel">
          <div className="cart-head">
            <h2><ShoppingBag size={19} /> {t('pos.cart')}</h2>
            <span className="badge">{count}</span>
          </div>

          <div className="cart-lines">
            {lines.length === 0 && (
              <div className="cart-empty">
                <p>{t('pos.emptyCart')}</p>
                <small>{t('pos.emptyCartHint')}</small>
              </div>
            )}
            {lines.map((line) => (
              <div key={line.productId} className="cart-line">
                <div className="cart-line-info">
                  <strong>{cartName(line)}</strong>
                  <small>{money(line.unitPrice)}</small>
                </div>
                <div className="qty-control">
                  <button type="button" onClick={() => changeQty(line.productId, -1)}><Minus size={14} /></button>
                  <span>{line.qty}</span>
                  <button type="button" onClick={() => changeQty(line.productId, 1)}><Plus size={14} /></button>
                </div>
                <span className="line-total">{money(line.unitPrice * line.qty)}</span>
                <button type="button" className="icon-btn danger-text" onClick={() => changeQty(line.productId, -line.qty)} aria-label={t('pos.remove')}>
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>

          <div className="cart-foot">
            <div className="field compact">
              <label>{t('pos.note')}</label>
              <textarea rows="2" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('pos.notePlaceholder')} />
            </div>
            <div className="cart-total">
              <span>{t('common.total')}</span>
              <strong>{money(total)}</strong>
            </div>
            <button type="button" className="btn btn-primary btn-block btn-lg" disabled={!lines.length || busy} onClick={checkout}>
              {busy ? t('pos.processing') : <><Printer size={18} /> {t('pos.validate')}</>}
            </button>
            {lines.length > 0 && (
              <button type="button" className="btn btn-ghost btn-block btn-sm" onClick={() => setCart({})}>{t('pos.clear')}</button>
            )}
          </div>
        </aside>
      </div>

      {preview && (
        <ReceiptPreviewModal
          html={preview.html}
          number={preview.order.number}
          printing={printing}
          onPrint={printPreview}
          onClose={closePreview}
          onDelete={deletePreviewOrder}
        />
      )}
    </div>
  )
}

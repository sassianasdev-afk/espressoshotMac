import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ShoppingCart, Package, LayoutGrid, Receipt, BarChart3, Settings as SettingsIcon,
  Coffee, Minus, Languages, Clock3
} from 'lucide-react'
import { changeLanguage } from './i18n/index.js'
import { useToast } from './components/Toast.jsx'
import PosPage from './pages/PosPage.jsx'
import ProductsPage from './pages/ProductsPage.jsx'
import CategoriesPage from './pages/CategoriesPage.jsx'
import OrdersPage from './pages/OrdersPage.jsx'
import ReportPage from './pages/ReportPage.jsx'
import SettingsPage from './pages/SettingsPage.jsx'

const NAV = [
  { id: 'pos', icon: ShoppingCart, key: 'pos' },
  { id: 'products', icon: Package, key: 'products' },
  { id: 'categories', icon: LayoutGrid, key: 'categories' },
  { id: 'orders', icon: Receipt, key: 'orders' },
  { id: 'report', icon: BarChart3, key: 'report' },
  { id: 'settings', icon: SettingsIcon, key: 'settings' }
]

export default function App() {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const [page, setPage] = useState('pos')
  const [settings, setSettings] = useState({})
  const [categories, setCategories] = useState([])
  const [products, setProducts] = useState([])
  const [ready, setReady] = useState(false)
  const [clock, setClock] = useState(new Date())
  const languageInitialized = useRef(false)

  const reload = useCallback(async () => {
    try {
      const [s, c, p] = await Promise.all([
        window.api.settings.get(), window.api.categories.list(), window.api.products.list()
      ])
      setSettings(s)
      setCategories(c)
      setProducts(p)
      if (!languageInitialized.current) {
        languageInitialized.current = true
        if (s.language) changeLanguage(s.language)
      }
    } catch (error) {
      toast.error(error.message)
    }
  }, [toast])

  useEffect(() => { reload().finally(() => setReady(true)) }, [reload])
  useEffect(() => {
    const id = setInterval(() => setClock(new Date()), 30000)
    return () => clearInterval(id)
  }, [])

  if (!ready) {
    return <div className="loading-screen"><Coffee size={42} /><p>{t('common.loading')}</p></div>
  }

  const current = NAV.find((n) => n.id === page) || NAV[0]
  const pageProps = { settings, categories, products, reload, setPage }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon"><Coffee size={24} /></div>
          <div>
            <strong>{t('app.name')}</strong>
            <small>{t('app.subtitle')}</small>
          </div>
        </div>

        <nav>
          {NAV.map(({ id, icon: Icon, key }) => (
            <button
              key={id}
              type="button"
              className={`nav-item ${page === id ? 'active' : ''}`}
              onClick={() => setPage(id)}
            >
              <Icon size={19} />
              <span>{t(`nav.${key}`)}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className="lang-switch">
            <Languages size={16} />
            <button type="button" className={i18n.language === 'fr' ? 'active' : ''} onClick={() => changeLanguage('fr')}>FR</button>
            <button type="button" className={i18n.language === 'ar' ? 'active' : ''} onClick={() => changeLanguage('ar')}>عربي</button>
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-title">
            <current.icon size={18} />
            <span>{t(`nav.${current.key}`)}</span>
          </div>
          <div className="topbar-right">
            <span className="clock"><Clock3 size={15} /> {clock.toLocaleTimeString(i18n.language === 'ar' ? 'ar-MA' : 'fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
            <span className="topbar-shop">{settings.shop_name || t('app.name')}</span>
            <button type="button" className="icon-btn" onClick={() => window.api.app.minimize()} title="Minimiser"><Minus size={17} /></button>
          </div>
        </header>

        <main className="content">
          {page === 'pos' && <PosPage {...pageProps} />}
          {page === 'products' && <ProductsPage {...pageProps} />}
          {page === 'categories' && <CategoriesPage {...pageProps} />}
          {page === 'orders' && <OrdersPage {...pageProps} />}
          {page === 'report' && <ReportPage {...pageProps} />}
          {page === 'settings' && <SettingsPage {...pageProps} />}
        </main>
      </div>
    </div>
  )
}

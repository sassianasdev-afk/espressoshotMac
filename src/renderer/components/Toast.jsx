import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react'

const ToastContext = createContext(null)
export const useToast = () => useContext(ToastContext)

export function ToastProvider({ children }) {
  const [items, setItems] = useState([])

  const push = useCallback((type, message) => {
    const id = `${Date.now()}-${Math.random()}`
    setItems((prev) => [...prev, { id, type, message }])
    setTimeout(() => setItems((prev) => prev.filter((i) => i.id !== id)), 5000)
  }, [])

  const toast = useMemo(() => ({
    success: (message) => push('success', message),
    error: (message) => push('error', message),
    info: (message) => push('info', message)
  }), [push])

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="toast-stack">
        {items.map((item) => (
          <div key={item.id} className={`toast ${item.type}`}>
            {item.type === 'success' ? <CheckCircle2 size={18} /> : item.type === 'info' ? <Info size={18} /> : <AlertCircle size={18} />}
            <span>{item.message}</span>
            <button type="button" onClick={() => setItems((p) => p.filter((i) => i.id !== item.id))} aria-label="close">
              <X size={15} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

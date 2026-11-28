import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import fr from './fr.json'
import ar from './ar.json'

export function applyDirection(lang) {
  const dir = lang === 'ar' ? 'rtl' : 'ltr'
  document.documentElement.lang = lang
  document.documentElement.dir = dir
  document.body.dir = dir
}

export function changeLanguage(lang) {
  localStorage.setItem('espresso-lang', lang)
  applyDirection(lang)
  return i18n.changeLanguage(lang)
}

const initial = localStorage.getItem('espresso-lang') || 'fr'
applyDirection(initial)

i18n.use(initReactI18next).init({
  resources: { fr: { translation: fr }, ar: { translation: ar } },
  lng: initial,
  fallbackLng: 'fr',
  interpolation: { escapeValue: false }
})

export default i18n

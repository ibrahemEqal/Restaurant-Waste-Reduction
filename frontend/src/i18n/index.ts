import i18n from 'i18next'
import { initReactI18next, useTranslation } from 'react-i18next'
import ar from './ar.json'
import en from './en.json'

export type Lang = 'ar' | 'en'

const STORAGE_KEY = 'waste.lang'

function storedLang(): Lang {
  const value = localStorage.getItem(STORAGE_KEY)
  return value === 'en' ? 'en' : 'ar'
}

/** Sets <html lang/dir> so the whole page (and Tailwind's rtl: variants) follow the language. */
function applyDocumentLang(lang: Lang) {
  document.documentElement.lang = lang
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
}

const initial = storedLang()
applyDocumentLang(initial)

void i18n.use(initReactI18next).init({
  resources: { ar: { translation: ar }, en: { translation: en } },
  lng: initial,
  fallbackLng: 'ar',
  interpolation: { escapeValue: false },
})

i18n.on('languageChanged', (lng) => {
  const lang: Lang = lng === 'en' ? 'en' : 'ar'
  localStorage.setItem(STORAGE_KEY, lang)
  applyDocumentLang(lang)
})

export function currentLang(): Lang {
  return i18n.language === 'en' ? 'en' : 'ar'
}

/** Current language that re-renders the component when it changes. */
export function useLang(): Lang {
  const { i18n: instance } = useTranslation()
  return instance.language === 'en' ? 'en' : 'ar'
}

export default i18n

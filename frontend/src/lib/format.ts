import type { Lang } from '@/i18n'
import type { LocalizedText, Unit } from '@/api/types'

// Western digits in both languages (docs/DESIGN_SYSTEM.md §5).
const locale = (lang: Lang) => (lang === 'ar' ? 'ar-PS-u-nu-latn' : 'en-US')

export function formatNumber(value: number, lang: Lang, maxFractionDigits = 2): string {
  return new Intl.NumberFormat(locale(lang), { maximumFractionDigits: maxFractionDigits }).format(value)
}

/** ₪ amounts. Values ≥ 1,000 drop decimals when `compact` is set (KPI cards). */
export function formatMoney(value: number, lang: Lang, opts: { compact?: boolean } = {}): string {
  const noDecimals = opts.compact && Math.abs(value) >= 1000
  return new Intl.NumberFormat(locale(lang), {
    style: 'currency',
    currency: 'ILS',
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: noDecimals ? 0 : 2,
    maximumFractionDigits: noDecimals ? 0 : 2,
  }).format(value)
}

/** API percentages are fractions: 0.28 → "28%". One decimal only below 10%. */
export function formatPct(fraction: number, lang: Lang, opts: { signed?: boolean } = {}): string {
  const digits = Math.abs(fraction) < 0.1 ? 1 : 0
  return new Intl.NumberFormat(locale(lang), {
    style: 'percent',
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
    signDisplay: opts.signed ? 'exceptZero' : 'auto',
  }).format(fraction)
}

const UNIT_LABEL: Record<Lang, Record<Unit, string>> = {
  ar: { kg: 'كغ', l: 'لتر', pcs: 'قطعة' },
  en: { kg: 'kg', l: 'L', pcs: 'pcs' },
}

export function unitLabel(unit: Unit, lang: Lang): string {
  return UNIT_LABEL[lang][unit]
}

export function formatQty(value: number, unit: Unit, lang: Lang): string {
  const digits = unit === 'pcs' ? 0 : value < 10 ? 2 : 1
  return `${formatNumber(value, lang, digits)} ${UNIT_LABEL[lang][unit]}`
}

/** "2026-12-07" → "7 Dec" / "7 ديسمبر" */
export function formatDate(isoDate: string, lang: Lang, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }): string {
  const date = new Date(isoDate.length === 10 ? `${isoDate}T00:00:00` : isoDate)
  return new Intl.DateTimeFormat(locale(lang), opts).format(date)
}

export function localized(text: LocalizedText | null | undefined, lang: Lang): string {
  return text ? text[lang] : ''
}

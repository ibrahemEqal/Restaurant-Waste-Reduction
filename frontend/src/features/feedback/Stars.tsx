import { Star } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLang } from '@/i18n'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

/** Read-only stars; `value` may be fractional (an average). */
export function Stars({ value, size = 'sm', className }: { value: number; size?: 'sm' | 'md'; className?: string }) {
  const { t } = useTranslation()
  const lang = useLang()
  const icon = size === 'md' ? 'size-5' : 'size-3.5'
  return (
    <span className={cn('inline-flex items-center gap-0.5', className)} role="img" aria-label={t('feedback.starsLabel', { value: formatNumber(value, lang, 1) })}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={cn(icon, n <= Math.round(value) ? 'fill-warning text-warning' : 'text-line')} aria-hidden />
      ))}
    </span>
  )
}

/** Change in average stars vs the previous period. */
export function RatingDelta({ now, before, onBrand = false }: { now: number | null; before: number | null; onBrand?: boolean }) {
  const { t } = useTranslation()
  const lang = useLang()
  if (now === null || before === null) return null
  const d = Math.round((now - before) * 10) / 10
  if (d === 0) return <span className={cn('text-xs', onBrand ? 'text-cream-300' : 'text-muted')}>{t('feedback.flat')}</span>
  return (
    <span className={cn('tabular text-xs font-semibold', d > 0 ? (onBrand ? 'text-cream-50' : 'text-success') : onBrand ? 'text-cream-50' : 'text-danger')} title={t('feedback.vsPrevious')}>
      {d > 0 ? '▲' : '▼'} {formatNumber(Math.abs(d), lang, 1)}
    </span>
  )
}

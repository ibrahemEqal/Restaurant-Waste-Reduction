import { ArrowDown, ArrowUp, Minus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLang } from '@/i18n'
import { formatPct } from '@/lib/format'
import type { Polarity } from '@/lib/kpi'
import { cn } from '@/lib/utils'

/** A change vs the previous period, colored by whether it is good, not by its sign. */
export function DeltaBadge({ delta, polarity, onBrand = false }: { delta: number | null; polarity: Polarity; onBrand?: boolean }) {
  const { t } = useTranslation()
  const lang = useLang()
  if (delta === null) return null

  const flat = Math.abs(delta) < 0.005
  const good = !flat && (delta > 0) === (polarity === 'higher_is_better')
  const value = formatPct(Math.abs(delta), lang)
  const Icon = flat ? Minus : delta > 0 ? ArrowUp : ArrowDown
  const label = flat ? t('delta.flat') : `${t(delta > 0 ? 'delta.up' : 'delta.down', { value })} · ${t(good ? 'delta.good' : 'delta.bad')}`

  const tone = flat
    ? onBrand ? 'bg-brand-700 text-cream-300' : 'bg-cream-100 text-muted'
    : onBrand
      ? good ? 'bg-success/30 text-cream-50' : 'bg-danger/40 text-cream-50'
      : good ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger'

  return (
    <span className={cn('inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-semibold tabular', tone)} aria-label={label} title={label}>
      <Icon className="size-3.5" aria-hidden />
      {flat ? '0%' : value}
    </span>
  )
}

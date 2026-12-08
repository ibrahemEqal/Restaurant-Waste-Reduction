import { useTranslation } from 'react-i18next'
import type { Kpi, KpiKey } from '@/api/types'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useLang } from '@/i18n'
import { formatKpi, KPI_META } from '@/lib/kpi'
import { cn } from '@/lib/utils'
import { DeltaBadge } from './DeltaBadge'

type KpiCardProps = { kpiKey: KpiKey; kpi: Kpi; hint?: string; hero?: boolean; size?: 'lg' | 'sm' }

export function KpiCard({ kpiKey, kpi, hint, hero = false, size = 'lg' }: KpiCardProps) {
  const { t } = useTranslation()
  const lang = useLang()
  const { polarity } = KPI_META[kpiKey]
  return (
    <Card
      className={cn(
        'flex flex-col gap-2',
        size === 'lg' ? 'p-5' : 'p-4',
        hero && 'rounded-[var(--radius-hero)] border-brand-800 bg-brand-800 text-cream-50',
      )}
    >
      <div className={cn('text-sm font-medium', hero ? 'text-cream-300' : 'text-muted')}>{t(`kpi.${kpiKey}`)}</div>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span
          className={cn(
            'tabular font-bold leading-none',
            size === 'lg' ? 'text-3xl' : 'text-xl',
            hero ? 'text-cream-500 md:text-4xl' : 'text-ink',
          )}
        >
          {formatKpi(kpiKey, kpi.value, lang)}
        </span>
        <DeltaBadge delta={kpi.delta_pct} polarity={polarity} onBrand={hero} />
      </div>
      {(hint || kpi.previous !== null) && (
        <div className={cn('text-xs', hero ? 'text-cream-300' : 'text-muted')}>
          {hint ?? `${t('period.vsPrevious')}: ${formatKpi(kpiKey, kpi.previous ?? 0, lang)}`}
        </div>
      )}
    </Card>
  )
}

export function KpiCardSkeleton({ size = 'lg' }: { size?: 'lg' | 'sm' }) {
  return (
    <Card className={cn('flex flex-col gap-3', size === 'lg' ? 'p-5' : 'p-4')}>
      <Skeleton className="h-4 w-24" />
      <Skeleton className={size === 'lg' ? 'h-8 w-32' : 'h-6 w-24'} />
      <Skeleton className="h-3 w-40" />
    </Card>
  )
}

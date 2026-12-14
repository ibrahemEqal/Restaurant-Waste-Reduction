import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { useOverview, useWasteBreakdown, useWasteTrend } from '@/api/hooks/analytics'
import type { KpiKey, Period } from '@/api/types'
import { ChartCard } from '@/components/common/ChartCard'
import { KpiCard, KpiCardSkeleton } from '@/components/common/KpiCard'
import { Money, Qty } from '@/components/common/Money'
import { PageHeader } from '@/components/common/PageHeader'
import { PeriodPicker } from '@/components/common/PeriodPicker'
import { ShareBars } from '@/components/common/ShareBars'
import { ErrorState } from '@/components/common/States'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useLang } from '@/i18n'
import { formatDate, localized } from '@/lib/format'
import { usePeriod } from '@/lib/period'
import { cn } from '@/lib/utils'
import { WasteTrendChart } from './WasteTrendChart'

const views = ['summary', 'trend', 'reasons', 'metrics'] as const
const metrics: KpiKey[] = [
  'waste_pct', 'food_cost_pct', 'meals_sold', 'waste_per_meal', 'expired_stock_value', 'actual_food_cost',
  'inventory_turnover', 'forecast_accuracy', 'estimated_savings', 'realized_savings',
]
const summaryMetrics = ['waste_cost', 'sales_total'] as const
const hinted = new Set<KpiKey>(['estimated_savings', 'realized_savings', 'forecast_accuracy'])

export function DashboardPage() {
  const { t } = useTranslation()
  const lang = useLang()
  const { preset, period, setPreset } = usePeriod()
  const [params] = useSearchParams()
  const view = views.find((item) => item === params.get('view')) ?? 'summary'

  return (
    <div className="max-w-4xl">
      <PageHeader
        title={t('focused.report')}
        actions={
          <div className="grid gap-1">
            <PeriodPicker value={preset} onChange={setPreset} />
            <span className="tabular text-xs text-muted">{formatDate(period.from, lang)} – {formatDate(period.to, lang)}</span>
          </div>
        }
      />
      <nav aria-label={t('focused.report')} className="mb-5 flex flex-wrap gap-2">
        {views.map((item) => {
          const next = new URLSearchParams(params)
          if (item === 'summary') next.delete('view')
          else next.set('view', item)
          return <Link key={item} to={{ search: next.toString() }} aria-current={item === view ? 'page' : undefined}
            className={cn('inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold', item === view ? 'bg-brand-800 text-cream-50' : 'bg-surface text-brand-800 hover:bg-brand-50')}>
            {t(`focused.reportView.${item}`)}
          </Link>
        })}
      </nav>
      {view === 'trend' ? <Trend period={period} weekly={preset === 90} />
        : view === 'reasons' ? <Reasons period={period} />
          : <Summary period={period} detailed={view === 'metrics'} />}
    </div>
  )
}

function Summary({ period, detailed }: { period: Period; detailed: boolean }) {
  const { t } = useTranslation()
  const lang = useLang()
  const overview = useOverview(period)
  if (overview.isError) return <ErrorState error={overview.error} onRetry={() => void overview.refetch()} />
  const keys = detailed ? metrics : summaryMetrics

  return (
    <div className="grid gap-4">
      <section className={cn('grid gap-3 sm:grid-cols-2', detailed && 'lg:grid-cols-3')} aria-label={t(detailed ? 'focused.reportView.metrics' : 'focused.reportView.summary')}>
        {keys.map((key) => overview.data ? (
          <KpiCard key={key} kpiKey={key} kpi={overview.data.kpis[key]} size={detailed ? 'sm' : undefined} hint={hinted.has(key) ? t(`kpi.hint.${key}`) : undefined} />
        ) : <KpiCardSkeleton key={key} />)}
      </section>
      {detailed ? <p className="text-sm text-muted">{t('dashboard.honest')}</p> : (
        <Card className="p-5">
          <h2 className="text-lg font-semibold">{t('dashboard.topTitle')}</h2>
          {overview.isPending ? <Skeleton className="mt-3 h-24" role="status" aria-label={t('common.loading')} />
            : overview.data?.top_waste_ingredients.length ? (
              <ul className="mt-2 divide-y divide-line">
                {overview.data.top_waste_ingredients.map(({ ingredient, qty, cost }) => (
                  <li key={ingredient.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div>
                      <p className="font-semibold">{localized(ingredient.name, lang)}</p>
                      <Qty value={qty} unit={ingredient.unit} className="text-sm text-muted" />
                    </div>
                    <Money value={cost} className="font-bold text-brand-800" />
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-sm text-muted">{t('common.empty')}</p>}
          <Link to="/waste" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-800 underline underline-offset-4">{t('journey.today.recordWaste')}</Link>
        </Card>
      )}
    </div>
  )
}

function Trend({ period, weekly }: { period: Period; weekly: boolean }) {
  const { t } = useTranslation()
  const data = useWasteTrend(period, weekly ? 'week' : 'day')
  return (
    <ChartCard title={t('dashboard.trendTitle')} description={t('dashboard.trendBody')} query={data}
      isEmpty={!data.data?.points.some((point) => point.waste_cost > 0)} skeletonClassName="h-64">
      {data.data && <WasteTrendChart trend={data.data} />}
    </ChartCard>
  )
}

function Reasons({ period }: { period: Period }) {
  const { t } = useTranslation()
  const lang = useLang()
  const data = useWasteBreakdown(period, 'reason')
  return (
    <ChartCard title={t('dashboard.byReasonTitle')} query={data} isEmpty={!data.data?.rows.length}>
      <ShareBars rows={(data.data?.rows ?? []).map((row) => ({
        key: row.key, label: localized(row.label, lang), share: row.share,
        value: <Money value={row.cost} className="font-semibold" />,
      }))} />
    </ChartCard>
  )
}

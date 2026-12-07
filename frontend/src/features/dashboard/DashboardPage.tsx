import { ArrowLeft, Lightbulb, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useOverview, useWasteBreakdown, useWasteTrend } from '@/api/hooks/analytics'
import type { KpiKey, Overview } from '@/api/types'
import { ChartCard } from '@/components/common/ChartCard'
import { KpiCard, KpiCardSkeleton } from '@/components/common/KpiCard'
import { Money, Qty } from '@/components/common/Money'
import { PageHeader } from '@/components/common/PageHeader'
import { PeriodPicker } from '@/components/common/PeriodPicker'
import { ShareBars } from '@/components/common/ShareBars'
import { ErrorState } from '@/components/common/States'
import { Card } from '@/components/ui/card'
import { useLang } from '@/i18n'
import { formatDate, formatPct, localized } from '@/lib/format'
import { usePeriod } from '@/lib/period'
import { WasteTrendChart } from './WasteTrendChart'

const HEADLINE: KpiKey[] = ['waste_cost', 'waste_pct', 'food_cost_pct', 'sales_total']
const SECONDARY: KpiKey[] = [
  'meals_sold', 'waste_per_meal', 'expired_stock_value', 'actual_food_cost',
  'inventory_turnover', 'forecast_accuracy', 'estimated_savings', 'realized_savings',
]
const HINTED = new Set<KpiKey>(['estimated_savings', 'realized_savings', 'forecast_accuracy'])

export function DashboardPage() {
  const { t } = useTranslation()
  const lang = useLang()
  const { preset, period, setPreset } = usePeriod()
  const overview = useOverview(period)
  const trend = useWasteTrend(period, preset === 90 ? 'week' : 'day')
  const byReason = useWasteBreakdown(period, 'reason')

  return (
    <>
      <PageHeader
        title={t('nav.dashboard')}
        description={t('app.tagline')}
        actions={
          <div className="flex flex-col items-end gap-1">
            <PeriodPicker value={preset} onChange={setPreset} />
            <span className="tabular text-xs text-muted">
              {formatDate(period.from, lang)} – {formatDate(period.to, lang)}
            </span>
          </div>
        }
      />

      {overview.isError ? (
        <ErrorState error={overview.error} onRetry={() => void overview.refetch()} />
      ) : (
        <div className="flex flex-col gap-6">
          {overview.data && <AttentionStrip overview={overview.data} />}

          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label={t('nav.dashboard')}>
            {HEADLINE.map((key, i) =>
              overview.data ? (
                <KpiCard key={key} kpiKey={key} kpi={overview.data.kpis[key]} hero={i === 0} />
              ) : (
                <KpiCardSkeleton key={key} />
              ),
            )}
          </section>

          <div className="grid gap-6 xl:grid-cols-3">
            <ChartCard
              className="xl:col-span-2"
              title={t('dashboard.trendTitle')}
              description={t('dashboard.trendBody')}
              query={trend}
              isEmpty={!trend.data?.points.some((p) => p.waste_cost > 0)}
              skeletonClassName="h-64"
            >
              {trend.data && <WasteTrendChart trend={trend.data} />}
            </ChartCard>

            <ChartCard title={t('dashboard.byReasonTitle')} query={byReason} isEmpty={!byReason.data?.rows.length}>
              {byReason.data && (
                <ShareBars
                  barClassName="bg-chart-2"
                  rows={byReason.data.rows.map((r) => ({
                    key: r.key,
                    label: localized(r.label, lang),
                    share: r.share,
                    value: <Money value={r.cost} compact className="text-sm font-semibold" />,
                  }))}
                />
              )}
            </ChartCard>
          </div>

          <div className="grid gap-6 xl:grid-cols-3">
            <ChartCard title={t('dashboard.topTitle')} query={overview} isEmpty={!overview.data?.top_waste_ingredients.length}>
              {overview.data && (
                <ShareBars
                  rows={overview.data.top_waste_ingredients.map((row) => ({
                    key: String(row.ingredient.id),
                    label: localized(row.ingredient.name, lang),
                    share: row.share,
                    value: <Money value={row.cost} compact className="text-sm font-semibold" />,
                    detail: <Qty value={row.qty} unit={row.ingredient.unit} />,
                  }))}
                />
              )}
            </ChartCard>

            <section className="flex flex-col gap-3 xl:col-span-2">
              <h2 className="text-lg font-semibold text-ink">{t('dashboard.more')}</h2>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {SECONDARY.map((key) =>
                  overview.data ? (
                    <KpiCard
                      key={key}
                      size="sm"
                      kpiKey={key}
                      kpi={overview.data.kpis[key]}
                      hint={HINTED.has(key) ? t(`kpi.hint.${key}`) : undefined}
                    />
                  ) : (
                    <KpiCardSkeleton key={key} size="sm" />
                  ),
                )}
              </div>
              <p className="text-xs text-muted">{t('dashboard.honest')}</p>
            </section>
          </div>
        </div>
      )}
    </>
  )
}

function AttentionStrip({ overview }: { overview: Overview }) {
  const { t } = useTranslation()
  const lang = useLang()
  const waste = overview.kpis.waste_cost
  if (!overview.open_anomalies && !overview.pending_recommendations) return null
  return (
    <Card className="flex flex-col gap-3 border-cream-300 bg-cream-100 p-4 md:flex-row md:items-center">
      <div className="flex flex-1 flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <span className="font-semibold text-ink">{t('dashboard.alertsTitle')}</span>
        {overview.open_anomalies > 0 && (
          <span className="inline-flex items-center gap-1.5 text-ink">
            <TriangleAlert className="size-4 text-warning" aria-hidden />
            {t('dashboard.anomalies', { count: overview.open_anomalies })}
          </span>
        )}
        {overview.pending_recommendations > 0 && (
          <span className="inline-flex items-center gap-1.5 text-ink">
            <Lightbulb className="size-4 text-cream-600" aria-hidden />
            {t('dashboard.recommendations', { count: overview.pending_recommendations })}
          </span>
        )}
        {waste.delta_pct !== null && waste.delta_pct > 0.1 && (
          <span className="tabular text-danger">
            {t('kpi.waste_cost')} {formatPct(waste.delta_pct, lang, { signed: true })}
          </span>
        )}
      </div>
      <Link
        to="/insights"
        className="inline-flex items-center gap-1 self-start rounded-[var(--radius-control)] bg-brand-800 px-3 py-2 text-sm font-medium text-cream-50 hover:bg-brand-700 md:self-auto"
      >
        {t('dashboard.review')}
        <ArrowLeft className="size-4 ltr:-scale-x-100" aria-hidden />
      </Link>
    </Card>
  )
}

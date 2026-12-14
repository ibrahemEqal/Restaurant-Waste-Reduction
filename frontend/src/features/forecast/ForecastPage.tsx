import { API_MODE } from '@/api/client'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDemandForecast, useForecastAccuracy, useIngredientForecast } from '@/api/hooks/forecast'
import type { DemandForecastRow } from '@/api/types'
import { ChartCard } from '@/components/common/ChartCard'
import { Qty } from '@/components/common/Money'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState } from '@/components/common/States'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useLang } from '@/i18n'
import { formatDate, formatNumber, formatPct, localized } from '@/lib/format'
import { cn } from '@/lib/utils'
import { AccuracyChart } from './AccuracyChart'
import { WasteForecastSection } from './WasteForecastSection'

export function ForecastPage() {
  const { t } = useTranslation()
  const lang = useLang()
  const demand = useDemandForecast(7)
  const accuracy = useForecastAccuracy(14)
  const needs = useIngredientForecast(7)
  const [day, setDay] = useState<string | null>(null)
  const [preppedOnly, setPreppedOnly] = useState(true)

  const days = useMemo(() => [...new Set((demand.data?.rows ?? []).map((r) => r.date))], [demand.data])
  const activeDay = day ?? days[0]
  const dayRows = useMemo(
    () =>
      (demand.data?.rows ?? [])
        .filter((r) => r.date === activeDay && (!preppedOnly || r.prep_suggestion !== null))
        .sort((a, b) => b.predicted_qty - a.predicted_qty),
    [demand.data, activeDay, preppedOnly],
  )
  const prepped = dayRows.filter((r) => r.prep_suggestion !== null && r.usual_prep_qty !== null)
  const prepTotals = prepped.reduce((s, r) => ({ suggested: s.suggested + (r.prep_suggestion ?? 0), usual: s.usual + (r.usual_prep_qty ?? 0) }), { suggested: 0, usual: 0 })
  const shortfalls = (needs.data?.rows ?? []).filter((r) => r.required_qty > 0).sort((a, b) => b.shortfall_qty - a.shortfall_qty || b.required_qty - a.required_qty).slice(0, 12)

  return (
    <>
      <PageHeader
        title={t('nav.forecast')}
        description={t('forecast.description')}
        actions={demand.data && <Badge tone="neutral">{t('forecast.model', { model: demand.data.model })}</Badge>}
      />
      <div className="flex flex-col gap-6">
        <Card className="flex min-w-0 flex-col">
          <div className="flex flex-col gap-3 border-b border-line p-4">
            <div role="tablist" aria-label={t('nav.forecast')} className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
              {days.map((d) => (
                <button
                  key={d}
                  type="button"
                  role="tab"
                  aria-selected={d === activeDay}
                  onClick={() => setDay(d)}
                  className={cn(
                    'flex shrink-0 flex-col items-center rounded-[var(--radius-control)] border px-3 py-1.5 text-sm transition-colors',
                    d === activeDay ? 'border-brand-800 bg-brand-800 text-cream-50' : 'border-line bg-surface text-muted hover:text-ink',
                  )}
                >
                  <span className="font-semibold">{formatDate(d, lang, { weekday: 'short' })}</span>
                  <span className="tabular text-xs opacity-80">{formatDate(d, lang)}</span>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div role="radiogroup" aria-label={t('forecast.prepTitle')} className="flex gap-1.5">
                {[true, false].map((only) => (
                  <button
                    key={String(only)}
                    type="button"
                    role="radio"
                    aria-checked={preppedOnly === only}
                    onClick={() => setPreppedOnly(only)}
                    className={cn(
                      'whitespace-nowrap rounded-full border px-3 py-1 text-sm',
                      preppedOnly === only ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-line text-muted hover:text-ink',
                    )}
                  >
                    {only ? t('forecast.showPrepped') : t('forecast.showAll')}
                  </button>
                ))}
              </div>
              {prepped.length > 0 && (
                <p className="tabular text-sm text-muted">
                  {t('forecast.prepTotal', { suggested: formatNumber(prepTotals.suggested, lang, 0), usual: formatNumber(prepTotals.usual, lang, 0) })}
                </p>
              )}
            </div>
          </div>
          {demand.isPending ? (
            <Skeleton className="m-4 h-72" />
          ) : demand.isError ? (
            <ErrorState error={demand.error} onRetry={() => void demand.refetch()} />
          ) : dayRows.length === 0 ? (
            <EmptyState />
          ) : (
            <DemandTable rows={dayRows} />
          )}
        </Card>

        <div className="grid gap-6 xl:grid-cols-2">
          <ChartCard
            title={t('forecast.accuracyTitle')}
            description={t('forecast.accuracyBody', { count: accuracy.data?.points.length ?? 14 })}
            query={accuracy}
            isEmpty={accuracy.data?.points.length === 0}
            skeletonClassName="h-64"
            className="min-w-0"
          >
            {accuracy.data && (
              <>
                <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
                  <span className="tabular text-2xl font-bold text-brand-800">{t('forecast.accuracy', { value: formatPct(1 - accuracy.data.mape, lang) })}</span>
                  <span className="tabular text-sm text-muted">{t('forecast.baseline', { value: formatPct(1 - accuracy.data.baseline_mape, lang) })}</span>
                </div>
                <AccuracyChart data={accuracy.data} />
              </>
            )}
          </ChartCard>

          <ChartCard title={t('forecast.ingredientsTitle')} query={needs} isEmpty={shortfalls.length === 0} skeletonClassName="h-64" className="min-w-0">
            <ul className="divide-y divide-line">
              {shortfalls.map((r) => (
                <li key={r.ingredient.id} className="flex items-center gap-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate font-medium text-ink">{localized(r.ingredient.name, lang)}</span>
                  <span className="hidden text-muted sm:inline">
                    {t('forecast.required')} <Qty value={r.required_qty} unit={r.ingredient.unit} />
                  </span>
                  <span className="hidden text-muted sm:inline">
                    {t('forecast.onHand')} <Qty value={r.on_hand_qty} unit={r.ingredient.unit} />
                  </span>
                  {r.shortfall_qty > 0 ? (
                    <Badge tone="danger">
                      {t('forecast.shortfall')} <Qty value={r.shortfall_qty} unit={r.ingredient.unit} />
                    </Badge>
                  ) : (
                    <Badge tone="success">{t('forecast.noShortfall')}</Badge>
                  )}
                </li>
              ))}
            </ul>
          </ChartCard>
        </div>

        {API_MODE === 'mock' && <WasteForecastSection />}
      </div>
    </>
  )
}

function DemandTable({ rows }: { rows: DemandForecastRow[] }) {
  const { t } = useTranslation()
  const lang = useLang()
  const n = (v: number) => formatNumber(v, lang, 0)

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-xs text-muted">
          <tr className="border-b border-line">
            <th className="px-4 py-2 text-start font-medium">{t('forecast.item')}</th>
            <th className="px-3 py-2 text-end font-medium">{t('forecast.predicted')}</th>
            <th className="hidden px-3 py-2 text-end font-medium sm:table-cell">{t('forecast.range')}</th>
            <th className="px-3 py-2 text-end font-medium">{t('forecast.usual')}</th>
            <th className="px-3 py-2 text-end font-medium">{t('forecast.suggested')}</th>
            <th className="hidden px-4 py-2 text-end font-medium sm:table-cell">{t('forecast.diff')}</th>
          </tr>
        </thead>
        <tbody className="tabular">
          {rows.map((r) => {
            const diff = r.prep_suggestion !== null && r.usual_prep_qty !== null ? r.prep_suggestion - r.usual_prep_qty : null
            return (
              <tr key={r.menu_item.id} className="border-b border-line last:border-0">
                <td className="px-4 py-2 font-medium text-ink">{localized(r.menu_item.name, lang)}</td>
                <td className="px-3 py-2 text-end font-semibold text-ink">{n(r.predicted_qty)}</td>
                <td className="hidden px-3 py-2 text-end text-muted sm:table-cell">
                  <bdi>
                    {n(r.lower)}–{n(r.upper)}
                  </bdi>
                </td>
                <td className="px-3 py-2 text-end text-muted">{r.usual_prep_qty === null ? '—' : n(r.usual_prep_qty)}</td>
                <td className="px-3 py-2 text-end font-semibold text-brand-800">{r.prep_suggestion === null ? '—' : n(r.prep_suggestion)}</td>
                <td className={cn('hidden px-4 py-2 text-end sm:table-cell', diff !== null && diff < 0 && 'text-success', diff !== null && diff > 0 && 'text-warning')}>
                  <bdi>{diff === null ? '—' : diff > 0 ? `+${n(diff)}` : n(diff)}</bdi>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

import { Printer } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useReport } from '@/api/hooks/operations'
import type { ReportPeriod } from '@/api/proposed'
import type { KpiKey } from '@/api/types'
import { KpiCard, KpiCardSkeleton } from '@/components/common/KpiCard'
import { Money } from '@/components/common/Money'
import { PageHeader } from '@/components/common/PageHeader'
import { ShareBars } from '@/components/common/ShareBars'
import { EmptyState, ErrorState } from '@/components/common/States'
import { StatusTabs } from '@/components/common/StatusTabs'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/field'
import { useLang } from '@/i18n'
import { formatDate, formatQty, localized } from '@/lib/format'
import { shiftDays, today } from '@/lib/period'

const KPIS: KpiKey[] = ['sales_total', 'waste_cost', 'waste_pct', 'food_cost_pct', 'waste_per_meal', 'meals_sold', 'expired_stock_value', 'realized_savings']
const SEVERITY_TONE = { high: 'danger', medium: 'warning', low: 'neutral' } as const

/** Day / week / month summary, printable to PDF from the browser (FE-5.6). */
export function ReportsPage() {
  const { t } = useTranslation()
  const lang = useLang()
  const yesterday = shiftDays(today(), -1)
  const [period, setPeriod] = useState<ReportPeriod>('week')
  const [date, setDate] = useState(yesterday)
  const report = useReport(period, date)
  const r = report.data
  const long = { day: 'numeric', month: 'long', year: 'numeric' } as const

  return (
    <>
      <PageHeader
        title={t('nav.reports')}
        description={t('reports.description')}
        actions={
          <Button variant="secondary" onClick={() => window.print()} disabled={!r} className="print:hidden">
            <Printer className="size-4" aria-hidden />
            {t('reports.print')}
          </Button>
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-3 print:hidden">
        <StatusTabs
          label={t('reports.periodType')}
          value={period}
          onChange={setPeriod}
          options={(['day', 'week', 'month'] as const).map((p) => ({ value: p, label: t(`reports.${p}`) }))}
        />
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted">{t('reports.endingOn')}</span>
          <Input type="date" value={date} max={yesterday} onChange={(e) => setDate(e.target.value || yesterday)} className="w-44" />
        </label>
      </div>

      {report.isError ? (
        <ErrorState error={report.error} onRetry={() => void report.refetch()} />
      ) : (
        <article className="flex flex-col gap-6" aria-busy={report.isFetching}>
          <header className="rounded-[var(--radius-card)] bg-brand-800 p-5 text-cream-50 print:border print:border-line print:bg-transparent print:text-ink">
            <div className="text-sm text-cream-300 print:text-muted">{t('app.restaurant')}</div>
            <h2 className="text-xl font-bold">{t(`reports.title.${period}`)}</h2>
            {r && (
              <p className="tabular mt-1 text-sm text-cream-300 print:text-muted">
                {formatDate(r.period.from, lang, long)}
                {r.period.from !== r.period.to && ` – ${formatDate(r.period.to, lang, long)}`} · {t('reports.vs')} {formatDate(r.previous_period.from, lang)} – {formatDate(r.previous_period.to, lang)}
              </p>
            )}
          </header>

          <section aria-label={t('reports.kpis')} className="grid grid-cols-2 gap-3 lg:grid-cols-4 print:grid-cols-4">
            {r ? KPIS.map((k) => <KpiCard key={k} kpiKey={k} kpi={r.kpis[k]} size="sm" />) : KPIS.map((k) => <KpiCardSkeleton key={k} size="sm" />)}
          </section>

          {r && (
            <div className="grid gap-6 lg:grid-cols-2 print:grid-cols-2">
              <Card className="break-inside-avoid">
                <CardHeader>
                  <CardTitle>{t('reports.topLosses')}</CardTitle>
                </CardHeader>
                <CardContent>
                  {r.top_losses.length ? (
                    <ShareBars
                      barClassName="bg-danger/70"
                      rows={r.top_losses.map((l) => ({
                        key: String(l.ingredient.id),
                        label: localized(l.ingredient.name, lang),
                        share: l.share,
                        value: <Money value={l.cost} className="font-semibold" />,
                        detail: formatQty(l.qty, l.ingredient.unit, lang),
                      }))}
                    />
                  ) : (
                    <EmptyState />
                  )}
                </CardContent>
              </Card>
              <Card className="break-inside-avoid">
                <CardHeader>
                  <CardTitle>{t('reports.byReason')}</CardTitle>
                </CardHeader>
                <CardContent>
                  {r.waste_by_reason.length ? (
                    <ShareBars rows={r.waste_by_reason.map((w) => ({ key: w.key, label: localized(w.label, lang), share: w.share, value: <Money value={w.cost} className="font-semibold" /> }))} />
                  ) : (
                    <EmptyState />
                  )}
                </CardContent>
              </Card>
              <Card className="break-inside-avoid">
                <CardHeader>
                  <CardTitle>{t('reports.anomalies')}</CardTitle>
                </CardHeader>
                <CardContent>
                  {r.anomalies.length ? (
                    <ul className="flex flex-col gap-2 text-sm">
                      {r.anomalies.map((a) => (
                        <li key={a.id} className="flex items-start justify-between gap-3">
                          <span>{localized(a.title, lang)}</span>
                          <span className="flex shrink-0 gap-1">
                            <Badge tone={SEVERITY_TONE[a.severity]}>{t(`severity.${a.severity}`)}</Badge>
                            <Badge>{t(`anomalyStatus.${a.status}`)}</Badge>
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <EmptyState message={t('reports.noAnomalies')} />
                  )}
                </CardContent>
              </Card>
              <Card className="break-inside-avoid">
                <CardHeader>
                  <CardTitle>{t('reports.recommendations')}</CardTitle>
                  <p className="text-xs text-muted">{t('reports.savingsNote')}</p>
                </CardHeader>
                <CardContent>
                  {r.recommendations.length ? (
                    <ul className="flex flex-col gap-3 text-sm">
                      {r.recommendations.map((rec) => (
                        <li key={rec.id} className="flex flex-col gap-1">
                          <div className="flex items-start justify-between gap-3">
                            <span>{localized(rec.title, lang)}</span>
                            <Badge>{t(`recStatus.${rec.status}`)}</Badge>
                          </div>
                          <div className="flex flex-wrap gap-x-4 text-xs text-muted">
                            <span>
                              {t('reports.expected')}: <Money value={rec.expected_monthly_saving} />
                            </span>
                            <span>
                              {t('reports.realized')}: {rec.actual_monthly_saving === null ? '—' : <Money value={rec.actual_monthly_saving} className="font-semibold text-success" />}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <EmptyState />
                  )}
                </CardContent>
              </Card>
            </div>
          )}
          {r && (
            <p className="text-xs text-muted">
              {t('reports.source', { date: formatDate(r.generated_at, lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) })}
            </p>
          )}
        </article>
      )}
    </>
  )
}

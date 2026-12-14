import { ChevronLeft, Info } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { useConsumption } from '@/api/hooks/analytics'
import type { ConsumptionRow } from '@/api/types'
import { Money, Qty } from '@/components/common/Money'
import { PageHeader } from '@/components/common/PageHeader'
import { PeriodPicker } from '@/components/common/PeriodPicker'
import { EmptyState, ErrorState } from '@/components/common/States'
import { VarianceBadge } from '@/components/common/VarianceBadge'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { investigationPeriod } from '@/features/investigation/cases'
import { useLang } from '@/i18n'
import { formatDate, formatPct, localized } from '@/lib/format'
import { type PeriodPreset, usePeriod } from '@/lib/period'
import { cn } from '@/lib/utils'
import { ConsumptionDetailCard } from './ConsumptionDetailCard'

export function ConsumptionPage() {
  const { t } = useTranslation()
  const lang = useLang()
  const { preset, period: presetPeriod, setPreset } = usePeriod()
  const [params, setParams] = useSearchParams()
  const fixedPeriod = investigationPeriod(params)
  const period = fixedPeriod ?? presetPeriod
  const selected = params.get('ingredient') ? Number(params.get('ingredient')) : null
  const [issuesOnly, setIssuesOnly] = useState(true)
  const data = useConsumption(period)

  const rows = useMemo(() => (data.data?.rows ?? []).filter((r) => !issuesOnly || r.status !== 'ok'), [data.data, issuesOnly])

  const select = (id: number | null) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      if (id === null) next.delete('ingredient')
      else next.set('ingredient', String(id))
      return next
    })

  const changePreset = (days: PeriodPreset) => {
    if (!fixedPeriod) {
      setPreset(days)
      return
    }
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete('from')
      next.delete('to')
      next.set('days', String(days))
      return next
    }, { replace: true })
  }

  return (
    <>
      <PageHeader title={t('nav.consumption')} description={t('consumption.description')} actions={
        <div>
          <PeriodPicker value={preset} onChange={changePreset} />
          {fixedPeriod && <p className="mt-1 text-sm text-muted">{formatDate(period.from, lang)} – {formatDate(period.to, lang)}</p>}
        </div>
      } />

      <div className="flex flex-col gap-6">
        <section className="grid gap-4 md:grid-cols-3">
          <SummaryCard label={t('consumption.varianceTotal')} value={data.data?.totals.variance_cost} />
          <SummaryCard label={t('consumption.unexplainedTotal')} hint={t('consumption.unexplainedHint')} value={data.data?.totals.unexplained_cost} danger />
          <Card className="flex gap-3 bg-cream-100 p-5 text-sm text-ink">
            <Info className="mt-0.5 size-4 shrink-0 text-cream-600" aria-hidden />
            <p>{t('consumption.likely')}</p>
          </Card>
        </section>

        {selected !== null && <ConsumptionDetailCard ingredientId={selected} period={period} onClose={() => select(null)} />}

        <Card className="flex flex-col">
          <div className="flex flex-wrap items-center gap-2 border-b border-line p-4">
            <div role="radiogroup" aria-label={t('consumption.status')} className="flex gap-1.5">
              {[true, false].map((only) => (
                <button
                  key={String(only)}
                  type="button"
                  role="radio"
                  aria-checked={issuesOnly === only}
                  onClick={() => setIssuesOnly(only)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-sm transition-colors',
                    issuesOnly === only ? 'border-brand-800 bg-brand-800 text-cream-50' : 'border-line bg-surface text-muted hover:text-ink',
                  )}
                >
                  {t(only ? 'consumption.filterIssues' : 'consumption.filterAll')}
                </button>
              ))}
            </div>
          </div>

          {data.isPending ? (
            <div className="flex flex-col gap-2 p-4">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : data.isError ? (
            <div className="p-4">
              <ErrorState error={data.error} onRetry={() => void data.refetch()} />
            </div>
          ) : rows.length === 0 ? (
            <EmptyState />
          ) : (
            <>
              <table className="hidden w-full text-sm lg:table">
                <thead className="text-xs text-muted">
                  <tr className="border-b border-line">
                    {(['ingredient', 'expected', 'actual', 'waste', 'variance', 'unexplained', 'status'] as const).map((c) => (
                      <th key={c} scope="col" className="px-4 py-2 text-start font-medium">
                        {t(`consumption.${c}`)}
                      </th>
                    ))}
                    <th scope="col" className="w-10">
                      <span className="sr-only">{t('consumption.details')}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr
                      key={r.ingredient.id}
                      onClick={() => select(r.ingredient.id)}
                      className={cn('cursor-pointer border-b border-line last:border-0 hover:bg-cream-50', selected === r.ingredient.id && 'bg-brand-50')}
                    >
                      <td className="px-4 py-2.5 font-medium text-ink">
                        {localized(r.ingredient.name, lang)}
                        {r.data_quality === 'estimated' && (
                          <Badge tone="neutral" className="ms-2">
                            {t('consumption.estimated')}
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-muted">
                        <Qty value={r.expected_qty} unit={r.ingredient.unit} />
                      </td>
                      <td className="px-4 py-2.5">
                        <Qty value={r.actual_qty} unit={r.ingredient.unit} />
                      </td>
                      <td className="px-4 py-2.5 text-muted">
                        <Qty value={r.recorded_waste_qty} unit={r.ingredient.unit} />
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="tabular font-semibold">{r.variance_pct === null ? '—' : formatPct(r.variance_pct, lang, { signed: true })}</div>
                        <Money value={r.variance_cost} className="text-xs text-muted" />
                      </td>
                      <td className="px-4 py-2.5">
                        <Money value={r.unexplained_cost} className={cn('font-semibold', r.unexplained_cost > 50 ? 'text-danger' : 'text-ink')} />
                        <div className="text-xs text-muted">
                          <Qty value={r.unexplained_qty} unit={r.ingredient.unit} />
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <VarianceBadge status={r.status} />
                      </td>
                      <td className="px-2 py-2.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            select(r.ingredient.id)
                          }}
                          aria-label={`${t('consumption.details')}: ${localized(r.ingredient.name, lang)}`}
                          className="grid size-8 place-items-center rounded-[var(--radius-control)] text-muted hover:bg-cream-100"
                        >
                          <ChevronLeft className="size-4 ltr:-scale-x-100" aria-hidden />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <ul className="divide-y divide-line lg:hidden">
                {rows.map((r) => (
                  <MobileRow key={r.ingredient.id} row={r} active={selected === r.ingredient.id} onSelect={() => select(r.ingredient.id)} />
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>
    </>
  )
}

function SummaryCard({ label, value, hint, danger = false }: { label: string; value: number | undefined; hint?: string; danger?: boolean }) {
  return (
    <Card className="flex flex-col gap-1 p-5">
      <span className="text-sm text-muted">{label}</span>
      {value === undefined ? <Skeleton className="h-8 w-28" /> : <Money value={value} compact className={cn('text-3xl font-bold', danger ? 'text-danger' : 'text-ink')} />}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </Card>
  )
}

function MobileRow({ row, active, onSelect }: { row: ConsumptionRow; active: boolean; onSelect: () => void }) {
  const { t } = useTranslation()
  const lang = useLang()
  return (
    <li>
      <button type="button" onClick={onSelect} className={cn('flex w-full flex-col gap-2 p-4 text-start', active && 'bg-brand-50')}>
        <div className="flex w-full items-start justify-between gap-3">
          <span className="font-medium text-ink">{localized(row.ingredient.name, lang)}</span>
          <VarianceBadge status={row.status} />
        </div>
        <div className="grid w-full grid-cols-3 gap-2 text-xs">
          <div>
            <div className="text-muted">{t('consumption.variance')}</div>
            <div className="tabular font-semibold">{row.variance_pct === null ? '—' : formatPct(row.variance_pct, lang, { signed: true })}</div>
          </div>
          <div>
            <div className="text-muted">{t('consumption.waste')}</div>
            <Qty value={row.recorded_waste_qty} unit={row.ingredient.unit} />
          </div>
          <div>
            <div className="text-muted">{t('consumption.unexplained')}</div>
            <Money value={row.unexplained_cost} className="font-semibold text-danger" />
          </div>
        </div>
      </button>
    </li>
  )
}

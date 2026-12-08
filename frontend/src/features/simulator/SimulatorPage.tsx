import { Info, Play, RotateCcw, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSimulate } from '@/api/hooks/forecast'
import { useMenuItems } from '@/api/hooks/menu'
import type { SimMetrics, SimulateRequest } from '@/api/types'
import { PageHeader } from '@/components/common/PageHeader'
import { ErrorState } from '@/components/common/States'
import { StatusTabs } from '@/components/common/StatusTabs'
import { SeverityBadge } from '@/components/common/VarianceBadge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, Select } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { useLang } from '@/i18n'
import { formatMoney, formatNumber, formatPct, localized } from '@/lib/format'
import { cn } from '@/lib/utils'

type Scenario = Omit<SimulateRequest, 'horizon_days'> & { horizon_days: 7 | 30 | 90 }

const CURRENT: Scenario = { menu_item_id: null, prep_change_pct: 0, portion_change_pct: 0, safety_stock_change_pct: 0, horizon_days: 30 }

const SLIDERS = [
  { key: 'prep_change_pct', label: 'simulator.prep', min: -0.3, max: 0.3 },
  { key: 'portion_change_pct', label: 'simulator.portion', min: -0.15, max: 0.15 },
  { key: 'safety_stock_change_pct', label: 'simulator.safety', min: -0.5, max: 0.5 },
] as const

const PRESETS: { label: string; change: Partial<Scenario> }[] = [
  { label: 'simulator.presetPrep', change: { prep_change_pct: -0.15 } },
  { label: 'simulator.presetPortion', change: { portion_change_pct: -0.05 } },
  { label: 'simulator.presetSafety', change: { safety_stock_change_pct: 0.2 } },
]

const METRICS: { key: keyof SimMetrics; kind: 'money' | 'pct' | 'count'; higherIsGood: boolean }[] = [
  { key: 'revenue', kind: 'money', higherIsGood: true },
  { key: 'food_cost', kind: 'money', higherIsGood: false },
  { key: 'waste_cost', kind: 'money', higherIsGood: false },
  { key: 'profit', kind: 'money', higherIsGood: true },
  { key: 'stockout_risk', kind: 'pct', higherIsGood: false },
  { key: 'lost_sales_units', kind: 'count', higherIsGood: false },
]

export function SimulatorPage() {
  const { t } = useTranslation()
  const lang = useLang()
  const menu = useMenuItems()
  const simulate = useSimulate()
  const [scenario, setScenario] = useState<Scenario>(CURRENT)
  const prepped = useMemo(() => (menu.data?.items ?? []).filter((m) => m.is_prepped), [menu.data])
  const set = (change: Partial<Scenario>) => setScenario((s) => ({ ...s, ...change }))
  const result = simulate.data

  const fmt = (kind: 'money' | 'pct' | 'count', v: number, signed = false) => {
    if (kind === 'pct') return formatPct(v, lang, { signed })
    const text = kind === 'money' ? formatMoney(Math.abs(v), lang) : formatNumber(Math.abs(v), lang, 0)
    if (!signed) return kind === 'money' ? formatMoney(v, lang) : formatNumber(v, lang, 0)
    return v > 0 ? `+${text}` : v < 0 ? `−${text}` : text
  }

  return (
    <>
      <PageHeader title={t('nav.simulator')} description={t('simulator.description')} />
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="flex min-w-0 flex-col gap-5 p-5 lg:col-span-2">
          <Field id="sim-scope" label={t('simulator.scope')}>
            <Select
              id="sim-scope"
              value={scenario.menu_item_id ?? ''}
              onChange={(e) => set({ menu_item_id: e.target.value ? Number(e.target.value) : null })}
            >
              <option value="">{t('simulator.allPrepped')}</option>
              {prepped.map((m) => (
                <option key={m.id} value={m.id}>
                  {localized(m.name, lang)}
                </option>
              ))}
            </Select>
          </Field>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-ink">{t('simulator.presets')}</span>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <Button key={p.label} size="sm" variant="secondary" onClick={() => setScenario({ ...CURRENT, menu_item_id: scenario.menu_item_id, horizon_days: scenario.horizon_days, ...p.change })}>
                  {t(p.label)}
                </Button>
              ))}
            </div>
          </div>

          {SLIDERS.map((s) => {
            const value = scenario[s.key]
            return (
              <div key={s.key} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor={`sim-${s.key}`} className="text-sm font-medium text-ink">
                    {t(s.label)}
                  </label>
                  <bdi className={cn('tabular text-sm font-semibold', value === 0 ? 'text-muted' : 'text-brand-800')}>{formatPct(value, lang, { signed: value !== 0 })}</bdi>
                </div>
                <input
                  id={`sim-${s.key}`}
                  type="range"
                  min={Math.round(s.min * 100)}
                  max={Math.round(s.max * 100)}
                  step={5}
                  value={Math.round(value * 100)}
                  onChange={(e) => set({ [s.key]: Number(e.target.value) / 100 })}
                  className="w-full accent-brand-600"
                />
                <div className="tabular flex justify-between text-xs text-muted" dir="ltr">
                  <span>{formatPct(s.min, lang, { signed: true })}</span>
                  <span>{formatPct(s.max, lang, { signed: true })}</span>
                </div>
              </div>
            )
          })}

          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-ink">{t('simulator.horizon')}</span>
            <StatusTabs
              label={t('simulator.horizon')}
              value={String(scenario.horizon_days)}
              onChange={(v) => set({ horizon_days: Number(v) as Scenario['horizon_days'] })}
              options={['7', '30', '90'].map((d) => ({ value: d, label: t('period.short', { count: Number(d) }) }))}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button className="flex-1" disabled={simulate.isPending} onClick={() => simulate.mutate(scenario)}>
              <Play className="size-4" aria-hidden />
              {simulate.isPending ? t('simulator.running') : t('simulator.run')}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setScenario(CURRENT)
                simulate.reset()
              }}
            >
              <RotateCcw className="size-4" aria-hidden />
              {t('simulator.reset')}
            </Button>
          </div>
        </Card>

        <div className="flex min-w-0 flex-col gap-4 lg:col-span-3" aria-live="polite">
          {simulate.isPending ? (
            <Skeleton className="h-96 w-full" />
          ) : simulate.isError ? (
            <Card>
              <ErrorState error={simulate.error} onRetry={() => simulate.mutate(scenario)} />
            </Card>
          ) : !result ? (
            <Card className="flex min-h-64 items-center justify-center p-8 text-center text-muted">{t('simulator.start')}</Card>
          ) : (
            <>
              <Card className="flex flex-wrap items-end justify-between gap-4 bg-brand-800 p-5 text-cream-50">
                <div>
                  <div className="text-sm text-cream-300">{t('simulator.monthly')}</div>
                  <bdi className={cn('tabular text-4xl font-bold', result.monthly_saving >= 0 ? 'text-cream-500' : 'text-red-300')}>
                    {fmt('money', result.monthly_saving, true)}
                  </bdi>
                </div>
                <div className="flex items-center gap-2 text-sm text-cream-300">
                  {t('simulator.risk')} <SeverityBadge severity={result.risk_level} />
                </div>
                <p className="w-full text-xs text-cream-300">{t('simulator.estimate')}</p>
              </Card>

              <Card className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-xs text-muted">
                    <tr className="border-b border-line">
                      <th className="px-4 py-2 text-start font-medium">{t('simulator.metric')}</th>
                      <th className="px-3 py-2 text-end font-medium">{t('simulator.baseline')}</th>
                      <th className="px-3 py-2 text-end font-medium">{t('simulator.scenario')}</th>
                      <th className="px-4 py-2 text-end font-medium">{t('simulator.change')}</th>
                    </tr>
                  </thead>
                  <tbody className="tabular">
                    {METRICS.map((m) => {
                      const d = result.delta[m.key]
                      const good = d === 0 ? null : d > 0 === m.higherIsGood
                      return (
                        <tr key={m.key} className={cn('border-b border-line last:border-0', m.key === 'profit' && 'bg-cream-50 font-semibold')}>
                          <td className="px-4 py-2.5 text-ink">{t(`simulator.metrics.${m.key}`)}</td>
                          <td className="px-3 py-2.5 text-end text-muted">
                            <bdi>{fmt(m.kind, result.baseline[m.key])}</bdi>
                          </td>
                          <td className="px-3 py-2.5 text-end text-ink">
                            <bdi>{fmt(m.kind, result.scenario[m.key])}</bdi>
                          </td>
                          <td className={cn('px-4 py-2.5 text-end font-semibold', good === true && 'text-success', good === false && 'text-danger', good === null && 'text-muted')}>
                            <bdi>{fmt(m.kind, d, true)}</bdi>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </Card>

              {result.notes.length > 0 && (
                <Card className="flex gap-3 border-warning/40 bg-warning/5 p-4 text-sm">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
                  <div>
                    <div className="mb-1 font-semibold text-ink">{t('simulator.notes')}</div>
                    <ul className="list-disc space-y-1 ps-4 text-ink">
                      {result.notes.map((n) => (
                        <li key={n.en}>{localized(n, lang)}</li>
                      ))}
                    </ul>
                  </div>
                </Card>
              )}

              <Card className="flex gap-3 bg-cream-100 p-4 text-sm">
                <Info className="mt-0.5 size-4 shrink-0 text-cream-600" aria-hidden />
                <div>
                  <div className="mb-1 font-semibold text-ink">{t('simulator.assumptions')}</div>
                  <ul className="list-disc space-y-1 ps-4 text-muted">
                    {result.assumptions.map((a) => (
                      <li key={a.en}>{localized(a, lang)}</li>
                    ))}
                  </ul>
                </div>
              </Card>
            </>
          )}
        </div>
      </div>
    </>
  )
}

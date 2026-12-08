import { Pencil } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useBudgetAnalytics, useSetBudget } from '@/api/hooks/business'
import type { BudgetAnalytics } from '@/api/proposed'
import { ChartCard } from '@/components/common/ChartCard'
import { Money } from '@/components/common/Money'
import { PageHeader } from '@/components/common/PageHeader'
import { ShareBars } from '@/components/common/ShareBars'
import { StatusTabs } from '@/components/common/StatusTabs'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { FormFeedback } from '@/features/entry/FormFeedback'
import { useLang } from '@/i18n'
import { formatDate, formatMoney } from '@/lib/format'
import { shiftDays, today } from '@/lib/period'

const AXIS = { fontSize: 12, fill: 'var(--color-muted)' }
const STATUS_TONE: Record<BudgetAnalytics['status'], 'success' | 'warning' | 'danger' | 'neutral'> = { on_track: 'success', at_risk: 'warning', over: 'danger', no_budget: 'neutral' }

/** The current month and the two before it, as "YYYY-MM". */
function recentMonths(): string[] {
  const first = `${today().slice(0, 7)}-01`
  const prev = shiftDays(first, -1).slice(0, 7)
  const prev2 = shiftDays(`${prev}-01`, -1).slice(0, 7)
  return [first.slice(0, 7), prev, prev2]
}

/** Monthly food-purchase budget: spend so far, projected month end and where the money goes (FE-6.4). */
export function BudgetPage() {
  const { t } = useTranslation()
  const lang = useLang()
  const rtl = lang === 'ar'
  const months = recentMonths()
  const [month, setMonth] = useState(months[0] ?? today().slice(0, 7))
  const [editing, setEditing] = useState(false)
  const budget = useBudgetAnalytics(month)
  const b = budget.data
  const monthLabel = (m: string) => formatDate(`${m}-01`, lang, { month: 'long', year: 'numeric' })

  return (
    <>
      <PageHeader
        title={t('nav.budget')}
        description={t('budget.description')}
        actions={
          <Button variant="secondary" onClick={() => setEditing(true)} disabled={!b}>
            <Pencil className="size-4" aria-hidden />
            {t('budget.edit')}
          </Button>
        }
      />
      <div className="mb-5">
        <StatusTabs label={t('budget.month')} value={month} onChange={setMonth} options={months.map((m) => ({ value: m, label: monthLabel(m) }))} />
      </div>
      <div className="flex flex-col gap-6">
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label={t('budget.budget')} loading={budget.isPending}>
            {b && (b.budget === null ? <span className="text-muted">—</span> : <Money value={b.budget} />)}
          </Stat>
          <Stat label={t('budget.spent')} loading={budget.isPending} hint={b ? t('budget.daysElapsed', { done: b.days_elapsed, total: b.days_in_month }) : undefined}>
            {b && <Money value={b.spent_to_date} />}
          </Stat>
          <Stat label={t('budget.projected')} loading={budget.isPending} hint={t('budget.projectedHint')}>
            {b && (b.projected_month_end === null ? <span className="text-muted">—</span> : <Money value={b.projected_month_end} />)}
          </Stat>
          <Stat label={t('budget.variance')} loading={budget.isPending}>
            {b && (
              <span className="flex flex-wrap items-center gap-2">
                {b.projected_variance === null ? (
                  <span className="text-muted">—</span>
                ) : (
                  <span className={b.projected_variance > 0 ? 'text-danger' : 'text-success'}>
                    {b.projected_variance > 0 ? '+' : '−'}
                    {formatMoney(Math.abs(b.projected_variance), lang)}
                  </span>
                )}
                <Badge tone={STATUS_TONE[b.status]}>{t(`budget.status.${b.status}`)}</Badge>
              </span>
            )}
          </Stat>
        </section>

        <div className="grid gap-6 xl:grid-cols-3 [&>*]:min-w-0">
          <ChartCard title={t('budget.chartTitle')} description={t('budget.chartBody')} query={budget} isEmpty={!b?.daily.length} skeletonClassName="h-64" className="xl:col-span-2">
            {b && (
              <>
                <div className="h-64 w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={b.daily} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
                      <CartesianGrid vertical={false} stroke="var(--color-line)" />
                      <XAxis dataKey="date" reversed={rtl} tick={AXIS} tickLine={false} axisLine={{ stroke: 'var(--color-line)' }} interval="preserveStartEnd" minTickGap={16} tickFormatter={(d: string) => formatDate(d, lang, { day: 'numeric' })} />
                      <YAxis orientation={rtl ? 'right' : 'left'} tick={AXIS} tickLine={false} axisLine={false} width={60} tickFormatter={(v: number) => formatMoney(v, lang, { compact: true })} />
                      <Tooltip
                        content={({ active, payload }) => {
                          const p = payload?.[0]?.payload as BudgetAnalytics['daily'][number] | undefined
                          if (!active || !p) return null
                          return (
                            <div dir={rtl ? 'rtl' : 'ltr'} className="rounded-[var(--radius-control)] border border-line bg-surface px-3 py-2 text-xs shadow-[var(--shadow-soft)]">
                              <div className="mb-1 font-semibold">{formatDate(p.date, lang, { weekday: 'short', day: 'numeric', month: 'short' })}</div>
                              {p.cumulative !== null && <div className="tabular text-ink">{t('budget.cumulative')}: {formatMoney(p.cumulative, lang)}</div>}
                              {p.budget_line !== null && <div className="tabular text-muted">{t('budget.plan')}: {formatMoney(p.budget_line, lang)}</div>}
                            </div>
                          )
                        }}
                      />
                      <Line type="monotone" dataKey="budget_line" stroke="var(--color-muted)" strokeDasharray="5 4" dot={false} strokeWidth={1.5} isAnimationActive={false} />
                      <Line type="monotone" dataKey="cumulative" stroke="var(--color-brand-800)" dot={false} strokeWidth={2.5} connectNulls={false} isAnimationActive={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted">
                  <span className="flex items-center gap-1.5">
                    <span className="h-0.5 w-5 bg-brand-800" aria-hidden />
                    {t('budget.cumulative')}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-0 w-5 border-t-2 border-dashed border-muted" aria-hidden />
                    {t('budget.plan')}
                  </span>
                </div>
              </>
            )}
          </ChartCard>

          <ChartCard title={t('budget.byCategory')} description={t('budget.byCategoryBody')} query={budget} isEmpty={!b?.by_category.length}>
            {b && (
              <ShareBars
                rows={b.by_category.map((c) => ({
                  key: c.category,
                  label: t(`ingredientCategory.${c.category}`),
                  share: c.share,
                  value: <Money value={c.spend} className="text-sm font-semibold" />,
                }))}
              />
            )}
          </ChartCard>
        </div>
        <p className="text-xs text-muted">{t('budget.source')}</p>
      </div>

      <Dialog open={editing} onClose={() => setEditing(false)} title={t('budget.editTitle', { month: monthLabel(month) })}>
        {editing && b && <BudgetForm month={month} current={b.budget} suggested={b.projected_month_end} onDone={() => setEditing(false)} />}
      </Dialog>
    </>
  )
}

function BudgetForm({ month, current, suggested, onDone }: { month: string; current: number | null; suggested: number | null; onDone: () => void }) {
  const { t } = useTranslation()
  const lang = useLang()
  const save = useSetBudget()
  const [amount, setAmount] = useState(current === null ? '' : String(current))
  const [tried, setTried] = useState(false)
  const valid = Number(amount) > 0

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        setTried(true)
        if (!valid) return
        save.mutate({ month, amount: Number(amount) }, { onSuccess: onDone })
      }}
    >
      <Field id="budget-amount" label={t('budget.amount')} error={tried && !valid ? t('form.errors.positive') : undefined}>
        <Input id="budget-amount" type="number" inputMode="decimal" min="0" step="100" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={tried && !valid} />
      </Field>
      {suggested !== null && <p className="text-xs text-muted">{t('budget.suggested', { value: formatMoney(suggested, lang) })}</p>}
      <FormFeedback success={null} error={save.error} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>
          {t('form.cancel')}
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {t('form.save')}
        </Button>
      </div>
    </form>
  )
}

function Stat({ label, hint, loading, children }: { label: string; hint?: string; loading: boolean; children: ReactNode }) {
  return (
    <Card className="flex flex-col gap-1.5 p-5">
      <span className="text-sm font-medium text-muted">{label}</span>
      {loading ? <Skeleton className="h-8 w-28" /> : <span className="tabular text-2xl font-bold text-ink">{children}</span>}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </Card>
  )
}

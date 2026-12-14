import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useConsumptionDetail } from '@/api/hooks/analytics'
import type { ConsumptionDetail, Period } from '@/api/types'
import { ChartCard } from '@/components/common/ChartCard'
import { Money, Qty } from '@/components/common/Money'
import { VarianceBadge } from '@/components/common/VarianceBadge'
import { Button } from '@/components/ui/button'
import { canInvestigate, investigationLink } from '@/features/investigation/cases'
import { useLang } from '@/i18n'
import { formatDate, formatPct, formatQty, localized } from '@/lib/format'
import { cn } from '@/lib/utils'

const AXIS = { fontSize: 12, fill: 'var(--color-muted)' }

export function ConsumptionDetailCard({ ingredientId, period, onClose }: { ingredientId: number; period: Period; onClose: () => void }) {
  const { t } = useTranslation()
  const lang = useLang()
  const detail = useConsumptionDetail(ingredientId, period)
  const d = detail.data
  const ref = useRef<HTMLDivElement>(null)

  // Bring the details into view when a row further down the table is picked.
  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [ingredientId])

  return (
    <div ref={ref} className="scroll-mt-20">
    <ChartCard
      title={d ? localized(d.ingredient.name, lang) : t('consumption.details')}
      description={t('consumption.dailyBody')}
      query={detail}
      skeletonClassName="h-80"
      className="border-brand-600/40"
      action={
        <Button variant="ghost" size="icon" onClick={onClose} aria-label={t('consumption.close')}>
          <X className="size-5" aria-hidden />
        </Button>
      }
    >
      {d && (
        <div className="flex flex-col gap-6">
          <Summary detail={d} />
          {canInvestigate(d.summary) && (
            <Link to={investigationLink(ingredientId, d.period)} className="inline-flex min-h-11 items-center self-start rounded-lg bg-brand-800 px-4 text-sm font-semibold text-cream-50 hover:bg-brand-700">
              {t('investigation.open')}
            </Link>
          )}
          <div className="grid gap-6 xl:grid-cols-3">
            <div className="xl:col-span-2">
              <h3 className="mb-2 text-sm font-semibold text-ink">{t('consumption.dailyTitle')}</h3>
              <DailyChart detail={d} />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-ink">{t('consumption.weekdayTitle')}</h3>
              <WeekdayBars detail={d} />
            </div>
          </div>
        </div>
      )}
    </ChartCard>
    </div>
  )
}

function Summary({ detail }: { detail: ConsumptionDetail }) {
  const { t } = useTranslation()
  const lang = useLang()
  const s = detail.summary
  const unit = detail.ingredient.unit
  const items: [string, ReactNode][] = [
    [t('consumption.expected'), <Qty key="e" value={s.expected_qty} unit={unit} />],
    [t('consumption.actual'), <Qty key="a" value={s.actual_qty} unit={unit} />],
    [t('consumption.waste'), <Qty key="w" value={s.recorded_waste_qty} unit={unit} />],
    [
      t('consumption.variance'),
      <span key="v" className="tabular">
        {s.variance_pct === null ? '—' : formatPct(s.variance_pct, lang, { signed: true })} · <Money value={s.variance_cost} />
      </span>,
    ],
    [t('consumption.unexplained'), <Money key="u" value={s.unexplained_cost} className="text-danger" />],
  ]
  return (
    <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-muted">{label}</dt>
          <dd className="font-semibold text-ink">{value}</dd>
        </div>
      ))}
      <div>
        <dt className="text-xs text-muted">{t('consumption.status')}</dt>
        <dd>
          <VarianceBadge status={s.status} />
        </dd>
      </div>
    </dl>
  )
}

function DailyChart({ detail }: { detail: ConsumptionDetail }) {
  const { t } = useTranslation()
  const lang = useLang()
  const rtl = lang === 'ar'
  const unit = detail.ingredient.unit
  type Day = ConsumptionDetail['daily'][number]
  return (
    <div className="h-64 w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={detail.daily} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
          <CartesianGrid vertical={false} stroke="var(--color-line)" />
          <XAxis dataKey="date" reversed={rtl} tick={AXIS} tickLine={false} axisLine={{ stroke: 'var(--color-line)' }} tickFormatter={(v: string) => formatDate(v, lang)} minTickGap={24} />
          <YAxis orientation={rtl ? 'right' : 'left'} tick={AXIS} tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => formatQty(v, unit, lang)} />
          <Tooltip
            content={({ active, payload }) => {
              const p = payload?.[0]?.payload as Day | undefined
              if (!active || !p) return null
              return (
                <div dir={rtl ? 'rtl' : 'ltr'} className="rounded-[var(--radius-control)] border border-line bg-surface px-3 py-2 text-xs shadow-[var(--shadow-soft)]">
                  <div className="mb-1 font-semibold">{formatDate(p.date, lang, { weekday: 'long', day: 'numeric', month: 'short' })}</div>
                  <div className="tabular text-muted">{t('consumption.expected')}: {formatQty(p.expected_qty, unit, lang)}</div>
                  <div className="tabular text-brand-800">{t('consumption.actual')}: {formatQty(p.actual_qty, unit, lang)}</div>
                  <div className="tabular text-danger">{t('consumption.waste')}: {formatQty(p.waste_qty, unit, lang)}</div>
                  {p.variance_pct !== null && <div className="tabular font-semibold">{t('consumption.variance')}: {formatPct(p.variance_pct, lang, { signed: true })}</div>}
                </div>
              )
            }}
          />
          <Bar dataKey="waste_qty" fill="var(--color-danger)" fillOpacity={0.6} radius={[3, 3, 0, 0]} maxBarSize={14} />
          <Line dataKey="expected_qty" stroke="var(--color-muted)" strokeDasharray="5 4" strokeWidth={2} dot={false} />
          <Line dataKey="actual_qty" stroke="var(--color-brand-800)" strokeWidth={2} dot={false} />
        </ComposedChart>
      </ResponsiveContainer>
      <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted" dir={rtl ? 'rtl' : 'ltr'}>
        <Legend swatch="border-t-2 border-dashed border-muted" label={t('consumption.expected')} />
        <Legend swatch="border-t-2 border-brand-800" label={t('consumption.actual')} />
        <Legend swatch="h-2.5 bg-danger/60" label={t('consumption.waste')} />
      </div>
    </div>
  )
}

function Legend({ swatch, label }: { swatch: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn('inline-block w-4', swatch)} aria-hidden />
      {label}
    </span>
  )
}

function WeekdayBars({ detail }: { detail: ConsumptionDetail }) {
  const { t } = useTranslation()
  const lang = useLang()
  const max = Math.max(...detail.by_weekday.map((w) => Math.abs(w.avg_variance_pct)), 0.0001)
  const top = detail.by_weekday.reduce((a, b) => (b.avg_variance_pct > a.avg_variance_pct ? b : a), detail.by_weekday[0]!)
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2">
        {detail.by_weekday.map((w) => {
          const highlight = w.weekday === top.weekday
          return (
            <li key={w.weekday} className="flex items-center gap-3 text-sm">
              <span className={cn('w-20 shrink-0', highlight ? 'font-semibold text-ink' : 'text-muted')}>{localized(w.label, lang)}</span>
              <div className="h-2.5 flex-1 rounded-full bg-cream-100">
                <div
                  className={cn('h-2.5 rounded-full', highlight ? 'bg-danger' : 'bg-cream-600')}
                  style={{ inlineSize: `${(Math.abs(w.avg_variance_pct) / max) * 100}%` }}
                />
              </div>
              <span className={cn('tabular w-12 text-end', highlight ? 'font-semibold text-danger' : 'text-muted')}>
                {formatPct(w.avg_variance_pct, lang, { signed: true })}
              </span>
            </li>
          )
        })}
      </ul>
      <p className="text-xs text-muted">
        {t('consumption.highestDay', { day: localized(top.label, lang), value: formatPct(top.avg_variance_pct, lang, { signed: true }) })}
      </p>
    </div>
  )
}

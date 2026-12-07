import { useTranslation } from 'react-i18next'
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { WasteTrend } from '@/api/types'
import { useLang } from '@/i18n'
import { formatDate, formatMoney, formatPct } from '@/lib/format'

const AXIS = { fontSize: 12, fill: 'var(--color-muted)' }

type Point = WasteTrend['points'][number]

export function WasteTrendChart({ trend }: { trend: WasteTrend }) {
  const { t } = useTranslation()
  const lang = useLang()
  const rtl = lang === 'ar'
  const money = (v: number) => formatMoney(v, lang, { compact: true })

  return (
    <div className="h-64 w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={trend.points} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
          <CartesianGrid vertical={false} stroke="var(--color-line)" />
          <XAxis
            dataKey="date"
            reversed={rtl}
            tick={AXIS}
            tickLine={false}
            axisLine={{ stroke: 'var(--color-line)' }}
            tickFormatter={(d: string) => formatDate(d, lang)}
            minTickGap={24}
          />
          <YAxis yAxisId="cost" orientation={rtl ? 'right' : 'left'} tick={AXIS} tickLine={false} axisLine={false} width={64} tickFormatter={money} />
          <YAxis
            yAxisId="pct"
            orientation={rtl ? 'left' : 'right'}
            tick={AXIS}
            tickLine={false}
            axisLine={false}
            width={44}
            tickFormatter={(v: number) => formatPct(v, lang)}
          />
          <Tooltip
            cursor={{ fill: 'var(--color-cream-100)' }}
            content={({ active, payload }) => {
              const p = payload?.[0]?.payload as Point | undefined
              if (!active || !p) return null
              return (
                <div dir={rtl ? 'rtl' : 'ltr'} className="rounded-[var(--radius-control)] border border-line bg-surface px-3 py-2 text-xs shadow-[var(--shadow-soft)]">
                  <div className="mb-1 font-semibold text-ink">{formatDate(p.date, lang, { weekday: 'short', day: 'numeric', month: 'short' })}</div>
                  <div className="tabular text-danger">
                    {t('dashboard.wasteCost')}: {formatMoney(p.waste_cost, lang)}
                  </div>
                  <div className="tabular text-brand-800">
                    {formatPct(p.waste_pct_of_sales, lang)} {t('dashboard.pctOfSales')}
                  </div>
                </div>
              )
            }}
          />
          <Bar yAxisId="cost" dataKey="waste_cost" fill="var(--color-danger)" fillOpacity={0.75} radius={[4, 4, 0, 0]} maxBarSize={28} />
          <Line yAxisId="pct" dataKey="waste_pct_of_sales" stroke="var(--color-brand-800)" strokeWidth={2} dot={false} type="monotone" />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

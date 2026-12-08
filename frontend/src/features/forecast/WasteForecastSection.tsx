import { useTranslation } from 'react-i18next'
import { Bar, BarChart, CartesianGrid, ErrorBar, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useWasteForecast } from '@/api/hooks/operations'
import { ChartCard } from '@/components/common/ChartCard'
import { Money, Qty } from '@/components/common/Money'
import { Badge } from '@/components/ui/badge'
import { useLang } from '@/i18n'
import { formatDate, formatMoney, formatNumber, localized } from '@/lib/format'

const AXIS = { fontSize: 12, fill: 'var(--color-muted)' }

/** Expected waste cost for the coming days and ingredients that may run out (FE-5.7). */
export function WasteForecastSection() {
  const { t } = useTranslation()
  const lang = useLang()
  const rtl = lang === 'ar'
  const forecast = useWasteForecast(7)
  const f = forecast.data
  const data = (f?.days ?? []).map((d) => ({ ...d, range: [d.expected_waste_cost - d.low, d.high - d.expected_waste_cost] }))

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <ChartCard title={t('forecast.wasteTitle')} description={t('forecast.wasteBody')} query={forecast} isEmpty={!f?.days.length} skeletonClassName="h-64" className="min-w-0">
        {f && (
          <>
            <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
              <Money value={f.total_expected} className="text-2xl font-bold text-danger" />
              <span className="text-sm text-muted">
                {t('forecast.wasteVsLast', { value: formatMoney(f.previous_actual, lang) })}
              </span>
            </div>
            <div className="h-56 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
                  <CartesianGrid vertical={false} stroke="var(--color-line)" />
                  <XAxis dataKey="date" reversed={rtl} tick={AXIS} tickLine={false} axisLine={{ stroke: 'var(--color-line)' }} tickFormatter={(d: string) => formatDate(d, lang, { weekday: 'short' })} />
                  <YAxis orientation={rtl ? 'right' : 'left'} tick={AXIS} tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => formatMoney(v, lang, { compact: true })} />
                  <Tooltip
                    cursor={{ fill: 'var(--color-cream-100)' }}
                    content={({ active, payload }) => {
                      const p = payload?.[0]?.payload as (typeof data)[number] | undefined
                      if (!active || !p) return null
                      return (
                        <div dir={rtl ? 'rtl' : 'ltr'} className="rounded-[var(--radius-control)] border border-line bg-surface px-3 py-2 text-xs shadow-[var(--shadow-soft)]">
                          <div className="mb-1 font-semibold">{formatDate(p.date, lang, { weekday: 'long', day: 'numeric', month: 'short' })}</div>
                          <div className="tabular text-danger">{formatMoney(p.expected_waste_cost, lang)}</div>
                          <div className="tabular text-muted">
                            {formatMoney(p.low, lang)} – {formatMoney(p.high, lang)}
                          </div>
                        </div>
                      )
                    }}
                  />
                  <Bar dataKey="expected_waste_cost" fill="var(--color-danger)" fillOpacity={0.7} radius={[4, 4, 0, 0]} maxBarSize={36}>
                    <ErrorBar dataKey="range" stroke="var(--color-muted)" width={6} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-2 text-xs text-muted">{t('forecast.wasteModel')}</p>
          </>
        )}
      </ChartCard>

      <ChartCard title={t('forecast.stockoutTitle')} description={t('forecast.stockoutBody')} query={forecast} isEmpty={!f?.stockout_risk.length} skeletonClassName="h-64" className="min-w-0">
        <ul className="divide-y divide-line">
          {(f?.stockout_risk ?? []).slice(0, 10).map((r) => {
            const urgent = r.days_of_cover <= r.lead_time_days
            return (
              <li key={r.ingredient.id} className="flex flex-col gap-1.5 py-2.5 text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-medium">{localized(r.ingredient.name, lang)}</span>
                  <span className="shrink-0 text-xs text-muted">
                    {t('forecast.onHand')} <Qty value={r.on_hand} unit={r.ingredient.unit} />
                  </span>
                </div>
                {r.used_by.length > 0 && <span className="text-xs text-muted">{r.used_by.map((m) => localized(m.name, lang)).join(lang === 'ar' ? '، ' : ', ')}</span>}
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone={urgent ? 'danger' : 'warning'}>
                    {t('forecast.cover', { days: formatNumber(r.days_of_cover, lang, 1) })} · {formatDate(r.runs_out_on, lang, { weekday: 'short' })}
                  </Badge>
                  {urgent && <Badge tone="danger">{t('forecast.orderNow')}</Badge>}
                </div>
              </li>
            )
          })}
        </ul>
      </ChartCard>
    </div>
  )
}

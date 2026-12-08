import { useTranslation } from 'react-i18next'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { ForecastAccuracy } from '@/api/types'
import { useLang } from '@/i18n'
import { formatDate, formatNumber } from '@/lib/format'

const AXIS = { fontSize: 12, fill: 'var(--color-muted)' }

export function AccuracyChart({ data }: { data: ForecastAccuracy }) {
  const { t } = useTranslation()
  const lang = useLang()
  const rtl = lang === 'ar'

  return (
    <div className="h-64 w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data.points} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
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
          <YAxis orientation={rtl ? 'right' : 'left'} tick={AXIS} tickLine={false} axisLine={false} width={44} tickFormatter={(v: number) => formatNumber(v, lang, 0)} />
          <Tooltip
            labelFormatter={(d) => formatDate(String(d), lang, { weekday: 'short', day: 'numeric', month: 'short' })}
            formatter={(v) => formatNumber(Number(v), lang, 0)}
            contentStyle={{ borderRadius: 8, borderColor: 'var(--color-line)', fontSize: 12, direction: rtl ? 'rtl' : 'ltr' }}
          />
          <Legend verticalAlign="top" height={28} iconType="plainline" wrapperStyle={{ fontSize: 12, direction: rtl ? 'rtl' : 'ltr' }} />
          <Line name={t('forecast.predictedLine')} dataKey="predicted" stroke="var(--color-info)" strokeWidth={2} strokeDasharray="5 4" dot={false} type="monotone" />
          <Line name={t('forecast.actualLine')} dataKey="actual" stroke="var(--color-brand-600)" strokeWidth={2} dot={{ r: 2 }} type="monotone" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

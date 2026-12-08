import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { AdvisorData } from '@/api/types'
import { useLang } from '@/i18n'
import { formatMoney, formatNumber, localized } from '@/lib/format'

const AXIS = { fontSize: 11, fill: 'var(--color-muted)' }
const SERIES = ['var(--color-brand-600)', 'var(--color-cream-600)', 'var(--color-info)']

type Data = NonNullable<AdvisorData>

/** The table or chart the advisor attaches to an answer, built from its rows. */
export function DataBlock({ data }: { data: Data }) {
  const lang = useLang()
  const rtl = lang === 'ar'
  const [category, ...values] = data.columns
  const fmt = (v: string | number, unit: string | null) =>
    typeof v === 'string' ? v : unit === '₪' ? formatMoney(v, lang) : unit ? `${formatNumber(v, lang)} ${unit}` : formatNumber(v, lang)

  return (
    <figure className="mt-3 rounded-[var(--radius-control)] border border-line bg-surface p-3">
      <figcaption className="mb-2 text-sm font-semibold text-ink">{localized(data.title, lang)}</figcaption>
      {data.kind !== 'table' && category && values.length > 0 ? (
        <div className="h-56 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            {data.kind === 'bar' ? (
              <BarChart data={data.rows} layout="vertical" margin={{ top: 4, right: 8, bottom: 0, left: 8 }}>
                <CartesianGrid horizontal={false} stroke="var(--color-line)" />
                <XAxis type="number" reversed={rtl} tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(v: number) => fmt(v, values[0]?.unit ?? null)} />
                <YAxis type="category" dataKey={category.key} orientation={rtl ? 'right' : 'left'} tick={AXIS} tickLine={false} axisLine={false} width={96} />
                <Tooltip formatter={(v, name) => [fmt(Number(v), values.find((c) => localized(c.label, lang) === name)?.unit ?? null), name]} contentStyle={{ fontSize: 12, borderRadius: 8, direction: rtl ? 'rtl' : 'ltr' }} />
                {values.length > 1 && <Legend wrapperStyle={{ fontSize: 12, direction: rtl ? 'rtl' : 'ltr' }} />}
                {values.map((c, i) => (
                  <Bar key={c.key} dataKey={c.key} name={localized(c.label, lang)} fill={SERIES[i % SERIES.length]} radius={4} maxBarSize={16} />
                ))}
              </BarChart>
            ) : (
              <LineChart data={data.rows} margin={{ top: 4, right: 8, bottom: 0, left: 8 }}>
                <CartesianGrid vertical={false} stroke="var(--color-line)" />
                <XAxis dataKey={category.key} reversed={rtl} tick={AXIS} tickLine={false} />
                <YAxis orientation={rtl ? 'right' : 'left'} tick={AXIS} tickLine={false} axisLine={false} width={56} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, direction: rtl ? 'rtl' : 'ltr' }} />
                {values.map((c, i) => (
                  <Line key={c.key} dataKey={c.key} name={localized(c.label, lang)} stroke={SERIES[i % SERIES.length]} strokeWidth={2} dot={false} />
                ))}
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-muted">
              <tr className="border-b border-line">
                {data.columns.map((c, i) => (
                  <th key={c.key} className={i === 0 ? 'py-1.5 pe-3 text-start font-medium' : 'px-2 py-1.5 text-end font-medium'}>
                    {localized(c.label, lang)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular">
              {data.rows.map((row, r) => (
                <tr key={r} className="border-b border-line last:border-0">
                  {data.columns.map((c, i) => (
                    <td key={c.key} className={i === 0 ? 'py-1.5 pe-3 font-medium text-ink' : 'px-2 py-1.5 text-end'}>
                      <bdi>{row[c.key] === undefined ? '—' : fmt(row[c.key] as string | number, c.unit)}</bdi>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </figure>
  )
}

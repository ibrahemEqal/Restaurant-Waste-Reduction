import { Activity, Database, Gauge, TrendingUp, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { AdvisorSource } from '@/api/types'
import { useLang } from '@/i18n'
import { formatDate, localized } from '@/lib/format'

const ICON = { metric: Gauge, query: Database, anomaly: TriangleAlert, forecast: TrendingUp } as const

/** Where each number in an answer came from, and for which period. */
export function SourceChips({ sources }: { sources: AdvisorSource[] }) {
  const { t } = useTranslation()
  const lang = useLang()
  if (sources.length === 0) return <p className="mt-2 text-xs text-muted">{t('advisor.noSources')}</p>

  return (
    <div className="mt-3 flex flex-col gap-1.5">
      <span className="flex items-center gap-1 text-xs font-semibold text-muted">
        <Activity className="size-3.5" aria-hidden />
        {t('advisor.sources')}
      </span>
      <ul className="flex flex-wrap gap-1.5">
        {sources.map((s, i) => {
          const Icon = ICON[s.kind]
          const period = s.period
            ? s.period.from === s.period.to
              ? formatDate(s.period.from, lang)
              : `${formatDate(s.period.from, lang)} – ${formatDate(s.period.to, lang)}`
            : t('advisor.noPeriod')
          return (
            <li key={i} className="max-w-full">
              <details className="group rounded-[var(--radius-control)] border border-brand-100 bg-brand-50 text-xs text-brand-800">
                <summary className="flex cursor-pointer list-none items-center gap-1.5 px-2 py-1 [&::-webkit-details-marker]:hidden">
                  <Icon className="size-3.5 shrink-0" aria-hidden />
                  <span className="font-medium">{localized(s.label, lang)}</span>
                  <span className="tabular text-brand-700/80">· {period}</span>
                  {s.sql && <span className="ms-1 text-brand-600 underline-offset-2 group-open:underline">{t('advisor.showSql')}</span>}
                </summary>
                {s.sql && (
                  <pre dir="ltr" className="max-w-[min(36rem,80vw)] overflow-x-auto whitespace-pre-wrap border-t border-brand-100 px-2 py-1.5 text-start font-mono text-[11px] text-ink">
                    {s.sql}
                  </pre>
                )}
              </details>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

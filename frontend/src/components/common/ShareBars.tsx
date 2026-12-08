import type { ReactNode } from 'react'
import { useLang } from '@/i18n'
import { formatPct } from '@/lib/format'

export type ShareBarRow = { key: string; label: string; share: number; value: ReactNode; detail?: ReactNode }

/** Ranked horizontal bars that grow from the inline-start side in both directions. Labels carry the meaning, not color. */
export function ShareBars({ rows, barClassName = 'bg-brand-800' }: { rows: ShareBarRow[]; barClassName?: string }) {
  const lang = useLang()
  const max = Math.max(...rows.map((r) => r.share), 0.0001)
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((row) => (
        <li key={row.key} className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-medium text-ink">{row.label}</span>
            <span className="flex shrink-0 items-baseline gap-2">
              {row.value}
              <span className="tabular w-10 text-end text-xs text-muted">{formatPct(row.share, lang)}</span>
            </span>
          </div>
          <div className="h-2 rounded-full bg-cream-100">
            <div className={`h-2 rounded-full ${barClassName}`} style={{ inlineSize: `${(row.share / max) * 100}%` }} />
          </div>
          {row.detail && <div className="text-xs text-muted">{row.detail}</div>}
        </li>
      ))}
    </ul>
  )
}

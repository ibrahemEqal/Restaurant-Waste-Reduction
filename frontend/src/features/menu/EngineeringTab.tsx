import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMenuInsights } from '@/api/hooks/catalog'
import type { MenuInsight } from '@/api/types'
import { ChartCard } from '@/components/common/ChartCard'
import { Money } from '@/components/common/Money'
import { PeriodPicker } from '@/components/common/PeriodPicker'
import { Badge } from '@/components/ui/badge'
import { useLang } from '@/i18n'
import { formatNumber, formatPct, localized } from '@/lib/format'
import { usePeriod } from '@/lib/period'
import { cn } from '@/lib/utils'

type Quadrant = MenuInsight['quadrant']
const QUADRANTS: Quadrant[] = ['star', 'plowhorse', 'puzzle', 'dog']
const TONE: Record<Quadrant, 'success' | 'warning' | 'info' | 'danger'> = { star: 'success', plowhorse: 'warning', puzzle: 'info', dog: 'danger' }

export function QuadrantBadge({ quadrant }: { quadrant: Quadrant }) {
  const { t } = useTranslation()
  return <Badge tone={TONE[quadrant]}>{t(`menu.quadrant.${quadrant}`)}</Badge>
}

export function EngineeringTab() {
  const { t } = useTranslation()
  const lang = useLang()
  const { preset, period, setPreset } = usePeriod()
  const insights = useMenuInsights(period)
  const [filter, setFilter] = useState<Quadrant | null>(null)
  const items = useMemo(() => insights.data?.items ?? [], [insights.data])
  const rows = filter ? items.filter((i) => i.quadrant === filter) : items

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">{t('menu.engineeringIntro')}</p>
        <PeriodPicker value={preset} onChange={setPreset} />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" role="group" aria-label={t('menu.quadrants')}>
        {QUADRANTS.map((q) => {
          const group = items.filter((i) => i.quadrant === q)
          const margin = group.reduce((s, i) => s + i.contribution_margin, 0)
          const active = filter === q
          return (
            <button
              key={q}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(active ? null : q)}
              className={cn(
                'flex flex-col gap-1 rounded-[var(--radius-card)] border bg-surface p-4 text-start shadow-[var(--shadow-soft)] transition-colors',
                active ? 'border-brand-800 ring-2 ring-brand-800/20' : 'border-line hover:border-brand-600',
              )}
            >
              <QuadrantBadge quadrant={q} />
              <span className="tabular text-2xl font-bold">{formatNumber(group.length, lang, 0)}</span>
              <span className="text-xs text-muted">{t(`menu.quadrantHint.${q}`)}</span>
              <span className="text-xs text-muted">
                {t('menu.margin')}: <Money value={margin} compact className="text-ink" />
              </span>
            </button>
          )
        })}
      </div>

      <ChartCard
        title={filter ? t(`menu.quadrant.${filter}`) : t('menu.allItems')}
        description={t('menu.marginNote')}
        query={insights}
        isEmpty={rows.length === 0}
        skeletonClassName="h-72"
      >
        <div className="-mx-5 overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-xs text-muted">
              <tr className="border-b border-line">
                <th scope="col" className="px-5 py-2 text-start font-medium">{t('menu.item')}</th>
                <th scope="col" className="px-3 py-2 text-start font-medium">{t('menu.class')}</th>
                <th scope="col" className="px-3 py-2 text-end font-medium">{t('menu.unitsSold')}</th>
                <th scope="col" className="px-3 py-2 text-end font-medium">{t('menu.revenue')}</th>
                <th scope="col" className="px-3 py-2 text-end font-medium">{t('menu.foodCostPct')}</th>
                <th scope="col" className="px-3 py-2 text-end font-medium">{t('menu.waste')}</th>
                <th scope="col" className="px-5 py-2 text-end font-medium">{t('menu.margin')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.menu_item.id} className="border-b border-line/60 align-top last:border-0">
                  <td className="px-5 py-2.5">
                    <div className="font-medium">{localized(r.menu_item.name, lang)}</div>
                    <div className="mt-0.5 max-w-md text-xs text-muted">{localized(r.note, lang)}</div>
                  </td>
                  <td className="px-3 py-2.5">
                    <QuadrantBadge quadrant={r.quadrant} />
                  </td>
                  <td className="tabular px-3 py-2.5 text-end">{formatNumber(r.units_sold, lang, 0)}</td>
                  <td className="px-3 py-2.5 text-end">
                    <Money value={r.revenue} compact />
                  </td>
                  <td className="tabular px-3 py-2.5 text-end">{formatPct(r.food_cost_pct, lang)}</td>
                  <td className="px-3 py-2.5 text-end text-danger">
                    <Money value={r.waste_cost} />
                  </td>
                  <td className="px-5 py-2.5 text-end font-semibold">
                    <Money value={r.contribution_margin} compact />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>
    </div>
  )
}

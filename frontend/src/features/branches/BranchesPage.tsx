import { Info, Trophy } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useBranchComparison, useSelectBranch } from '@/api/hooks/organization'
import { useSession } from '@/api/session'
import { Money } from '@/components/common/Money'
import { PageHeader } from '@/components/common/PageHeader'
import { PeriodPicker } from '@/components/common/PeriodPicker'
import { EmptyState, ErrorState } from '@/components/common/States'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useLang } from '@/i18n'
import { formatNumber, formatPct, localized } from '@/lib/format'
import { usePeriod } from '@/lib/period'
import { cn } from '@/lib/utils'

/** Branches ranked by waste %, with food cost % and sales next to it (FE-7.1). */
export function BranchesPage() {
  const { t } = useTranslation()
  const lang = useLang()
  const { preset, period, setPreset } = usePeriod()
  const data = useBranchComparison(period)
  const { branchId } = useSession()
  const select = useSelectBranch()
  const rows = data.data?.rows ?? []
  const worstWaste = Math.max(...rows.map((r) => r.waste_pct), 0)

  return (
    <>
      <PageHeader title={t('nav.branches')} description={t('branches.description')} actions={<PeriodPicker value={preset} onChange={setPreset} />} />
      {data.isPending ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-32 w-full" />
          ))}
        </div>
      ) : data.isError ? (
        <ErrorState error={data.error} onRetry={() => void data.refetch()} />
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState />
        </Card>
      ) : (
        <ol className="flex flex-col gap-3">
          {rows.map((r) => {
            const metrics = [
              { key: 'wastePct', value: formatPct(r.waste_pct, lang), bad: r.waste_pct === worstWaste && rows.length > 1 },
              { key: 'foodCostPct', value: formatPct(r.food_cost_pct, lang), bad: false },
              { key: 'wasteCost', value: <Money value={r.waste_cost} />, bad: false },
              { key: 'wastePerMeal', value: <Money value={r.waste_per_meal} />, bad: false },
              { key: 'sales', value: <Money value={r.sales_total} compact />, bad: false },
              { key: 'meals', value: formatNumber(r.meals_sold, lang), bad: false },
            ] as const
            return (
              <li key={r.branch.id}>
                <Card className={cn('flex flex-col gap-4 p-5', r.rank === 1 && 'border-success/40')}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className={cn('flex size-9 items-center justify-center rounded-full text-sm font-bold', r.rank === 1 ? 'bg-success/15 text-success' : 'bg-cream-100 text-muted')}>
                        {r.rank === 1 ? <Trophy className="size-4" aria-label={t('branches.rank', { rank: 1 })} /> : <span aria-label={t('branches.rank', { rank: r.rank })}>{r.rank}</span>}
                      </span>
                      <div>
                        <h2 className="font-semibold text-ink">{localized(r.branch.name, lang)}</h2>
                        <p className="text-xs text-muted">{localized(r.branch.city, lang)}</p>
                      </div>
                      {r.branch.is_demo && <Badge tone="warning">{t('branches.demo')}</Badge>}
                    </div>
                    <Button size="sm" variant={branchId === r.branch.id ? 'primary' : 'secondary'} onClick={() => select(r.branch.id)} disabled={branchId === r.branch.id}>
                      {branchId === r.branch.id ? t('branches.viewing') : t('branches.view')}
                    </Button>
                  </div>
                  <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
                    {metrics.map((m) => (
                      <div key={m.key}>
                        <dt className="text-xs text-muted">{t(`branches.${m.key}`)}</dt>
                        <dd className={cn('tabular font-semibold', m.bad ? 'text-danger' : 'text-ink')}>{m.value}</dd>
                      </div>
                    ))}
                  </dl>
                </Card>
              </li>
            )
          })}
        </ol>
      )}
      {rows.some((r) => r.branch.is_demo) && (
        <p className="mt-5 flex gap-2 rounded-[var(--radius-control)] bg-cream-100 p-3 text-xs text-ink">
          <Info className="mt-0.5 size-3.5 shrink-0 text-cream-600" aria-hidden />
          {t('branches.demoNote')}
        </p>
      )}
    </>
  )
}

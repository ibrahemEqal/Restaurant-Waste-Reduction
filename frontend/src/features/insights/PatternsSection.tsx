import { useTranslation } from 'react-i18next'
import { useWasteBreakdown } from '@/api/hooks/analytics'
import { ChartCard } from '@/components/common/ChartCard'
import { Money } from '@/components/common/Money'
import { ShareBars } from '@/components/common/ShareBars'
import { useLang } from '@/i18n'
import { formatNumber, localized } from '@/lib/format'
import { usePeriod } from '@/lib/period'

/** Waste by shift and by stage (FE-5.7). About processes, never about people. */
export function PatternsSection() {
  const { t } = useTranslation()
  const lang = useLang()
  const { period } = usePeriod()
  const byShift = useWasteBreakdown(period, 'shift')
  const byStage = useWasteBreakdown(period, 'stage')
  const rows = (data: typeof byShift.data) =>
    (data?.rows ?? []).map((r) => ({
      key: r.key,
      label: localized(r.label, lang),
      share: r.share,
      value: <Money value={r.cost} className="font-semibold" />,
      detail: t('insights.entries', { count: r.count ?? 0, n: formatNumber(r.count ?? 0, lang, 0) }),
    }))
  const top = byShift.data?.rows.reduce((a, b) => (b.cost > a.cost ? b : a), byShift.data.rows[0]!)

  return (
    <section aria-labelledby="patterns-title" className="mt-8 flex flex-col gap-4">
      <div>
        <h2 id="patterns-title" className="text-xl font-semibold">
          {t('insights.patternsTitle')}
        </h2>
        <p className="mt-1 text-sm text-muted">{t('insights.patternsBody')}</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard
          title={t('insights.byShift')}
          description={top ? t('insights.topShift', { shift: localized(top.label, lang) }) : undefined}
          query={byShift}
          isEmpty={!byShift.data?.rows.length}
          skeletonClassName="h-40"
        >
          <ShareBars rows={rows(byShift.data)} barClassName="bg-chart-2" />
        </ChartCard>
        <ChartCard title={t('insights.byStage')} query={byStage} isEmpty={!byStage.data?.rows.length} skeletonClassName="h-40">
          <ShareBars rows={rows(byStage.data)} />
        </ChartCard>
      </div>
    </section>
  )
}

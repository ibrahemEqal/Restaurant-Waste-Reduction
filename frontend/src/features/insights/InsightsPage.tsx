import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useOverview } from '@/api/hooks/analytics'
import { useAnomalies, useRecommendations } from '@/api/hooks/insights'
import type { AnomalyStatus, RecommendationStatus } from '@/api/types'
import { Money } from '@/components/common/Money'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState } from '@/components/common/States'
import { StatusTabs } from '@/components/common/StatusTabs'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { usePeriod } from '@/lib/period'
import { PatternsSection } from './PatternsSection'
import { AnomalyCard } from './AnomalyCard'
import { RecommendationCard } from './RecommendationCard'

const ANOMALY_STATUSES: AnomalyStatus[] = ['open', 'acknowledged', 'resolved']
const REC_STATUSES: RecommendationStatus[] = ['pending', 'accepted', 'applied', 'rejected']

export function InsightsPage() {
  const { t } = useTranslation()
  const anomalies = useAnomalies()
  const recs = useRecommendations()
  const { period } = usePeriod()
  const overview = useOverview(period)
  const [anomalyStatus, setAnomalyStatus] = useState<AnomalyStatus>('open')
  const [recStatus, setRecStatus] = useState<RecommendationStatus>('pending')

  const anomalyItems = anomalies.data?.items ?? []
  const recItems = recs.data?.items ?? []
  const shownAnomalies = anomalyItems.filter((a) => a.status === anomalyStatus)
  const shownRecs = recItems.filter((r) => r.status === recStatus)

  return (
    <>
      <PageHeader title={t('nav.insights')} description={t('insights.description')} />
      <div className="grid gap-8 xl:grid-cols-5">
        <section className="flex min-w-0 flex-col gap-4 xl:col-span-3" aria-labelledby="anomalies-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="anomalies-title" className="text-xl font-semibold text-ink">
              {t('insights.anomaliesTitle')}
            </h2>
            <StatusTabs
              label={t('insights.anomaliesTitle')}
              value={anomalyStatus}
              onChange={setAnomalyStatus}
              options={ANOMALY_STATUSES.map((s) => ({ value: s, label: t(`anomalyStatus.${s}`), count: anomalyItems.filter((a) => a.status === s).length }))}
            />
          </div>
          {anomalies.isPending ? (
            <Skeleton className="h-72 w-full" />
          ) : anomalies.isError ? (
            <ErrorState error={anomalies.error} onRetry={() => void anomalies.refetch()} />
          ) : shownAnomalies.length === 0 ? (
            <Card>
              <EmptyState message={t('insights.noAnomalies')} />
            </Card>
          ) : (
            shownAnomalies.map((a) => <AnomalyCard key={a.id} anomaly={a} />)
          )}
        </section>

        <section className="flex min-w-0 flex-col gap-4 xl:col-span-2" aria-labelledby="recs-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="recs-title" className="text-xl font-semibold text-ink">
              {t('insights.recommendationsTitle')}
            </h2>
            <StatusTabs
              label={t('insights.recommendationsTitle')}
              value={recStatus}
              onChange={setRecStatus}
              options={REC_STATUSES.map((s) => ({ value: s, label: t(`recStatus.${s}`), count: recItems.filter((r) => r.status === s).length }))}
            />
          </div>

          <Card className="grid grid-cols-2 gap-4 bg-brand-800 p-5 text-cream-50">
            <div>
              <div className="text-xs text-cream-300">{t('insights.realizedTotal')}</div>
              {overview.data ? (
                <Money value={overview.data.kpis.realized_savings.value} className="text-2xl font-bold text-cream-500" />
              ) : (
                <Skeleton className="h-7 w-20 bg-brand-700" />
              )}
            </div>
            <div>
              <div className="text-xs text-cream-300">{t('insights.estimatedTotal')}</div>
              {overview.data ? (
                <Money value={overview.data.kpis.estimated_savings.value} className="text-2xl font-bold text-cream-50" />
              ) : (
                <Skeleton className="h-7 w-20 bg-brand-700" />
              )}
            </div>
            <p className="col-span-2 text-xs text-cream-300">{t('insights.feedbackLoop')}</p>
          </Card>

          {recs.isPending ? (
            <Skeleton className="h-56 w-full" />
          ) : recs.isError ? (
            <ErrorState error={recs.error} onRetry={() => void recs.refetch()} />
          ) : shownRecs.length === 0 ? (
            <Card>
              <EmptyState message={t('insights.noRecs')} />
            </Card>
          ) : (
            shownRecs.map((r) => <RecommendationCard key={r.id} rec={r} />)
          )}
        </section>
      </div>
      <PatternsSection />
    </>
  )
}

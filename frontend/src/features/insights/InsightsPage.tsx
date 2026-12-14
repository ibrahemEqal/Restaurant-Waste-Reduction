import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useSearchParams } from 'react-router'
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
import { cn } from '@/lib/utils'
import { PatternsSection } from './PatternsSection'
import { AnomalyCard } from './AnomalyCard'
import { RecommendationCard } from './RecommendationCard'

const views = ['recommendations', 'followUp', 'anomalies', 'patterns'] as const
const contexts = { recommendations: 'act', followUp: 'results', anomalies: 'understand', patterns: 'understand' } as const
const anomalyStatuses: AnomalyStatus[] = ['open', 'acknowledged', 'resolved']
const followupStatuses: RecommendationStatus[] = ['accepted', 'applied', 'rejected']

export function InsightsPage() {
  const { t } = useTranslation()
  const [params] = useSearchParams()
  const { hash } = useLocation()
  const linkedRec = /^#rec-(\d+)$/.exec(hash)?.[1]
  const view = linkedRec ? 'recommendations' : views.find((item) => item === params.get('view')) ??
    (params.get('section') === 'results' ? 'followUp' : params.get('section') === 'understand' ? 'anomalies' : 'recommendations')

  return (
    <div className="max-w-4xl">
      <PageHeader title={t(`focused.insightsView.${view}`)} />
      <nav aria-label={t('focused.insights')} className="mb-5 flex flex-wrap gap-2">
        {views.map((item) => (
          <Link to={`/insights?section=${contexts[item]}&view=${item}`} key={item} aria-current={item === view ? 'page' : undefined}
            className={cn('inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold',
              item === view ? 'bg-brand-800 text-cream-50' : 'bg-surface text-brand-800 hover:bg-brand-50')}>
            {t(`focused.insightsView.${item}`)}
          </Link>
        ))}
      </nav>
      {view === 'patterns' ? <PatternsSection /> : view === 'anomalies' ? <Anomalies /> :
        <Recommendations key={`${view}/${linkedRec ?? ''}`} followUp={view === 'followUp'} linkedRec={linkedRec} />}
    </div>
  )
}

function Recommendations({ followUp, linkedRec }: { followUp: boolean; linkedRec?: string }) {
  const { t } = useTranslation()
  const recs = useRecommendations()
  const [status, setStatus] = useState<RecommendationStatus>('accepted')
  const [showAll, setShowAll] = useState(false)
  const items = recs.data?.items ?? []
  const pending = items.filter((item) => item.status === 'pending')
  const linked = items.find((item) => String(item.id) === linkedRec)
  const shown = linkedRec ? (linked ? [linked] : []) :
    followUp ? items.filter((item) => item.status === status) : showAll ? pending : pending.slice(0, 1)

  return (
    <div className="grid gap-4">
      {followUp && (
        <>
          <Savings />
          <StatusTabs label={t('focused.insightsView.followUp')} value={status} onChange={setStatus}
            options={followupStatuses.map((item) => ({ value: item, label: t(`recStatus.${item}`) }))} />
        </>
      )}
      {!followUp && !linkedRec && !showAll && pending.length > 0 && (
        <p className="text-sm font-semibold text-brand-800">{t('focused.firstRecommendation')}</p>
      )}
      {recs.isPending ? <Skeleton className="h-48" role="status" aria-label={t('common.loading')} /> :
        recs.isError ? <ErrorState error={recs.error} onRetry={() => void recs.refetch()} /> :
          shown.length === 0 ? <Card><EmptyState message={t(linkedRec ? 'focused.missingRecommendation' : 'insights.noRecs')} /></Card> :
            shown.map((item) => <RecommendationCard key={item.id} rec={item} />)}
      {!followUp && !linkedRec && pending.length > 1 && (
        <button className="min-h-11 justify-self-start rounded-lg border border-line bg-surface px-4 text-sm font-semibold text-brand-800 hover:bg-brand-50"
          type="button" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
          {t(showAll ? 'focused.showOne' : 'focused.showAll', { count: pending.length })}
        </button>
      )}
      {linkedRec && <Link to="/insights?section=act" className="min-h-11 text-sm font-semibold text-brand-800 underline">{t('focused.insightsView.recommendations')}</Link>}
    </div>
  )
}

function Savings() {
  const { t } = useTranslation()
  const { period } = usePeriod()
  const overview = useOverview(period)
  if (overview.isError) return <ErrorState error={overview.error} onRetry={() => void overview.refetch()} />
  return (
    <Card className="grid gap-3 p-4 sm:grid-cols-2">
      {(['realized', 'estimated'] as const).map((type) => (
        <div key={type} className="grid gap-1">
          <span className="text-sm text-muted">{t(`insights.${type}Total`)}</span>
          {overview.data ? <Money value={overview.data.kpis[`${type}_savings`].value} className="text-xl font-bold" /> :
            <Skeleton className="h-7 w-20" />}
        </div>
      ))}
      <p className="text-xs text-muted sm:col-span-2">{t('insights.feedbackLoop')}</p>
    </Card>
  )
}

function Anomalies() {
  const { t } = useTranslation()
  const anomalies = useAnomalies()
  const [status, setStatus] = useState<AnomalyStatus>('open')
  const items = (anomalies.data?.items ?? []).filter((item) => item.status === status)
  return (
    <div className="grid gap-4">
      <StatusTabs label={t('focused.insightsView.anomalies')} value={status} onChange={setStatus}
        options={anomalyStatuses.map((item) => ({ value: item, label: t(`anomalyStatus.${item}`) }))} />
      {anomalies.isPending ? <Skeleton className="h-48" role="status" aria-label={t('common.loading')} /> :
        anomalies.isError ? <ErrorState error={anomalies.error} onRetry={() => void anomalies.refetch()} /> :
          items.length === 0 ? <Card><EmptyState message={t('insights.noAnomalies')} /></Card> :
            items.map((item) => <AnomalyCard key={item.id} anomaly={item} />)}
    </div>
  )
}

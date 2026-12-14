import { CheckCircle2, Gauge } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ApiClientError } from '@/api/client'
import { useMeasureRecommendation, useUpdateRecommendation } from '@/api/hooks/insights'
import type { Recommendation } from '@/api/types'
import { Money } from '@/components/common/Money'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useLang } from '@/i18n'
import { formatDate, formatMoney, formatPct, localized } from '@/lib/format'
import { cn } from '@/lib/utils'

const STATUS_TONE = { pending: 'warning', accepted: 'info', rejected: 'neutral', applied: 'success' } as const

export function RecommendationCard({ rec }: { rec: Recommendation }) {
  const { t } = useTranslation()
  const lang = useLang()
  const update = useUpdateRecommendation()
  const measure = useMeasureRecommendation()
  const busy = update.isPending || measure.isPending
  const error = update.error ?? measure.error
  const set = (status: 'accepted' | 'rejected' | 'applied') => update.mutate({ id: rec.id, status })

  return (
    <Card id={`rec-${rec.id}`} className={cn('flex scroll-mt-24 flex-col gap-3 p-5 target:ring-2 target:ring-brand-600', rec.status === 'rejected' && 'opacity-70')}>
      {rec.status !== 'pending' && <Badge tone={STATUS_TONE[rec.status]} className="self-start">{t(`recStatus.${rec.status}`)}</Badge>}
      <div>
        <h3 className="text-xl font-bold leading-snug text-brand-950">{localized(rec.title, lang)}</h3>
        <p className="mt-1 text-sm text-muted">{localized(rec.body, lang)}</p>
      </div>

      <div className="flex items-baseline gap-2">
        <span className="text-xs text-muted">{t('insights.expected')}</span>
        <Money value={rec.expected_monthly_saving} className="text-lg font-bold text-ink" />
        <span className="text-xs text-muted">{t('insights.perMonth')}</span>
      </div>

      {rec.result && (
        <div className="flex gap-2 rounded-[var(--radius-control)] border border-success/30 bg-success/5 p-3 text-sm">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-semibold text-success">{t('insights.result')}</span>
            <span className="flex flex-wrap items-baseline gap-x-2">
              <Money value={rec.result.actual_monthly_saving} className="text-lg font-bold text-success" />
              <span className="text-xs text-muted">
                {t('insights.perMonth')} · {t('insights.vsExpected', { value: formatMoney(rec.expected_monthly_saving, lang) })}
              </span>
            </span>
            <p className="text-ink">{localized(rec.result.note, lang)}</p>
            <span className="tabular text-xs text-muted">{t('insights.measuredOn', { date: formatDate(rec.result.measured_at, lang) })}</span>
          </div>
        </div>
      )}

      {rec.applied_at && !rec.result && (
        <p className="tabular text-xs text-muted">{t('insights.appliedOn', { date: formatDate(rec.applied_at, lang) })}</p>
      )}

      <div className="flex flex-wrap gap-2">
        {rec.status === 'pending' && (
          <>
            <Button className="min-h-11" disabled={busy} onClick={() => set('accepted')}>
              {t('insights.accept')}
            </Button>
            <Button className="min-h-11" variant="secondary" disabled={busy} onClick={() => set('rejected')}>
              {t('insights.reject')}
            </Button>
          </>
        )}
        {rec.status === 'accepted' && (
          <>
            <Button className="min-h-11" disabled={busy} onClick={() => set('applied')}>
              {t('insights.apply')}
            </Button>
            <Button className="min-h-11" variant="secondary" disabled={busy} onClick={() => set('rejected')}>
              {t('insights.reject')}
            </Button>
          </>
        )}
        {rec.status === 'rejected' && (
          <Button className="min-h-11" variant="secondary" disabled={busy} onClick={() => set('accepted')}>
            {t('insights.accept')}
          </Button>
        )}
        {rec.status === 'applied' && !rec.result && (
          <Button className="min-h-11" disabled={busy} onClick={() => measure.mutate(rec.id)}>
            <Gauge className="size-4" aria-hidden />
            {measure.isPending ? t('insights.measuring') : t('insights.measure')}
          </Button>
        )}
      </div>
      <details className="border-t border-line pt-2">
        <summary className="flex min-h-10 cursor-pointer items-center text-sm font-semibold text-brand-800">{t('focused.recommendationDetails')}</summary>
        <div className="flex flex-wrap items-center gap-2 pb-2">
          <Badge tone="neutral">{t(`recType.${rec.type}`)}</Badge>
          <span className="tabular text-sm text-muted">{t('insights.confidence', { value: formatPct(rec.confidence, lang) })}</span>
        </div>
      </details>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error instanceof ApiClientError ? error.userMessage(lang) : t('common.error')}
        </p>
      )}
    </Card>
  )
}

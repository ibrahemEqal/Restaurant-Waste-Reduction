import { Bot, Quote, Recycle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { API_MODE } from '@/api/client'
import { useFeedbackInsights } from '@/api/hooks/feedback'
import type { FeedbackInsight } from '@/api/proposed'
import type { Period } from '@/api/types'
import { Money } from '@/components/common/Money'
import { ErrorState } from '@/components/common/States'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useLang } from '@/i18n'
import { formatDate, formatNumber, localized } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Stars } from './Stars'

const KIND_TONE = { fix: 'danger', watch: 'warning', keep: 'success' } as const
const BORDER = { fix: 'border-s-danger', watch: 'border-s-warning', keep: 'border-s-success' } as const

/** AI advice for management, each with the comments behind it (FE-9.2). */
export function FeedbackAdvice({ period, onShowComments }: { period: Period; onShowComments: (dishId: number) => void }) {
  const { t } = useTranslation()
  const lang = useLang()
  const data = useFeedbackInsights(period)

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-ink">
          <Bot className="size-5 text-brand-700" aria-hidden />
          {t('feedback.adviceTitle')}
        </h2>
        <span className="text-xs text-muted">
          {t('feedback.adviceSource', { from: formatDate(period.from, lang), to: formatDate(period.to, lang) })}
        </span>
      </div>
      {data.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : data.isError ? (
        <ErrorState error={data.error} onRetry={() => void data.refetch()} />
      ) : data.data.insights.length === 0 ? (
        <Card className="p-5 text-sm text-muted">{t('feedback.noAdvice')}</Card>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {data.data.insights.map((i) => (
            <InsightCard key={i.id} insight={i} onShowComments={onShowComments} />
          ))}
        </ul>
      )}
      <p className="text-xs text-muted">
        {t('feedback.adviceNote')} {API_MODE === 'mock' && t('feedback.adviceMock')}
      </p>
    </section>
  )
}

function InsightCard({ insight: i, onShowComments }: { insight: FeedbackInsight; onShowComments: (dishId: number) => void }) {
  const { t } = useTranslation()
  const lang = useLang()
  return (
    <li>
      <Card className={cn('flex h-full flex-col gap-3 border-s-4 p-4', BORDER[i.kind])}>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={KIND_TONE[i.kind]}>{t(`feedback.kind.${i.kind}`)}</Badge>
          {i.priority === 'high' && <Badge tone="danger">{t('feedback.highPriority')}</Badge>}
          {i.topic && <Badge tone="neutral">{t(`feedback.topic.${i.topic}`)}</Badge>}
        </div>
        <h3 className="font-semibold text-ink">{localized(i.title, lang)}</h3>
        <p className="text-sm text-ink">{localized(i.advice, lang)}</p>
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
          {t('feedback.basedOn', { count: i.evidence.comment_count })}
          {i.evidence.avg_rating !== null && (
            <>
              <span aria-hidden>·</span>
              <span>{t('feedback.avgOf', { value: formatNumber(i.evidence.avg_rating, lang, 1) })}</span>
            </>
          )}
        </p>
        {i.evidence.quotes.length > 0 && (
          <ul className="flex flex-col gap-1.5">
            {i.evidence.quotes.map((q) => (
              <li key={q.id} className="flex items-start gap-2 rounded-[var(--radius-control)] bg-cream-100 p-2 text-sm">
                <Quote className="mt-0.5 size-3.5 shrink-0 text-muted" aria-hidden />
                <span className="flex-1 text-ink" dir="auto">
                  {q.text}
                </span>
                <Stars value={q.rating} className="shrink-0" />
              </li>
            ))}
          </ul>
        )}
        {i.linked_waste && (
          <p className="flex items-start gap-1.5 rounded-[var(--radius-control)] bg-warning/10 p-2 text-xs text-ink">
            <Recycle className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />
            <span>
              {t('feedback.linkedWaste', { count: i.linked_waste.entries })} <Money value={i.linked_waste.cost} className="font-semibold" /> {t('feedback.linkedWasteNote')}
            </span>
          </p>
        )}
        {i.menu_item && (
          <Button size="sm" variant="ghost" className="mt-auto self-start px-0 text-brand-700" onClick={() => onShowComments(i.menu_item?.id ?? 0)}>
            {t('feedback.readComments')}
          </Button>
        )}
      </Card>
    </li>
  )
}

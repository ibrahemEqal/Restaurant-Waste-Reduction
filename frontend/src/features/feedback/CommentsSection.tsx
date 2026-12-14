import { useTranslation } from 'react-i18next'
import { useState } from 'react'
import { useFeedbackList } from '@/api/hooks/feedback'
import { useMenuItems } from '@/api/hooks/menu'
import type { FeedbackTopic, Sentiment } from '@/api/proposed'
import type { MenuCategory, Period } from '@/api/types'
import { EmptyState, ErrorState } from '@/components/common/States'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Select } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { useLang } from '@/i18n'
import { formatDate, formatNumber, localized } from '@/lib/format'
import { today } from '@/lib/period'
import { Stars } from './Stars'

// Only food is rated (same list as the customer form).
const FOOD: ReadonlySet<MenuCategory> = new Set(['pizza', 'pasta', 'manakish', 'focaccia', 'salad', 'calzone', 'appetizer', 'dessert', 'main', 'breakfast', 'sandwich'])
const SENTIMENTS: Sentiment[] = ['negative', 'neutral', 'positive']
const TOPICS: FeedbackTopic[] = ['taste', 'portion', 'temperature', 'price', 'wait', 'service', 'cleanliness']
const SENTIMENT_TONE = { positive: 'success', neutral: 'neutral', negative: 'danger' } as const

/** Every rating with its comment, filterable by dish, sentiment and topic (FE-9.1). */
export function CommentsSection({ period, dishId, onDishChange }: { period: Period; dishId: number | null; onDishChange: (id: number | null) => void }) {
  const { t } = useTranslation()
  const lang = useLang()
  const menu = useMenuItems({ is_active: true })
  const [sentiment, setSentiment] = useState<Sentiment | ''>('')
  const [topic, setTopic] = useState<FeedbackTopic | ''>('')
  // Include today so a rating given now shows up.
  const list = useFeedbackList({ from: period.from, to: today(), menu_item_id: dishId ?? undefined, sentiment: sentiment || undefined, topic: topic || undefined })
  const rows = list.data?.pages.flatMap((p) => p.items) ?? []
  const total = list.data?.pages[0]?.total ?? 0
  const dishes = (menu.data?.items ?? []).filter((m) => FOOD.has(m.category)).sort((a, b) => localized(a.name, lang).localeCompare(localized(b.name, lang), lang))

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-ink">{t('feedback.commentsTitle')}</h2>
        {list.data && <span className="text-xs text-muted">{t('feedback.ratings', { count: total })}</span>}
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <Select aria-label={t('feedback.filterDish')} value={dishId ?? ''} onChange={(e) => onDishChange(e.target.value ? Number(e.target.value) : null)}>
          <option value="">{t('feedback.allDishes')}</option>
          {dishes.map((m) => (
            <option key={m.id} value={m.id}>
              {localized(m.name, lang)}
            </option>
          ))}
        </Select>
        <Select aria-label={t('feedback.filterSentiment')} value={sentiment} onChange={(e) => setSentiment(e.target.value as Sentiment | '')}>
          <option value="">{t('feedback.allSentiments')}</option>
          {SENTIMENTS.map((s) => (
            <option key={s} value={s}>
              {t(`feedback.sentiment.${s}`)}
            </option>
          ))}
        </Select>
        <Select aria-label={t('feedback.filterTopic')} value={topic} onChange={(e) => setTopic(e.target.value as FeedbackTopic | '')}>
          <option value="">{t('feedback.allTopics')}</option>
          {TOPICS.map((x) => (
            <option key={x} value={x}>
              {t(`feedback.topic.${x}`)}
            </option>
          ))}
        </Select>
      </div>

      {list.isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState message={t('feedback.noComments')} />
        </Card>
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {rows.map((f) => (
              <li key={f.id}>
                <Card className="flex flex-col gap-2 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <Stars value={f.rating} />
                      <span className="text-sm font-medium text-ink">{localized(f.menu_item.name, lang)}</span>
                    </span>
                    <span className="text-xs text-muted">
                      {formatDate(f.created_at.slice(0, 10), lang, { weekday: 'short', day: 'numeric', month: 'short' })} · {t(`feedback.source.${f.source}`)}
                    </span>
                  </div>
                  {f.comment ? (
                    <p className="text-sm text-ink" dir="auto">
                      {f.comment}
                    </p>
                  ) : (
                    <p className="text-xs text-muted">{t('feedback.noComment')}</p>
                  )}
                  <div className="flex flex-wrap gap-1">
                    <Badge tone={SENTIMENT_TONE[f.sentiment]}>{t(`feedback.sentiment.${f.sentiment}`)}</Badge>
                    {f.topics.map((x) => (
                      <Badge key={x} tone="neutral">
                        {t(`feedback.topic.${x}`)}
                      </Badge>
                    ))}
                  </div>
                </Card>
              </li>
            ))}
          </ul>
          {list.hasNextPage && (
            <Button variant="secondary" className="self-center" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
              {t('feedback.loadMore', { shown: formatNumber(rows.length, lang), total: formatNumber(total, lang) })}
            </Button>
          )}
        </>
      )}
    </div>
  )
}

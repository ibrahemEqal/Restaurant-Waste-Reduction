import { QrCode } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useFeedbackAnalytics } from '@/api/hooks/feedback'
import type { FeedbackAnalytics } from '@/api/proposed'
import { ChartCard } from '@/components/common/ChartCard'
import { PageHeader } from '@/components/common/PageHeader'
import { PeriodPicker } from '@/components/common/PeriodPicker'
import { EmptyState, ErrorState } from '@/components/common/States'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useLang } from '@/i18n'
import { formatDate, formatNumber, formatPct, localized } from '@/lib/format'
import { usePeriod } from '@/lib/period'
import { CommentsSection } from './CommentsSection'
import { FeedbackAdvice } from './FeedbackAdvice'
import { RatingDelta, Stars } from './Stars'

const AXIS = { fontSize: 12, fill: 'var(--color-muted)' }

/** Customer ratings per dish, what they complain about, and AI advice for management (FE-9). */
export function FeedbackPage() {
  const { t } = useTranslation()
  const { preset, period, setPreset } = usePeriod()
  const data = useFeedbackAnalytics(period)
  const [dishId, setDishId] = useState<number | null>(null)
  const commentsRef = useRef<HTMLElement>(null)

  const showComments = (id: number) => {
    setDishId(id)
    commentsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <>
      <PageHeader
        title={t('nav.feedback')}
        description={t('feedback.description')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/rate?src=qr" target="_blank" className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] border border-line bg-surface px-3 text-sm text-ink hover:bg-cream-100">
              <QrCode className="size-4" aria-hidden />
              {t('feedback.customerForm')}
            </Link>
            <PeriodPicker value={preset} onChange={setPreset} />
          </div>
        }
      />
      <div className="flex flex-col gap-6">
        {data.isPending ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-28" />
            ))}
          </div>
        ) : data.isError ? (
          <ErrorState error={data.error} onRetry={() => void data.refetch()} />
        ) : (
          <Summary data={data.data} />
        )}

        <FeedbackAdvice period={period} onShowComments={showComments} />

        <div className="grid gap-4 lg:grid-cols-3 [&>*]:min-w-0">
          <ChartCard title={t('feedback.trend')} description={t('feedback.trendHint')} query={data} isEmpty={!data.data?.summary.count} className="lg:col-span-2">
            {data.data && <TrendChart data={data.data} />}
          </ChartCard>
          <ChartCard title={t('feedback.distribution')} query={data} isEmpty={!data.data?.summary.count}>
            {data.data && <Distribution data={data.data} />}
          </ChartCard>
        </div>

        {data.data && <Topics data={data.data} />}
        {data.data && <Dishes data={data.data} onShowComments={showComments} />}

        <section ref={commentsRef} className="scroll-mt-20">
          <CommentsSection period={period} dishId={dishId} onDishChange={setDishId} />
        </section>
      </div>
    </>
  )
}

function Summary({ data }: { data: FeedbackAnalytics }) {
  const { t } = useTranslation()
  const lang = useLang()
  const s = data.summary
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Card className="flex flex-col gap-2 bg-brand-800 p-4 text-cream-50">
        <span className="text-xs text-cream-300">{t('feedback.avgRating')}</span>
        <span className="flex items-baseline gap-2">
          <span className="tabular text-3xl font-bold text-cream-500">{s.avg_rating === null ? '—' : formatNumber(s.avg_rating, lang, 1)}</span>
          <span className="text-sm text-cream-300">/ 5</span>
        </span>
        <span className="flex items-center gap-2">
          {s.avg_rating !== null && <Stars value={s.avg_rating} />}
          <RatingDelta now={s.avg_rating} before={s.previous_avg_rating} onBrand />
        </span>
      </Card>
      <Card className="flex flex-col gap-2 p-4">
        <span className="text-xs text-muted">{t('feedback.count')}</span>
        <span className="tabular text-2xl font-bold text-ink">{formatNumber(s.count, lang)}</span>
        <span className="text-xs text-muted">{t('feedback.previous', { value: formatNumber(s.previous_count, lang) })}</span>
      </Card>
      <Card className="flex flex-col gap-2 p-4">
        <span className="text-xs text-muted">{t('feedback.positive')}</span>
        <span className="tabular text-2xl font-bold text-success">{formatPct(s.positive_pct, lang)}</span>
      </Card>
      <Card className="flex flex-col gap-2 p-4">
        <span className="text-xs text-muted">{t('feedback.negative')}</span>
        <span className="tabular text-2xl font-bold text-danger">{formatPct(s.negative_pct, lang)}</span>
      </Card>
    </div>
  )
}

function TrendChart({ data }: { data: FeedbackAnalytics }) {
  const { t } = useTranslation()
  const lang = useLang()
  const rtl = lang === 'ar'
  return (
    <div className="h-56 w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data.trend} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
          <CartesianGrid vertical={false} stroke="var(--color-line)" />
          <XAxis dataKey="week_start" reversed={rtl} tick={AXIS} tickLine={false} axisLine={{ stroke: 'var(--color-line)' }} tickFormatter={(d: string) => formatDate(d, lang)} minTickGap={24} />
          <YAxis orientation={rtl ? 'right' : 'left'} domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} tick={AXIS} tickLine={false} axisLine={false} width={28} />
          <Tooltip
            labelFormatter={(d) => t('feedback.weekOf', { date: formatDate(String(d), lang) })}
            formatter={(v) => [formatNumber(Number(v), lang, 1), t('feedback.avgRating')]}
            contentStyle={{ borderRadius: 8, borderColor: 'var(--color-line)', fontSize: 12, direction: rtl ? 'rtl' : 'ltr' }}
          />
          <Line dataKey="avg_rating" stroke="var(--color-brand-600)" strokeWidth={2} dot={{ r: 3 }} type="monotone" connectNulls />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

function Distribution({ data }: { data: FeedbackAnalytics }) {
  const lang = useLang()
  const max = Math.max(1, ...data.distribution.map((d) => d.count))
  return (
    <ul className="flex flex-col gap-2">
      {data.distribution.map((d) => (
        <li key={d.rating} className="grid grid-cols-[4.5rem_1fr_2.5rem] items-center gap-2 text-sm">
          <Stars value={d.rating} />
          <div className="h-2.5 rounded-full bg-cream-100">
            <div className={d.rating >= 4 ? 'h-2.5 rounded-full bg-success' : d.rating === 3 ? 'h-2.5 rounded-full bg-warning' : 'h-2.5 rounded-full bg-danger'} style={{ inlineSize: `${(d.count / max) * 100}%` }} />
          </div>
          <span className="tabular text-end text-xs text-muted">{formatNumber(d.count, lang)}</span>
        </li>
      ))}
    </ul>
  )
}

function Topics({ data }: { data: FeedbackAnalytics }) {
  const { t } = useTranslation()
  const lang = useLang()
  if (!data.topics.length) return null
  const max = Math.max(1, ...data.topics.map((x) => x.count))
  return (
    <Card className="flex flex-col gap-3 p-5">
      <div>
        <h2 className="font-semibold text-ink">{t('feedback.topicsTitle')}</h2>
        <p className="text-sm text-muted">{t('feedback.topicsHint')}</p>
      </div>
      <ul className="grid gap-x-6 gap-y-2 md:grid-cols-2">
        {data.topics.map((x) => (
          <li key={x.topic} className="flex flex-col gap-1 text-sm">
            <span className="flex justify-between gap-2">
              <span className="text-ink">{t(`feedback.topic.${x.topic}`)}</span>
              <span className="tabular text-xs text-muted">{t('feedback.topicCounts', { count: x.count, negative: formatNumber(x.negative_count, lang) })}</span>
            </span>
            <div className="flex h-2 overflow-hidden rounded-full bg-cream-100" style={{ inlineSize: `${(x.count / max) * 100}%` }}>
              <div className="h-2 bg-danger" style={{ inlineSize: `${(x.negative_count / x.count) * 100}%` }} />
              <div className="h-2 flex-1 bg-success/70" />
            </div>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function Dishes({ data, onShowComments }: { data: FeedbackAnalytics; onShowComments: (id: number) => void }) {
  const { t } = useTranslation()
  const lang = useLang()
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-semibold text-ink">{t('feedback.dishesTitle')}</h2>
        <p className="text-sm text-muted">{t('feedback.dishesHint')}</p>
      </div>
      {data.dishes.length === 0 ? (
        <Card>
          <EmptyState />
        </Card>
      ) : (
        <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
          {data.dishes.map((d) => (
            <li key={d.menu_item.id}>
              <Card className="flex h-full flex-col gap-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-medium text-ink">{localized(d.menu_item.name, lang)}</span>
                  <span className="flex shrink-0 items-baseline gap-1.5">
                    <span className="tabular font-bold text-ink">{formatNumber(d.avg_rating, lang, 1)}</span>
                    <RatingDelta now={d.avg_rating} before={d.previous_avg_rating} />
                  </span>
                </div>
                <Stars value={d.avg_rating} />
                <p className="text-xs text-muted">
                  {t('feedback.ratings', { count: d.count })} · {t('feedback.negativeShare', { value: formatPct(d.negative_pct, lang) })}
                </p>
                {d.top_complaints.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {d.top_complaints.map((c) => (
                      <Badge key={c} tone="danger">
                        {t(`feedback.topic.${c}`)}
                      </Badge>
                    ))}
                  </div>
                )}
                <Button size="sm" variant="ghost" className="mt-auto self-start px-0 text-brand-700" onClick={() => onShowComments(d.menu_item.id)}>
                  {t('feedback.readComments')}
                </Button>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

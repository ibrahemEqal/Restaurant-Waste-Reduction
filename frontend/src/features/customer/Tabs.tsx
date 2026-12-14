import { CheckCircle2, Lock } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSpecials } from '@/api/hooks/useItUp'
import type { CustomerCard, LoyaltyTransaction } from '@/api/proposed'
import { Money } from '@/components/common/Money'
import { EmptyState, ErrorState } from '@/components/common/States'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { RateForm } from '@/features/feedback/RatePage'
import { useLang } from '@/i18n'
import { formatDate, formatNumber, formatPct, localized } from '@/lib/format'
import { cn } from '@/lib/utils'

export function RewardsTab({ card }: { card: CustomerCard }) {
  const { t } = useTranslation()
  const lang = useLang()
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-xl font-bold text-ink">{t('customer.tab.rewards')}</h1>
      <p className="text-sm text-muted">{t('customer.redeemHow')}</p>
      <ul className="flex flex-col gap-2">
        {card.rewards.map((r) => {
          const short = r.points_cost - card.member.points
          return (
            <li key={r.id}>
              <Card className={cn('flex items-center justify-between gap-3 p-4', !r.can_redeem && 'opacity-75')}>
                <div className="min-w-0">
                  <div className="font-medium text-ink">{localized(r.name, lang)}</div>
                  <div className="text-xs text-muted">
                    {t('customer.pointsCost', { count: r.points_cost })}
                    {r.min_tier !== 'bronze' && ` · ${t('customer.forTier', { tier: t(`customer.tier.${r.min_tier}`) })}`}
                  </div>
                </div>
                {r.can_redeem ? (
                  <Badge tone="success">
                    <CheckCircle2 className="size-3" aria-hidden /> {t('customer.ready')}
                  </Badge>
                ) : (
                  <span className="flex shrink-0 items-center gap-1 text-xs text-muted">
                    <Lock className="size-3.5" aria-hidden />
                    {short > 0 ? t('customer.pointsShort', { count: short }) : t('customer.tierLocked')}
                  </span>
                )}
              </Card>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function OffersTab({ card }: { card: CustomerCard }) {
  const { t } = useTranslation()
  const lang = useLang()
  const specials = useSpecials('active')
  const items = specials.data ?? []
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-xl font-bold text-ink">{t('customer.offersTitle')}</h1>
      <p className="text-sm text-muted">{t('customer.offersBody', { value: formatNumber(card.rules.special_multiplier, lang) })}</p>
      {specials.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : specials.isError ? (
        <ErrorState error={specials.error} onRetry={() => void specials.refetch()} />
      ) : items.length === 0 ? (
        <Card>
          <EmptyState message={t('customer.noOffers')} />
        </Card>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((s) => (
            <li key={s.id}>
              <Card className="flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <div className="font-medium text-ink">{localized(s.menu_item.name, lang)}</div>
                  <Badge tone="warning" className="mt-1">
                    {t('customer.multiplier', { value: formatNumber(card.rules.special_multiplier, lang) })}
                  </Badge>
                </div>
                <div className="flex shrink-0 flex-col items-end">
                  <Money value={s.special_price} className="text-lg font-bold text-ink" />
                  {s.discount_pct > 0 && (
                    <span className="flex items-center gap-1 text-xs">
                      <Money value={s.price} className="text-muted line-through" />
                      <span className="text-success">−{formatPct(s.discount_pct, lang)}</span>
                    </span>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function RateTab({ card }: { card: CustomerCard }) {
  const { t } = useTranslation()
  const [done, setDone] = useState(false)
  return (
    <Card className="flex flex-col gap-4 p-5">
      {done ? (
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <CheckCircle2 className="size-12 text-success" aria-hidden />
          <h1 className="text-xl font-bold text-ink">{t('rate.thanks')}</h1>
          <p className="text-sm text-muted">{t('customer.rateThanks', { count: card.rules.feedback_points })}</p>
          <Button variant="secondary" onClick={() => setDone(false)}>
            {t('rate.another')}
          </Button>
        </div>
      ) : (
        <>
          <p className="rounded-[var(--radius-control)] bg-brand-50 p-3 text-sm text-ink">{t('customer.rateBonus', { count: card.rules.feedback_points })}</p>
          <RateForm source="app" preset="" onDone={() => setDone(true)} />
        </>
      )}
    </Card>
  )
}

const REASON_TONE: Record<LoyaltyTransaction['reason'], 'success' | 'warning' | 'info' | 'neutral' | 'brand'> = {
  purchase: 'brand',
  special: 'warning',
  feedback: 'info',
  signup: 'success',
  reward: 'neutral',
  expiry: 'neutral',
}

export function HistoryTab({ card }: { card: CustomerCard }) {
  const { t } = useTranslation()
  const lang = useLang()
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-xl font-bold text-ink">{t('customer.tab.history')}</h1>
      {card.history.length === 0 ? (
        <Card>
          <EmptyState />
        </Card>
      ) : (
        <ul className="flex flex-col gap-2">
          {card.history.map((x) => (
            <li key={x.id}>
              <Card className="flex items-center justify-between gap-3 p-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <Badge tone={REASON_TONE[x.reason]} className="self-start">
                    {t(`loyalty.reason.${x.reason}`)}
                  </Badge>
                  <span className="text-xs text-muted">
                    {formatDate(x.created_at.slice(0, 10), lang, { weekday: 'short', day: 'numeric', month: 'short' })}
                    {x.amount !== null && (
                      <>
                        {' · '}
                        <Money value={x.amount} />
                      </>
                    )}
                    {x.reward && ` · ${localized(x.reward.name, lang)}`}
                  </span>
                </div>
                <span className={cn('tabular shrink-0 font-bold', x.points >= 0 ? 'text-success' : 'text-danger')}>
                  {x.points >= 0 ? '+' : '−'}
                  {formatNumber(Math.abs(x.points), lang)}
                </span>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

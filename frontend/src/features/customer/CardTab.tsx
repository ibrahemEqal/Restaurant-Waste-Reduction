import { Gift, LogOut, Star, Tag } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { CustomerCard } from '@/api/proposed'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useLang } from '@/i18n'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'
import { TIER_STYLE } from './tiers'


/** The member's card: points, tier, code for the cashier, how to earn (FE-10.1). */
export function CardTab({ card, onSignOut, onGo }: { card: CustomerCard; onSignOut: () => void; onGo: (tab: 'rewards' | 'offers' | 'rate') => void }) {
  const { t } = useTranslation()
  const lang = useLang()
  const m = card.member
  const next = card.next_tier
  const nextReward = card.rewards.find((r) => !r.can_redeem && r.points_cost > m.points)
  const progress = next ? Math.min(1, m.points_12m / (m.points_12m + next.points_needed)) : 1

  return (
    <div className="flex flex-col gap-4">
      <div className={cn('flex flex-col gap-4 rounded-[var(--radius-hero)] bg-gradient-to-br p-5 text-white shadow-lg', TIER_STYLE[m.tier])}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-xs opacity-80">{t('customer.member')}</div>
            <div className="text-lg font-bold" dir="auto">{m.name}</div>
          </div>
          <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-semibold">{t(`customer.tier.${m.tier}`)}</span>
        </div>
        <div>
          <div className="text-xs opacity-80">{t('customer.points')}</div>
          <div className="tabular text-4xl font-bold">{formatNumber(m.points, lang)}</div>
        </div>
        <div className="flex flex-col gap-1 rounded-[var(--radius-control)] bg-white/15 p-3 text-center">
          <span className="text-xs opacity-90">{t('customer.showCode')}</span>
          <span className="font-mono text-2xl font-bold tracking-widest" dir="ltr">
            {m.card_code}
          </span>
        </div>
      </div>

      <Card className="flex flex-col gap-2 p-4">
        {next ? (
          <>
            <p className="text-sm text-ink">{t('customer.toNextTier', { count: next.points_needed, tier: t(`customer.tier.${next.tier}`) })}</p>
            <div className="h-2 rounded-full bg-cream-100">
              <div className="h-2 rounded-full bg-brand-600" style={{ inlineSize: `${progress * 100}%` }} />
            </div>
          </>
        ) : (
          <p className="text-sm text-ink">{t('customer.topTier')}</p>
        )}
        {nextReward && (
          <p className="text-xs text-muted">{t('customer.toNextReward', { count: nextReward.points_cost - m.points, reward: nextReward.name[lang] })}</p>
        )}
      </Card>

      <Card className="flex flex-col gap-3 p-4">
        <h2 className="font-semibold text-ink">{t('customer.howToEarn')}</h2>
        <ul className="flex flex-col gap-2 text-sm text-ink">
          <li className="flex items-center gap-2">
            <Gift className="size-4 shrink-0 text-brand-700" aria-hidden />
            {t('customer.earnSpend', { count: card.rules.points_per_ils })}
          </li>
          <li className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <Tag className="size-4 shrink-0 text-brand-700" aria-hidden />
              {t('customer.earnSpecials', { value: formatNumber(card.rules.special_multiplier, lang) })}
            </span>
            <Button size="sm" variant="ghost" className="text-brand-700" onClick={() => onGo('offers')}>
              {t('customer.see')}
            </Button>
          </li>
          <li className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <Star className="size-4 shrink-0 text-brand-700" aria-hidden />
              {t('customer.earnRate', { count: card.rules.feedback_points })}
            </span>
            <Button size="sm" variant="ghost" className="text-brand-700" onClick={() => onGo('rate')}>
              {t('customer.rateNow')}
            </Button>
          </li>
        </ul>
        <p className="text-xs text-muted">{t('customer.expiry', { count: card.rules.expiry_months })}</p>
      </Card>

      <Button variant="ghost" size="sm" className="self-center text-muted" onClick={onSignOut}>
        <LogOut className="size-4" aria-hidden />
        {t('customer.signOut')}
      </Button>
    </div>
  )
}

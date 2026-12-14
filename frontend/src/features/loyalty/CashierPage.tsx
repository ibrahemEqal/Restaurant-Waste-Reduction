import { CheckCircle2, Search } from 'lucide-react'
import { useDeferredValue, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLoyaltyMember, useLoyaltyMembers, useLoyaltyRewards, useLoyaltyRules, useLoyaltyTransaction } from '@/api/hooks/loyalty'
import type { LoyaltyMember, LoyaltyTier } from '@/api/proposed'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState } from '@/components/common/States'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, Input } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { FormFeedback } from '@/features/entry/FormFeedback'
import { useLang } from '@/i18n'
import { formatNumber, localized } from '@/lib/format'
import { TxList } from './MembersPage'

const TIER_ORDER: Record<LoyaltyTier, number> = { bronze: 0, silver: 1, gold: 2 }

/**
 * Cashier screen (FE-10.2): find the member by card code, phone or name, add points
 * for the bill (×2 on today's specials), or redeem a reward.
 */
export function CashierPage() {
  const { t } = useTranslation()
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<number | null>(null)
  const query = useDeferredValue(q.trim())
  const results = useLoyaltyMembers({ q: query, tier: '', limit: 6 })

  return (
    <>
      <PageHeader title={t('nav.loyaltyCashier')} description={t('loyalty.cashierDescription')} />
      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Card className="flex flex-col gap-3 p-4">
          <label className="relative">
            <span className="sr-only">{t('loyalty.findMember')}</span>
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input className="ps-9" placeholder={t('loyalty.findMember')} value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
          </label>
          {query.length < 2 ? (
            <p className="text-sm text-muted">{t('loyalty.findHint')}</p>
          ) : results.isPending ? (
            <Skeleton className="h-32 w-full" />
          ) : results.isError ? (
            <ErrorState error={results.error} onRetry={() => void results.refetch()} />
          ) : results.data.items.length === 0 ? (
            <EmptyState message={t('loyalty.noMembers')} />
          ) : (
            <ul className="flex flex-col gap-1">
              {results.data.items.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => setPicked(m.id)}
                    aria-pressed={picked === m.id}
                    className="flex w-full items-center justify-between gap-2 rounded-[var(--radius-control)] px-3 py-2 text-start hover:bg-cream-100 aria-pressed:bg-brand-50"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium text-ink" dir="auto">{m.name}</span>
                      <span className="text-xs text-muted" dir="ltr">
                        {m.card_code} · {m.phone_masked}
                      </span>
                    </span>
                    <span className="tabular text-sm text-muted">{t('loyalty.pointsCount', { count: m.points })}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {picked === null ? (
          <Card>
            <EmptyState message={t('loyalty.pickMember')} />
          </Card>
        ) : (
          <MemberActions id={picked} />
        )}
      </div>
    </>
  )
}

function MemberActions({ id }: { id: number }) {
  const { t } = useTranslation()
  const lang = useLang()
  const detail = useLoyaltyMember(id)
  if (detail.isPending) return <Skeleton className="h-80 w-full" />
  if (detail.isError) return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />
  const m = detail.data.member
  return (
    <div className="flex flex-col gap-4">
      <Card className="flex items-center justify-between gap-3 bg-brand-800 p-4 text-cream-50">
        <span className="min-w-0">
          <span className="block text-lg font-bold" dir="auto">{m.name}</span>
          <span className="text-xs text-cream-300">{t(`customer.tier.${m.tier}`)}</span>
        </span>
        <span className="flex flex-col items-end">
          <span className="tabular text-2xl font-bold text-cream-500">{formatNumber(m.points, lang)}</span>
          <span className="text-xs text-cream-300">{t('loyalty.pointsShort')}</span>
        </span>
      </Card>
      <EarnForm key={`earn-${m.id}`} member={m} />
      <RedeemList member={m} />
      <Card className="p-4">
        <h2 className="mb-1 font-semibold text-ink">{t('loyalty.history')}</h2>
        <TxList items={detail.data.transactions.slice(0, 5)} />
      </Card>
    </div>
  )
}

function EarnForm({ member }: { member: LoyaltyMember }) {
  const { t } = useTranslation()
  const lang = useLang()
  const rules = useLoyaltyRules()
  const tx = useLoyaltyTransaction()
  const [amount, setAmount] = useState('')
  const [special, setSpecial] = useState('')
  const [success, setSuccess] = useState<string | null>(null)
  const a = Number(amount)
  const s = Number(special || 0)
  const amountOk = amount !== '' && a > 0 && a <= 5000
  const specialOk = s >= 0 && (!amountOk || s <= a)
  const r = rules.data
  const preview = r && amountOk && specialOk ? Math.floor(a * r.points_per_ils) + Math.floor(s * r.points_per_ils * (r.special_multiplier - 1)) : null

  return (
    <Card className="p-4">
      <form
        className="flex flex-col gap-3"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          if (!amountOk || !specialOk) return
          setSuccess(null)
          tx.mutate(
            { member_id: member.id, kind: 'earn', amount: a, special_amount: s || undefined },
            {
              onSuccess: (res) => {
                const added = res.transactions.reduce((sum, x) => sum + x.points, 0)
                setSuccess(t('loyalty.earned', { count: added, name: member.name }))
                setAmount('')
                setSpecial('')
              },
            },
          )
        }}
      >
        <h2 className="font-semibold text-ink">{t('loyalty.addPoints')}</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field id="earn-amount" label={t('loyalty.billAmount')} error={amount !== '' && !amountOk ? t('loyalty.amountInvalid') : undefined}>
            <Input id="earn-amount" type="number" inputMode="decimal" min={0} step="0.5" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field id="earn-special" label={t('loyalty.specialAmount', { value: formatNumber(r?.special_multiplier ?? 2, lang) })} error={!specialOk ? t('loyalty.specialInvalid') : undefined}>
            <Input id="earn-special" type="number" inputMode="decimal" min={0} step="0.5" value={special} onChange={(e) => setSpecial(e.target.value)} />
          </Field>
        </div>
        {preview !== null && <p className="text-sm text-ink">{t('loyalty.willEarn', { count: preview })}</p>}
        <FormFeedback success={success} error={tx.error} />
        <Button type="submit" disabled={tx.isPending || !amountOk || !specialOk}>
          {t('loyalty.addPoints')}
        </Button>
      </form>
    </Card>
  )
}

function RedeemList({ member }: { member: LoyaltyMember }) {
  const { t } = useTranslation()
  const lang = useLang()
  const rewards = useLoyaltyRewards()
  const tx = useLoyaltyTransaction()
  const [done, setDone] = useState<string | null>(null)
  const active = (rewards.data ?? []).filter((r) => r.is_active)
  return (
    <Card className="flex flex-col gap-3 p-4">
      <h2 className="font-semibold text-ink">{t('loyalty.redeem')}</h2>
      {rewards.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : rewards.isError ? (
        <ErrorState error={rewards.error} onRetry={() => void rewards.refetch()} />
      ) : (
        <ul className="flex flex-col gap-2">
          {active.map((r) => {
            const tierOk = TIER_ORDER[member.tier] >= TIER_ORDER[r.min_tier]
            const ok = tierOk && member.points >= r.points_cost
            return (
              <li key={r.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0">
                  <span className="text-ink">{localized(r.name, lang)}</span>
                  <span className="text-xs text-muted">
                    {' · '}
                    {t('customer.pointsCost', { count: r.points_cost })}
                  </span>
                  {!tierOk && (
                    <Badge tone="neutral" className="ms-2">
                      {t('customer.forTier', { tier: t(`customer.tier.${r.min_tier}`) })}
                    </Badge>
                  )}
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!ok || tx.isPending}
                  onClick={() => {
                    setDone(null)
                    tx.mutate({ member_id: member.id, kind: 'redeem', reward_id: r.id }, { onSuccess: () => setDone(localized(r.name, lang)) })
                  }}
                >
                  {t('loyalty.redeemBtn')}
                </Button>
              </li>
            )
          })}
        </ul>
      )}
      {done && (
        <p role="status" className="flex items-center gap-1 text-sm text-success">
          <CheckCircle2 className="size-4" aria-hidden />
          {t('loyalty.redeemed_ok', { reward: done })}
        </p>
      )}
      <FormFeedback success={null} error={tx.error} />
    </Card>
  )
}

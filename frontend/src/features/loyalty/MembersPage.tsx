import { Search } from 'lucide-react'
import { useDeferredValue, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLoyaltyMember, useLoyaltyMembers } from '@/api/hooks/loyalty'
import type { LoyaltyTier, LoyaltyTransaction } from '@/api/proposed'
import { Money } from '@/components/common/Money'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState } from '@/components/common/States'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { useLang } from '@/i18n'
import { formatDate, formatNumber, localized } from '@/lib/format'
import { cn } from '@/lib/utils'

const TIER_TONE: Record<LoyaltyTier, 'neutral' | 'info' | 'warning'> = { bronze: 'neutral', silver: 'info', gold: 'warning' }

/** Loyalty members: search by name, card code or phone (FE-10.3). */
export function MembersPage() {
  const { t } = useTranslation()
  const lang = useLang()
  const [q, setQ] = useState('')
  const [tier, setTier] = useState<LoyaltyTier | ''>('')
  const [open, setOpen] = useState<number | null>(null)
  const members = useLoyaltyMembers({ q: useDeferredValue(q), tier })
  const n = (v: number) => formatNumber(v, lang)

  return (
    <>
      <PageHeader title={t('nav.loyaltyMembers')} description={t('loyalty.membersDescription')} />
      <div className="mb-4 flex flex-wrap gap-2">
        <label className="relative min-w-0 flex-1 basis-60">
          <span className="sr-only">{t('loyalty.search')}</span>
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input className="ps-9" placeholder={t('loyalty.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <Select aria-label={t('loyalty.tierFilter')} className="w-auto" value={tier} onChange={(e) => setTier(e.target.value as LoyaltyTier | '')}>
          <option value="">{t('loyalty.allTiers')}</option>
          {(['bronze', 'silver', 'gold'] as const).map((x) => (
            <option key={x} value={x}>
              {t(`customer.tier.${x}`)}
            </option>
          ))}
        </Select>
      </div>

      {members.isPending ? (
        <Skeleton className="h-72 w-full" />
      ) : members.isError ? (
        <ErrorState error={members.error} onRetry={() => void members.refetch()} />
      ) : members.data.items.length === 0 ? (
        <Card>
          <EmptyState message={t('loyalty.noMembers')} />
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <p className="border-b border-line px-4 py-2 text-xs text-muted">{t('loyalty.showing', { shown: n(members.data.items.length), total: n(members.data.total) })}</p>
          <ul className="divide-y divide-line">
            {members.data.items.map((m) => (
              <li key={m.id}>
                <button type="button" onClick={() => setOpen(m.id)} className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 text-start hover:bg-cream-100">
                  <span className="flex min-w-0 flex-col">
                    <span className="flex items-center gap-2 font-medium text-ink" dir="auto">
                      {m.name}
                      <Badge tone={TIER_TONE[m.tier]}>{t(`customer.tier.${m.tier}`)}</Badge>
                    </span>
                    <span className="text-xs text-muted" dir="ltr">
                      {m.card_code} · {m.phone_masked}
                    </span>
                  </span>
                  <span className="flex gap-4 text-sm">
                    <span className="flex flex-col items-end">
                      <span className="tabular font-semibold text-ink">{n(m.points)}</span>
                      <span className="text-xs text-muted">{t('loyalty.pointsShort')}</span>
                    </span>
                    <span className="flex flex-col items-end">
                      <span className="tabular text-ink">{n(m.visits)}</span>
                      <span className="text-xs text-muted">{t('loyalty.visits')}</span>
                    </span>
                    <span className="hidden flex-col items-end sm:flex">
                      <span className="text-ink">{m.last_visit_at ? formatDate(m.last_visit_at.slice(0, 10), lang) : '—'}</span>
                      <span className="text-xs text-muted">{t('loyalty.lastVisit')}</span>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <MemberDialog id={open} onClose={() => setOpen(null)} />
    </>
  )
}

function MemberDialog({ id, onClose }: { id: number | null; onClose: () => void }) {
  const { t } = useTranslation()
  const lang = useLang()
  const detail = useLoyaltyMember(id)
  const m = detail.data?.member
  return (
    <Dialog open={id !== null} onClose={onClose} title={m?.name ?? t('loyalty.member')}>
      {detail.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : detail.isError ? (
        <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />
      ) : (
        m && (
          <div className="flex flex-col gap-4">
            <dl className="grid grid-cols-2 gap-3 text-sm">
              {[
                [t('loyalty.card'), <span key="c" dir="ltr">{m.card_code}</span>],
                [t('customer.tier.label'), t(`customer.tier.${m.tier}`)],
                [t('loyalty.pointsShort'), formatNumber(m.points, lang)],
                [t('loyalty.points12m'), formatNumber(m.points_12m, lang)],
                [t('loyalty.visits'), formatNumber(m.visits, lang)],
                [t('loyalty.spent'), <Money key="s" value={m.total_spent} />],
                [t('loyalty.joined'), formatDate(m.joined_at.slice(0, 10), lang, { day: 'numeric', month: 'short', year: 'numeric' })],
                [t('loyalty.phone'), <span key="p" dir="ltr">{m.phone_masked}</span>],
              ].map(([label, value], i) => (
                <div key={i} className="flex flex-col">
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="font-medium text-ink">{value}</dd>
                </div>
              ))}
            </dl>
            <h3 className="font-semibold text-ink">{t('loyalty.history')}</h3>
            <TxList items={detail.data.transactions.slice(0, 12)} />
          </div>
        )
      )}
    </Dialog>
  )
}

export function TxList({ items }: { items: LoyaltyTransaction[] }) {
  const { t } = useTranslation()
  const lang = useLang()
  return (
    <ul className="flex flex-col divide-y divide-line text-sm">
      {items.map((x) => (
        <li key={x.id} className="flex items-center justify-between gap-2 py-2">
          <span className="min-w-0">
            <span className="text-ink">{t(`loyalty.reason.${x.reason}`)}</span>
            <span className="text-xs text-muted">
              {' · '}
              {formatDate(x.created_at.slice(0, 10), lang)}
              {x.amount !== null && (
                <>
                  {' · '}
                  <Money value={x.amount} />
                </>
              )}
              {x.reward && ` · ${localized(x.reward.name, lang)}`}
            </span>
          </span>
          <span className={cn('tabular shrink-0 font-semibold', x.points >= 0 ? 'text-success' : 'text-danger')}>
            {x.points >= 0 ? '+' : '−'}
            {formatNumber(Math.abs(x.points), lang)}
          </span>
        </li>
      ))}
    </ul>
  )
}

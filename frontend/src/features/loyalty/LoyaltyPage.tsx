import { CreditCard, Gift, Smartphone, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useLoyaltyAnalytics } from '@/api/hooks/loyalty'
import type { LoyaltyAnalytics } from '@/api/proposed'
import { ChartCard } from '@/components/common/ChartCard'
import { Money } from '@/components/common/Money'
import { PageHeader } from '@/components/common/PageHeader'
import { PeriodPicker } from '@/components/common/PeriodPicker'
import { ErrorState } from '@/components/common/States'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useLang } from '@/i18n'
import { formatDate, formatNumber, formatPct, localized } from '@/lib/format'
import { usePeriod } from '@/lib/period'
import { TIER_STYLE } from '@/features/customer/tiers'
import { cn } from '@/lib/utils'

const AXIS = { fontSize: 12, fill: 'var(--color-muted)' }
const LINK = 'inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] border border-line bg-surface px-3 text-sm text-ink hover:bg-cream-100'

/** Loyalty program at a glance for management (FE-10.3). */
export function LoyaltyPage() {
  const { t } = useTranslation()
  const { preset, period, setPreset } = usePeriod()
  const data = useLoyaltyAnalytics(period)

  return (
    <>
      <PageHeader title={t('nav.loyalty')} description={t('loyalty.description')} actions={<PeriodPicker value={preset} onChange={setPreset} />} />
      <div className="mb-5 flex flex-wrap gap-2">
        <Link to="/loyalty/cashier" className={LINK}>
          <CreditCard className="size-4" aria-hidden />
          {t('nav.loyaltyCashier')}
        </Link>
        <Link to="/loyalty/members" className={LINK}>
          <Users className="size-4" aria-hidden />
          {t('nav.loyaltyMembers')}
        </Link>
        <Link to="/loyalty/rewards" className={LINK}>
          <Gift className="size-4" aria-hidden />
          {t('nav.loyaltyRewards')}
        </Link>
        <Link to="/c" target="_blank" className={LINK}>
          <Smartphone className="size-4" aria-hidden />
          {t('loyalty.customerApp')}
        </Link>
      </div>
      {data.isPending ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : data.isError ? (
        <ErrorState error={data.error} onRetry={() => void data.refetch()} />
      ) : (
        <Dashboard data={data.data} query={data} />
      )}
    </>
  )
}

function Stat({ label, children, hint, tone }: { label: string; children: React.ReactNode; hint?: string; tone?: 'brand' }) {
  return (
    <Card className={cn('flex flex-col gap-1.5 p-4', tone === 'brand' && 'bg-brand-800 text-cream-50')}>
      <span className={cn('text-xs', tone === 'brand' ? 'text-cream-300' : 'text-muted')}>{label}</span>
      <span className={cn('tabular text-2xl font-bold', tone === 'brand' ? 'text-cream-500' : 'text-ink')}>{children}</span>
      {hint && <span className={cn('text-xs', tone === 'brand' ? 'text-cream-300' : 'text-muted')}>{hint}</span>}
    </Card>
  )
}

function Dashboard({ data, query }: { data: LoyaltyAnalytics; query: ReturnType<typeof useLoyaltyAnalytics> }) {
  const { t } = useTranslation()
  const lang = useLang()
  const n = (v: number) => formatNumber(v, lang)
  const rtl = lang === 'ar'
  const maxTier = Math.max(1, ...data.by_tier.map((x) => x.members))

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t('loyalty.members')} tone="brand" hint={t('loyalty.newMembers', { value: n(data.new_members) })}>
          {n(data.members_total)}
        </Stat>
        <Stat label={t('loyalty.active')} hint={t('loyalty.activeHint')}>
          {n(data.active_members)}
        </Stat>
        <Stat label={t('loyalty.repeat')} hint={t('loyalty.repeatHint')}>
          {formatPct(data.repeat_rate, lang)}
        </Stat>
        <Stat label={t('loyalty.memberSales')} hint={t('loyalty.memberShare', { value: formatPct(data.member_sales_share, lang) })}>
          <Money value={data.member_sales} compact />
        </Stat>
        <Stat label={t('loyalty.issued')}>{n(data.points_issued)}</Stat>
        <Stat label={t('loyalty.redeemed')}>{n(data.points_redeemed)}</Stat>
        <Stat label={t('loyalty.liability')} hint={t('loyalty.liabilityHint', { value: n(data.liability_points) })}>
          <Money value={data.liability_ils} />
        </Stat>
        <Stat label={t('loyalty.wasteBonus')} hint={t('loyalty.wasteBonusHint', { specials: n(data.bonus_specials), feedback: n(data.bonus_feedback) })}>
          {n(data.bonus_specials + data.bonus_feedback)}
        </Stat>
      </div>

      <div className="grid gap-4 lg:grid-cols-3 [&>*]:min-w-0">
        <ChartCard title={t('loyalty.weekly')} query={query} isEmpty={!data.weekly.length} className="lg:col-span-2">
          <div className="h-60 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.weekly} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
                <CartesianGrid vertical={false} stroke="var(--color-line)" />
                <XAxis dataKey="week_start" reversed={rtl} tick={AXIS} tickLine={false} axisLine={{ stroke: 'var(--color-line)' }} tickFormatter={(d: string) => formatDate(d, lang)} minTickGap={16} />
                <YAxis orientation={rtl ? 'right' : 'left'} tick={AXIS} tickLine={false} axisLine={false} width={48} tickFormatter={(v: number) => formatNumber(v, lang, 0)} />
                <Tooltip
                  labelFormatter={(d) => t('feedback.weekOf', { date: formatDate(String(d), lang) })}
                  formatter={(v) => formatNumber(Number(v), lang, 0)}
                  contentStyle={{ borderRadius: 8, borderColor: 'var(--color-line)', fontSize: 12, direction: rtl ? 'rtl' : 'ltr' }}
                />
                <Legend verticalAlign="top" height={28} wrapperStyle={{ fontSize: 12, direction: rtl ? 'rtl' : 'ltr' }} />
                <Bar name={t('loyalty.issued')} dataKey="points_issued" fill="var(--color-brand-600)" radius={[3, 3, 0, 0]} />
                <Bar name={t('loyalty.redeemed')} dataKey="points_redeemed" fill="var(--color-cream-500)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
        <Card className="flex flex-col gap-3 p-5">
          <h2 className="font-semibold text-ink">{t('loyalty.byTier')}</h2>
          <ul className="flex flex-col gap-3">
            {data.by_tier.map((x) => (
              <li key={x.tier} className="flex flex-col gap-1 text-sm">
                <span className="flex justify-between">
                  <span className="text-ink">{t(`customer.tier.${x.tier}`)}</span>
                  <span className="tabular text-muted">{n(x.members)}</span>
                </span>
                <div className="h-2.5 rounded-full bg-cream-100">
                  <div className={cn('h-2.5 rounded-full bg-gradient-to-r', TIER_STYLE[x.tier])} style={{ inlineSize: `${(x.members / maxTier) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
          <h2 className="mt-2 font-semibold text-ink">{t('loyalty.topRewards')}</h2>
          {data.top_rewards.length === 0 ? (
            <p className="text-sm text-muted">{t('loyalty.noRedemptions')}</p>
          ) : (
            <ul className="flex flex-col gap-1.5 text-sm">
              {data.top_rewards.map((r) => (
                <li key={r.reward.id} className="flex justify-between gap-2">
                  <span className="text-ink">{localized(r.reward.name, lang)}</span>
                  <span className="tabular text-muted">{t('loyalty.times', { count: r.count })}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <p className="text-xs text-muted">{t('loyalty.note')}</p>
    </div>
  )
}

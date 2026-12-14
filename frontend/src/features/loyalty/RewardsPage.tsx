import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCreateReward, useLoyaltyRewards, useLoyaltyRules, usePatchReward, usePutLoyaltyRules } from '@/api/hooks/loyalty'
import type { LoyaltyReward, LoyaltyRules, LoyaltyTier } from '@/api/proposed'
import { Money } from '@/components/common/Money'
import { PageHeader } from '@/components/common/PageHeader'
import { ErrorState } from '@/components/common/States'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input, Select } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { FormFeedback } from '@/features/entry/FormFeedback'
import { useLang } from '@/i18n'
import { formatNumber, formatPct, localized } from '@/lib/format'
import { cn } from '@/lib/utils'

/** Rewards catalog and earning rules (FE-10.4). */
export function RewardsPage() {
  const { t } = useTranslation()
  const lang = useLang()
  const rewards = useLoyaltyRewards()
  const rules = useLoyaltyRules()
  const patch = usePatchReward()
  const [editing, setEditing] = useState<LoyaltyReward | 'new' | null>(null)
  const pointValue = rules.data?.point_value_ils ?? 0

  return (
    <>
      <PageHeader
        title={t('nav.loyaltyRewards')}
        description={t('loyalty.rewardsDescription')}
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus className="size-4" aria-hidden />
            {t('loyalty.newReward')}
          </Button>
        }
      />
      <div className="grid gap-4 lg:grid-cols-3 [&>*]:min-w-0">
        <div className="lg:col-span-2">
          {rewards.isPending ? (
            <Skeleton className="h-64 w-full" />
          ) : rewards.isError ? (
            <ErrorState error={rewards.error} onRetry={() => void rewards.refetch()} />
          ) : (
            <ul className="flex flex-col gap-2">
              {rewards.data.map((r) => {
                // What the customer gets back per ₪ of points spent; under 1 means the reward costs the restaurant less than the points are worth.
                const ratio = r.points_cost * pointValue > 0 ? r.cost_ils / (r.points_cost * pointValue) : 0
                return (
                  <li key={r.id}>
                    <Card className={cn('flex flex-wrap items-center justify-between gap-3 p-4', !r.is_active && 'opacity-60')}>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 font-medium text-ink">
                          {localized(r.name, lang)}
                          {r.min_tier !== 'bronze' && <Badge tone={r.min_tier === 'gold' ? 'warning' : 'info'}>{t(`customer.tier.${r.min_tier}`)}</Badge>}
                          {!r.is_active && <Badge>{t('loyalty.inactive')}</Badge>}
                        </div>
                        <div className="text-xs text-muted">
                          {t('customer.pointsCost', { count: r.points_cost })} · {t('loyalty.costToUs')} <Money value={r.cost_ils} />
                          {ratio > 0 && ` · ${t('loyalty.ratio', { value: formatPct(ratio, lang) })}`}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>
                          {t('loyalty.edit')}
                        </Button>
                        <Button size="sm" variant="secondary" disabled={patch.isPending} onClick={() => patch.mutate({ id: r.id, is_active: !r.is_active })}>
                          {r.is_active ? t('loyalty.deactivate') : t('loyalty.activate')}
                        </Button>
                      </div>
                    </Card>
                  </li>
                )
              })}
            </ul>
          )}
          <FormFeedback success={null} error={patch.error} />
        </div>
        {rules.isPending ? (
          <Skeleton className="h-96 w-full" />
        ) : rules.isError ? (
          <ErrorState error={rules.error} onRetry={() => void rules.refetch()} />
        ) : (
          <RulesForm key={JSON.stringify(rules.data)} rules={rules.data} />
        )}
      </div>
      <Dialog open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? t('loyalty.newReward') : t('loyalty.editReward')}>
        {editing !== null && <RewardForm reward={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Dialog>
    </>
  )
}

function RewardForm({ reward, onDone }: { reward: LoyaltyReward | null; onDone: () => void }) {
  const { t } = useTranslation()
  const create = useCreateReward()
  const patch = usePatchReward()
  const [ar, setAr] = useState(reward?.name.ar ?? '')
  const [en, setEn] = useState(reward?.name.en ?? '')
  const [points, setPoints] = useState(String(reward?.points_cost ?? ''))
  const [cost, setCost] = useState(String(reward?.cost_ils ?? ''))
  const [tier, setTier] = useState<LoyaltyTier>(reward?.min_tier ?? 'bronze')
  const [tried, setTried] = useState(false)
  const p = Number(points)
  const c = Number(cost)
  const errs = {
    ar: !ar.trim(),
    en: !en.trim(),
    points: !(Number.isInteger(p) && p >= 10 && p <= 10000),
    cost: cost === '' || !(c >= 0 && c <= 1000),
  }
  const pending = create.isPending || patch.isPending

  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        setTried(true)
        if (Object.values(errs).some(Boolean)) return
        const body = { name: { ar: ar.trim(), en: en.trim() }, points_cost: p, cost_ils: c, min_tier: tier }
        if (reward) patch.mutate({ id: reward.id, ...body }, { onSuccess: onDone })
        else create.mutate(body, { onSuccess: onDone })
      }}
    >
      <Field id="rw-ar" label={t('loyalty.nameAr')} error={tried && errs.ar ? t('form.errors.required') : undefined}>
        <Input id="rw-ar" dir="rtl" value={ar} onChange={(e) => setAr(e.target.value)} />
      </Field>
      <Field id="rw-en" label={t('loyalty.nameEn')} error={tried && errs.en ? t('form.errors.required') : undefined}>
        <Input id="rw-en" dir="ltr" value={en} onChange={(e) => setEn(e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="rw-points" label={t('loyalty.pointsCostLabel')} error={tried && errs.points ? t('loyalty.pointsInvalid') : undefined}>
          <Input id="rw-points" type="number" inputMode="numeric" min={10} step={10} value={points} onChange={(e) => setPoints(e.target.value)} />
        </Field>
        <Field id="rw-cost" label={t('loyalty.costLabel')} error={tried && errs.cost ? t('loyalty.costInvalid') : undefined}>
          <Input id="rw-cost" type="number" inputMode="decimal" min={0} step="0.5" value={cost} onChange={(e) => setCost(e.target.value)} />
        </Field>
      </div>
      <Field id="rw-tier" label={t('loyalty.minTier')}>
        <Select id="rw-tier" value={tier} onChange={(e) => setTier(e.target.value as LoyaltyTier)}>
          {(['bronze', 'silver', 'gold'] as const).map((x) => (
            <option key={x} value={x}>
              {t(`customer.tier.${x}`)}
            </option>
          ))}
        </Select>
      </Field>
      <FormFeedback success={null} error={create.error ?? patch.error} />
      <Button type="submit" disabled={pending}>
        {t('loyalty.save')}
      </Button>
    </form>
  )
}

function RulesForm({ rules }: { rules: LoyaltyRules }) {
  const { t } = useTranslation()
  const lang = useLang()
  const put = usePutLoyaltyRules()
  const [v, setV] = useState({
    points_per_ils: String(rules.points_per_ils),
    special_multiplier: String(rules.special_multiplier),
    feedback_points: String(rules.feedback_points),
    signup_points: String(rules.signup_points),
    expiry_months: String(rules.expiry_months),
    point_value_ils: String(rules.point_value_ils),
    silver: String(rules.tiers.find((x) => x.tier === 'silver')?.min_points_12m ?? 500),
    gold: String(rules.tiers.find((x) => x.tier === 'gold')?.min_points_12m ?? 1500),
  })
  const [saved, setSaved] = useState<string | null>(null)
  const field = (key: keyof typeof v, step = '1') => (
    <Field id={`rule-${key}`} label={t(`loyalty.rule.${key}`)}>
      <Input id={`rule-${key}`} type="number" inputMode="decimal" min={0} step={step} value={v[key]} onChange={(e) => setV({ ...v, [key]: e.target.value })} />
    </Field>
  )
  // A reward rate in plain words: how many ₪ of spend give back ₪1 in points.
  const back = Number(v.points_per_ils) * Number(v.point_value_ils)

  return (
    <Card className="p-4">
      <form
        className="flex flex-col gap-3"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          setSaved(null)
          put.mutate(
            {
              points_per_ils: Number(v.points_per_ils),
              special_multiplier: Number(v.special_multiplier),
              feedback_points: Number(v.feedback_points),
              signup_points: Number(v.signup_points),
              expiry_months: Number(v.expiry_months),
              point_value_ils: Number(v.point_value_ils),
              tiers: rules.tiers.map((x) => ({ ...x, min_points_12m: x.tier === 'silver' ? Number(v.silver) : x.tier === 'gold' ? Number(v.gold) : 0 })),
            },
            { onSuccess: () => setSaved(t('loyalty.rulesSaved')) },
          )
        }}
      >
        <h2 className="font-semibold text-ink">{t('loyalty.rules')}</h2>
        <div className="grid grid-cols-2 gap-3">
          {field('points_per_ils', '0.1')}
          {field('special_multiplier', '0.5')}
          {field('feedback_points')}
          {field('signup_points')}
          {field('expiry_months')}
          {field('point_value_ils', '0.01')}
          {field('silver', '50')}
          {field('gold', '50')}
        </div>
        {back > 0 && <p className="text-xs text-muted">{t('loyalty.giveBack', { value: formatPct(back, lang) })}</p>}
        <p className="text-xs text-muted">{t('loyalty.tierNote', { silver: formatNumber(Number(v.silver), lang), gold: formatNumber(Number(v.gold), lang) })}</p>
        <FormFeedback success={saved} error={put.error} />
        <Button type="submit" disabled={put.isPending}>
          {t('loyalty.saveRules')}
        </Button>
      </form>
    </Card>
  )
}

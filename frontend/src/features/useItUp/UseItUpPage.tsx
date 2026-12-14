import { CalendarClock, ChefHat, Sparkles, Star } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useUseItUp, useSpecials } from '@/api/hooks/useItUp'
import type { UseItUpDish, UseItUpItem } from '@/api/proposed'
import { Money, Qty } from '@/components/common/Money'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState } from '@/components/common/States'
import { StatusTabs } from '@/components/common/StatusTabs'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { useLang } from '@/i18n'
import { formatDate, formatNumber, formatPct, localized } from '@/lib/format'
import { DishIdeasSection } from './DishIdeasSection'
import { SpecialForm } from './SpecialForm'
import { PastSpecials, TodaySpecials } from './Specials'

const DAYS = ['2', '3', '5'] as const

/** Stock the forecast will not use before it expires, and dishes that can use it (FE-8). */
export function UseItUpPage() {
  const { t } = useTranslation()
  const [days, setDays] = useState<(typeof DAYS)[number]>('3')
  const data = useUseItUp(Number(days))
  const specials = useSpecials()
  const [picked, setPicked] = useState<{ item: UseItUpItem; dish: UseItUpDish } | null>(null)
  const items = data.data?.items ?? []

  return (
    <>
      <PageHeader
        title={t('nav.useItUp')}
        description={t('useItUp.description')}
        actions={
          <StatusTabs
            label={t('useItUp.window')}
            value={days}
            onChange={setDays}
            options={DAYS.map((d) => ({ value: d, label: t('useItUp.days', { count: Number(d) }) }))}
          />
        }
      />
      <div className="flex flex-col gap-6">
        {data.isPending ? (
          <Skeleton className="h-64 w-full" />
        ) : data.isError ? (
          <ErrorState error={data.error} onRetry={() => void data.refetch()} />
        ) : (
          <>
            <Card className="flex flex-wrap items-baseline justify-between gap-2 bg-brand-800 p-5 text-cream-50">
              <span className="text-sm text-cream-300">
                {t('useItUp.atRiskTotal')} · {t('useItUp.ingredients', { count: items.length })}
              </span>
              <Money value={data.data.at_risk_value} className="text-3xl font-bold text-cream-500" />
            </Card>
            {items.length === 0 ? (
              <Card>
                <EmptyState message={t('useItUp.empty')} />
              </Card>
            ) : (
              <ul className="flex flex-col gap-4">
                {items.map((item) => (
                  <AtRiskCard key={item.batch_id} item={item} onPick={(dish) => setPicked({ item, dish })} />
                ))}
              </ul>
            )}
          </>
        )}

        <TodaySpecials specials={specials} />
        <DishIdeasSection ingredientIds={items.map((i) => i.ingredient.id)} />
        <PastSpecials specials={specials} />
      </div>

      <Dialog open={picked !== null} onClose={() => setPicked(null)} title={t('useItUp.makeSpecial')}>
        {picked && <SpecialForm item={picked.item} dish={picked.dish} onDone={() => setPicked(null)} />}
      </Dialog>
    </>
  )
}

function AtRiskCard({ item, onPick }: { item: UseItUpItem; onPick: (dish: UseItUpDish) => void }) {
  const { t } = useTranslation()
  const lang = useLang()
  const unit = item.ingredient.unit
  return (
    <li>
      <Card className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="text-lg font-semibold text-ink">{localized(item.ingredient.name, lang)}</h2>
            <p className="flex items-center gap-1.5 text-xs text-muted">
              <CalendarClock className="size-3.5" aria-hidden />
              {item.days_to_expiry <= 0
                ? t('useItUp.expiresToday')
                : t('useItUp.expiresIn', { count: item.days_to_expiry, date: formatDate(item.expires_at, lang, { weekday: 'short', day: 'numeric', month: 'short' }) })}
            </p>
          </div>
          <div className="text-end">
            <div className="text-xs text-muted">{t('useItUp.atRisk')}</div>
            <div className="flex items-baseline gap-2">
              <Qty value={item.at_risk_qty} unit={unit} className="text-xl font-bold text-danger" />
              <Money value={item.at_risk_value} className="text-sm text-muted" />
            </div>
            <div className="text-xs text-muted">
              {t('useItUp.ofBatch')} <Qty value={item.batch_qty} unit={unit} />
            </div>
          </div>
        </div>

        {item.dishes.length === 0 ? (
          <p className="rounded-[var(--radius-control)] bg-cream-100 p-3 text-sm text-muted">{t('useItUp.noDishes')}</p>
        ) : (
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-medium text-ink">{t('useItUp.dishesTitle')}</h3>
            <ul className="grid gap-2 md:grid-cols-2">
              {item.dishes.map((d) => (
                <li key={d.menu_item.id} className="flex flex-col gap-2 rounded-[var(--radius-control)] border border-line p-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-medium text-ink">{localized(d.menu_item.name, lang)}</span>
                    {d.special_id !== null && (
                      <Badge tone="success">
                        <Star className="size-3" aria-hidden /> {t('useItUp.isSpecial')}
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm text-ink">
                    {t('useItUp.sellExtra', { count: d.extra_portions })}{' '}
                    <span className="text-muted">{t('useItUp.usual', { count: d.usual_per_day, value: formatNumber(d.usual_per_day, lang, 1) })}</span>
                  </p>
                  <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                    <div className="flex gap-1">
                      <dt>{t('useItUp.perPlate')}</dt>
                      <dd>
                        <Qty value={d.qty_per_portion} unit={unit} />
                      </dd>
                    </div>
                    <div className="flex gap-1">
                      <dt>{t('useItUp.margin')}</dt>
                      <dd>
                        <Money value={d.margin_per_plate} />
                      </dd>
                    </div>
                    <div className="flex gap-1">
                      <dt>{t('useItUp.foodCost')}</dt>
                      <dd className="tabular">{formatPct(d.food_cost_pct, lang)}</dd>
                    </div>
                  </dl>
                  {d.special_id === null && (
                    <Button size="sm" variant="secondary" className="self-start" onClick={() => onPick(d)}>
                      <ChefHat className="size-4" aria-hidden />
                      {t('useItUp.makeSpecial')}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="flex items-center gap-1.5 text-xs text-muted">
          <Sparkles className="size-3.5" aria-hidden />
          {t('useItUp.howCounted')}
        </p>
      </Card>
    </li>
  )
}

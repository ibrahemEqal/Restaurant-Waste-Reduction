import { CalendarClock } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useExpiring } from '@/api/hooks/inventory'
import type { ExpiringBatch } from '@/api/types'
import { ChartCard } from '@/components/common/ChartCard'
import { Money, Qty } from '@/components/common/Money'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useLang } from '@/i18n'
import { localized } from '@/lib/format'

const DAYS = 3

export function ExpiringSection() {
  const { t } = useTranslation()
  const expiring = useExpiring(DAYS)
  const [showSafe, setShowSafe] = useState(false)
  const items = expiring.data?.items ?? []
  const atRisk = items.filter((e) => e.at_risk_qty > 0)
  const safe = items.filter((e) => e.at_risk_qty <= 0)

  return (
    <ChartCard
      title={t('inventory.expiringTitle')}
      description={t('inventory.expiringBody', { count: DAYS })}
      query={expiring}
      isEmpty={items.length === 0}
      skeletonClassName="h-40"
    >
      {items.length === 0 ? null : (
        <div className="flex flex-col gap-4">
          {atRisk.length > 0 && (
            <ul className="grid gap-3 lg:grid-cols-2">
              {atRisk.map((e) => (
                <AtRiskCard key={e.batch.id} item={e} />
              ))}
            </ul>
          )}
          {safe.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
                <span>{t('inventory.safeCount', { count: safe.length })}</span>
                <Button variant="ghost" size="sm" onClick={() => setShowSafe((v) => !v)} aria-expanded={showSafe}>
                  {t(showSafe ? 'inventory.hideSafe' : 'inventory.showSafe')}
                </Button>
              </div>
              {showSafe && (
                <ul className="divide-y divide-line rounded-[var(--radius-control)] border border-line">
                  {safe.map((e) => (
                    <SafeRow key={e.batch.id} item={e} />
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </ChartCard>
  )
}

function ExpiresIn({ days }: { days: number }) {
  const { t } = useTranslation()
  return <>{days < 0 ? t('inventory.expiredAgo', { count: -days }) : t('inventory.expiresIn', { count: days })}</>
}

function AtRiskCard({ item }: { item: ExpiringBatch }) {
  const { t } = useTranslation()
  const lang = useLang()
  const unit = item.ingredient.unit
  return (
    <li className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-warning/40 bg-warning/5 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="font-semibold text-ink">{localized(item.ingredient.name, lang)}</div>
          <div className="mt-0.5 inline-flex items-center gap-1 text-sm text-warning">
            <CalendarClock className="size-4" aria-hidden />
            <ExpiresIn days={item.batch.days_to_expiry} />
          </div>
        </div>
        <div className="text-end">
          <div className="text-xs text-muted">{t('inventory.atRisk')}</div>
          <Money value={item.at_risk_qty * item.batch.unit_cost} className="text-lg font-bold text-danger" />
          <div className="text-xs text-muted">
            <Qty value={item.at_risk_qty} unit={unit} />
          </div>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <div>
          <dt className="text-xs text-muted">{t('inventory.remaining')}</dt>
          <dd className="font-medium">
            <Qty value={item.batch.qty_remaining} unit={unit} /> · <Money value={item.value} />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">{t('inventory.need')}</dt>
          <dd className="font-medium">
            <Qty value={item.forecast_need_until_expiry} unit={unit} />
          </dd>
        </div>
      </dl>
      <p className="text-sm text-ink">{localized(item.suggestion, lang)}</p>
      {item.use_in.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted">{t('inventory.useIn')}</span>
          {item.use_in.map((m) => (
            <Badge key={m.id} tone="brand">
              {localized(m.name, lang)}
            </Badge>
          ))}
        </div>
      )}
    </li>
  )
}

function SafeRow({ item }: { item: ExpiringBatch }) {
  const lang = useLang()
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2 text-sm">
      <span className="font-medium">{localized(item.ingredient.name, lang)}</span>
      <span className="flex items-center gap-3 text-muted">
        <Qty value={item.batch.qty_remaining} unit={item.ingredient.unit} />
        <span className="text-warning">
          <ExpiresIn days={item.batch.days_to_expiry} />
        </span>
      </span>
    </li>
  )
}

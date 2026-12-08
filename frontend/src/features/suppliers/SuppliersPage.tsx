import { CheckCircle2, Info, Truck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useSupplierAnalytics } from '@/api/hooks/business'
import type { SupplierComparison, SupplierStats } from '@/api/proposed'
import { ChartCard } from '@/components/common/ChartCard'
import { Money, Qty } from '@/components/common/Money'
import { PageHeader } from '@/components/common/PageHeader'
import { PeriodPicker } from '@/components/common/PeriodPicker'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { useLang, type Lang } from '@/i18n'
import { formatMoney, formatPct, localized, unitLabel } from '@/lib/format'
import { usePeriod } from '@/lib/period'
import { cn } from '@/lib/utils'

/** Supplier scorecards and the true cost of each ingredient after spoilage (FE-6.1). */
export function SuppliersPage() {
  const { t } = useTranslation()
  const lang = useLang()
  const { preset, period, setPreset } = usePeriod()
  const data = useSupplierAnalytics(period)
  const d = data.data

  return (
    <>
      <PageHeader title={t('nav.suppliers')} description={t('suppliers.description')} actions={<PeriodPicker value={preset} onChange={setPreset} />} />
      <div className="flex flex-col gap-6">
        <ChartCard title={t('suppliers.compareTitle')} description={t('suppliers.compareBody')} query={data} isEmpty={!d?.comparisons.length} skeletonClassName="h-48">
          {d && (
            <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
              {d.comparisons.map((c) => (
                <ComparisonCard key={c.ingredient.id} c={c} lang={lang} />
              ))}
            </div>
          )}
          <p className="mt-4 flex gap-2 text-xs text-muted">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {t('suppliers.formula')}
          </p>
        </ChartCard>

        <ChartCard title={t('suppliers.scorecardTitle')} description={t('suppliers.scorecardBody')} query={data} isEmpty={!d?.suppliers.length} skeletonClassName="h-64">
          {d && (
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {d.suppliers.map((s) => (
                <ScoreCard key={s.supplier.id} s={s} lang={lang} />
              ))}
            </ul>
          )}
        </ChartCard>
      </div>
    </>
  )
}

function ComparisonCard({ c, lang }: { c: SupplierComparison; lang: Lang }) {
  const { t } = useTranslation()
  const unit = unitLabel(c.ingredient.unit, lang)
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold text-ink">{localized(c.ingredient.name, lang)}</h3>
        <span className="text-xs text-muted">
          {t('suppliers.monthlyQty')} <Qty value={c.monthly_qty} unit={c.ingredient.unit} />
        </span>
      </div>
      <ul className="flex flex-col gap-2">
        {c.options.map((o) => {
          const best = o.supplier.id === c.best_supplier_id
          return (
            <li key={o.supplier.id} className={cn('rounded-[var(--radius-control)] border p-3 text-sm', best ? 'border-success/40 bg-success/5' : 'border-line')}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-ink">{localized(o.supplier.name, lang)}</span>
                <span className="flex items-center gap-1.5">
                  <Badge tone="neutral">{t('suppliers.share', { value: formatPct(o.share, lang) })}</Badge>
                  {best && (
                    <Badge tone="success">
                      <CheckCircle2 className="size-3" aria-hidden />
                      {t('suppliers.best')}
                    </Badge>
                  )}
                </span>
              </div>
              <dl className="mt-2 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <dt className="text-muted">{t('suppliers.price')}</dt>
                  <dd className="tabular text-ink">
                    {formatMoney(o.avg_unit_cost, lang)}/{unit}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">{t('suppliers.spoilage')}</dt>
                  <dd className={cn('tabular', o.spoilage_rate >= 0.08 ? 'text-danger' : 'text-ink')}>{formatPct(o.spoilage_rate, lang)}</dd>
                </div>
                <div>
                  <dt className="text-muted">{t('suppliers.trueCost')}</dt>
                  <dd className="tabular font-semibold text-ink">
                    {formatMoney(o.true_cost_per_usable_unit, lang)}/{unit}
                  </dd>
                </div>
              </dl>
            </li>
          )
        })}
      </ul>
      {c.monthly_saving_if_switched > 0 ? (
        <p className="text-sm text-ink">
          {t('suppliers.saving')} <Money value={c.monthly_saving_if_switched} className="font-semibold text-success" />{' '}
          <span className="text-xs text-muted">({t('suppliers.estimate')})</span>
        </p>
      ) : (
        <p className="text-sm text-muted">{t('suppliers.alreadyBest')}</p>
      )}
    </Card>
  )
}

function ScoreCard({ s, lang }: { s: SupplierStats; lang: Lang }) {
  const { t } = useTranslation()
  const metrics = [
    { key: 'onTime', value: s.on_time_rate, bad: s.on_time_rate < 0.9 },
    { key: 'rejection', value: s.rejection_rate, bad: s.rejection_rate >= 0.03 },
    { key: 'spoilage', value: s.spoilage_rate, bad: s.spoilage_rate >= 0.06 },
  ] as const
  return (
    <li>
      <Card className="flex h-full flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <span className="flex items-center gap-2 font-semibold text-ink">
            <Truck className="size-4 text-brand-700" aria-hidden />
            {localized(s.supplier.name, lang)}
          </span>
          <Money value={s.purchased_value} className="text-sm font-semibold" />
        </div>
        <p className="text-xs text-muted">{t('suppliers.deliveries', { count: s.deliveries })}</p>
        <dl className="grid grid-cols-3 gap-2 text-xs">
          {metrics.map((m) => (
            <div key={m.key}>
              <dt className="text-muted">{t(`suppliers.${m.key}`)}</dt>
              <dd className={cn('tabular text-base font-semibold', m.bad ? 'text-danger' : 'text-ink')}>{formatPct(m.value, lang)}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </li>
  )
}

import { HandHeart, Info, Leaf, Scale } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useImpact } from '@/api/hooks/business'
import { ChartCard } from '@/components/common/ChartCard'
import { PageHeader } from '@/components/common/PageHeader'
import { PeriodPicker } from '@/components/common/PeriodPicker'
import { ShareBars } from '@/components/common/ShareBars'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useLang } from '@/i18n'
import { formatNumber, formatPct, localized } from '@/lib/format'
import { usePeriod } from '@/lib/period'

/** Environmental footprint of waste: kg and estimated CO₂e, plus what food rescue saved (FE-6.2). */
export function ImpactPage() {
  const { t } = useTranslation()
  const lang = useLang()
  const { preset, period, setPreset } = usePeriod()
  const impact = useImpact(period)
  const d = impact.data
  const kg = (v: number) => `${formatNumber(v, lang, 1)} ${t('units.kg')}`
  const change = (now: number, before: number) => (before ? formatPct((now - before) / before, lang, { signed: true }) : null)

  const withFactor = d?.rows.filter((r) => r.co2e_kg !== null) ?? []
  const noFactor = d?.rows.filter((r) => r.co2e_kg === null) ?? []
  const totalCo2 = d?.co2e_kg ?? 0

  return (
    <>
      <PageHeader title={t('nav.impact')} description={t('impact.description')} actions={<PeriodPicker value={preset} onChange={setPreset} />} />
      <div className="flex flex-col gap-6">
        <section className="grid gap-4 md:grid-cols-3">
          <Stat icon={<Scale className="size-4" aria-hidden />} label={t('impact.wasteKg')} loading={impact.isPending}>
            {d && (
              <>
                <span className="tabular text-3xl font-bold text-ink">{kg(d.waste_kg)}</span>
                {change(d.waste_kg, d.previous_waste_kg) && <span className="text-xs text-muted">{t('impact.vsPrevious', { value: change(d.waste_kg, d.previous_waste_kg) })}</span>}
              </>
            )}
          </Stat>
          <Stat icon={<Leaf className="size-4" aria-hidden />} label={t('impact.co2e')} loading={impact.isPending}>
            {d && (
              <>
                <span className="tabular text-3xl font-bold text-ink">{kg(d.co2e_kg)}</span>
                <span className="text-xs text-muted">
                  {t('impact.co2eUnit')}
                  {change(d.co2e_kg, d.previous_co2e_kg) && ` · ${t('impact.vsPrevious', { value: change(d.co2e_kg, d.previous_co2e_kg) })}`}
                </span>
              </>
            )}
          </Stat>
          <Stat icon={<HandHeart className="size-4" aria-hidden />} label={t('impact.rescued')} loading={impact.isPending}>
            {d && (
              <>
                <span className="tabular text-3xl font-bold text-success">{kg(d.rescued_kg)}</span>
                <span className="text-xs text-muted">{t('impact.rescuedCo2', { value: kg(d.rescued_co2e_kg) })}</span>
                <Link to="/rescue" className="text-xs font-medium text-brand-700 underline-offset-2 hover:underline">
                  {t('impact.toRescue')}
                </Link>
              </>
            )}
          </Stat>
        </section>

        <div className="grid gap-6 xl:grid-cols-3 [&>*]:min-w-0">
          <ChartCard title={t('impact.byIngredient')} description={t('impact.byIngredientBody')} query={impact} isEmpty={!withFactor.length} className="xl:col-span-2">
            <ShareBars
              barClassName="bg-success"
              rows={withFactor.slice(0, 10).map((r) => ({
                key: String(r.ingredient.id),
                label: localized(r.ingredient.name, lang),
                share: totalCo2 ? (r.co2e_kg ?? 0) / totalCo2 : 0,
                value: <span className="tabular text-sm font-semibold text-ink">{kg(r.co2e_kg ?? 0)}</span>,
                detail: t('impact.rowDetail', { kg: kg(r.waste_kg), group: localized(r.food_group, lang), factor: formatNumber(r.factor ?? 0, lang, 1) }),
              }))}
            />
          </ChartCard>

          <Card className="flex flex-col gap-3 p-5">
            <h2 className="font-semibold text-ink">{t('impact.methodTitle')}</h2>
            <p className="text-sm text-muted">{t('impact.methodBody')}</p>
            {d && (
              <p className="flex gap-2 rounded-[var(--radius-control)] bg-cream-100 p-3 text-xs text-ink">
                <Info className="mt-0.5 size-3.5 shrink-0 text-cream-600" aria-hidden />
                <span>
                  {t('impact.source')} <bdi dir="ltr">{d.factor_source}</bdi>
                </span>
              </p>
            )}
            {noFactor.length > 0 && (
              <div className="text-sm">
                <h3 className="mb-1 font-medium text-ink">{t('impact.noFactor')}</h3>
                <p className="text-xs text-muted">{noFactor.map((r) => localized(r.ingredient.name, lang)).join(lang === 'ar' ? '، ' : ', ')}</p>
              </div>
            )}
          </Card>
        </div>
      </div>
    </>
  )
}

function Stat({ icon, label, loading, children }: { icon: ReactNode; label: string; loading: boolean; children: ReactNode }) {
  return (
    <Card className="flex flex-col gap-2 p-5">
      <span className="flex items-center gap-2 text-sm font-medium text-muted">
        {icon}
        {label}
      </span>
      {loading ? <Skeleton className="h-9 w-32" /> : children}
    </Card>
  )
}

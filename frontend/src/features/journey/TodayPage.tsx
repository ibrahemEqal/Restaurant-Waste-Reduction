import { ArrowLeft, CalendarClock, ChevronLeft, ClipboardCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useConsumption, useOverview } from '@/api/hooks/analytics'
import { useExpiring } from '@/api/hooks/inventory'
import { Money, Qty } from '@/components/common/Money'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { canInvestigate, investigationLink, readCases, useInvestigationContext } from '@/features/investigation/cases'
import { useLang } from '@/i18n'
import { formatDate, formatQty, localized } from '@/lib/format'
import { usePresetPeriod } from '@/lib/period'

const detailLink = 'inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand-800 underline decoration-brand-600/40 underline-offset-4 hover:decoration-brand-800'

export function TodayPage() {
  const { t } = useTranslation()
  const lang = useLang()
  const period = usePresetPeriod(7)
  const { scope } = useInvestigationContext()
  const { from, to } = period
  const overview = useOverview(period)
  const consumption = useConsumption(period)
  const expiring = useExpiring()
  const waste = overview.isPlaceholderData ? undefined : overview.data
  const usage = consumption.isPlaceholderData ? undefined : consumption.data
  const batches = [...(expiring.data?.items ?? [])]
    .filter(({ batch }) => batch.qty_remaining > 0 && batch.days_to_expiry >= 0)
    .sort((a, b) => a.batch.days_to_expiry - b.batch.days_to_expiry || b.value - a.value)
  const urgent = batches.find(({ batch }) => batch.days_to_expiry <= 1)
  const measured = (usage?.rows ?? []).filter((row) => row.data_quality === 'measured')
  const reviewed = new Set(readCases(scope).filter((item) =>
    item.completed && item.period.from === from && item.period.to === to,
  ).map((item) => item.ingredient.id))
  const variance = measured.filter((row) => row.status !== 'ok' && canInvestigate(row) && !reviewed.has(row.ingredient.id))
    .sort((a, b) => b.unexplained_cost - a.unexplained_cost)[0]
  const priorityPending = !urgent && (expiring.isPending || consumption.isPending || consumption.isPlaceholderData ||
    (!variance && overview.isPending))
  const incomplete = expiring.isError || consumption.isError || overview.isError
  const wasteCost = waste?.kpis.waste_cost.value
  const hasWaste = !!waste && (waste.kpis.waste_cost.value !== 0 || waste.top_waste_ingredients.length > 0)
  const periodLabel = t('journey.today.dateRange', { from: formatDate(from, lang), to: formatDate(to, lang) })

  const priority = urgent ? {
    title: t('journey.today.urgentTitle', { ingredient: localized(urgent.ingredient.name, lang) }),
    body: t('journey.today.urgentBody', {
      qty: formatQty(urgent.batch.qty_remaining, urgent.ingredient.unit, lang),
      date: formatDate(urgent.batch.expires_at, lang),
    }),
    action: t('journey.today.reviewExpiry'), path: '/inventory',
  } : variance ? {
    title: t('journey.today.varianceTitle', { ingredient: localized(variance.ingredient.name, lang) }),
    body: t('journey.today.varianceBody', { qty: formatQty(variance.unexplained_qty, variance.ingredient.unit, lang) }),
    action: t('investigation.open'), path: investigationLink(variance.ingredient.id, period),
  } : usage && !measured.length ? {
    title: t('journey.today.countTitle'), body: t('journey.today.countBody'),
    action: t('journey.today.recordCount'), path: '/entry?tab=count',
  } : (waste?.pending_recommendations ?? 0) > 0 ? {
    title: t('journey.today.recommendTitle'), body: t('journey.today.recommendBody'),
    action: t('journey.today.reviewRecommendations'), path: '/insights?section=act',
  } : incomplete ? {
    title: t('journey.today.partialTitle'), body: t('journey.today.partialBody'),
    action: t('journey.today.openActions'), path: '/act',
  } : {
    title: t('journey.today.calmTitle'), body: t('journey.today.calmBody'),
    action: t('journey.today.recordWaste'), path: '/waste',
  }

  return (
    <>
      <PageHeader title={t('journey.nav.today')} />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-6">
        <div className="grid gap-4 lg:gap-6">
          <Card className="border-brand-100 bg-brand-50 p-5 sm:p-7">
            <section aria-labelledby="today-priority">
              <div className="flex items-center gap-2 text-brand-800">
                <ClipboardCheck className="size-5" aria-hidden />
                <h2 id="today-priority" className="text-sm font-semibold">{t('journey.today.nextAction')}</h2>
              </div>
              {priorityPending ? (
                <Skeleton className="mt-3 h-22 w-full" role="status" aria-label={t('common.loading')} />
              ) : (
                <>
                  <h3 className="mt-2 text-xl font-bold">{priority.title}</h3>
                  <p className="mt-2 max-w-prose text-sm text-muted">{priority.body}</p>
                  {incomplete && (urgent || variance || (waste?.pending_recommendations ?? 0) > 0) && (
                    <p className="mt-2 text-sm text-muted">{t('journey.today.partialBody')}</p>
                  )}
                  <Link to={priority.path}
                    className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-brand-800 px-4 py-2 text-center font-semibold text-cream-50 hover:bg-brand-700 sm:w-auto">
                    {priority.action}
                    <ArrowLeft className="size-4 shrink-0 ltr:rotate-180" aria-hidden />
                  </Link>
                </>
              )}
            </section>
          </Card>
        </div>

        <div className="grid gap-4 lg:gap-6">
          <section aria-labelledby="today-waste" className="rounded-[var(--radius-hero)] border border-line bg-surface p-5 text-ink sm:p-7">
            <h2 id="today-waste" className="text-base font-semibold">{t('journey.today.wasteCost')}</h2>
            <p className="mt-1 text-sm text-muted">{periodLabel}</p>
            {overview.isError ? (
              <div className="mt-3 flex flex-wrap items-center gap-2" role="alert">
                <p>{t('journey.today.wasteError')}</p>
                <Button variant="ghost" className="min-h-11 underline focus-visible:outline-cream-500" onClick={() => void overview.refetch()}>{t('common.retry')}</Button>
              </div>
            ) : !waste ? (
              <Skeleton className="mt-3 h-11 w-44" role="status" aria-label={t('common.loading')} />
            ) : hasWaste && wasteCost !== undefined ? (
              <div className="mt-2 text-[clamp(2rem,7vw,3.65rem)] font-bold leading-tight" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
                <Money value={wasteCost} />
              </div>
            ) : (
              <p className="mt-3 text-lg font-semibold">{t('journey.today.noWaste')}</p>
            )}
            <p className="mt-2 text-sm text-muted">{t('journey.today.recordedOnly')}</p>
            <Link to="/overview?days=7" className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand-800 underline underline-offset-4 focus-visible:outline-cream-500">
              {t('journey.today.viewBreakdown')}
              <ChevronLeft className="size-4 ltr:rotate-180" aria-hidden />
            </Link>
          </section>
        <Card className="p-5 sm:p-6">
          <section aria-labelledby="today-expiry">
            <div className="flex items-center gap-3">
              <CalendarClock className="size-5 shrink-0 text-brand-700" aria-hidden />
              <h2 id="today-expiry" className="text-lg font-bold">{t('journey.today.expiryTitle')}</h2>
            </div>
            {expiring.isError ? (
              <div className="mt-3" role="alert">
                <p className="text-sm text-muted">{t('journey.today.expiryError')}</p>
                <Button variant="ghost" className="min-h-11" onClick={() => void expiring.refetch()}>{t('common.retry')}</Button>
              </div>
            ) : expiring.isPending ? (
              <Skeleton className="mt-3 h-16 w-full" role="status" aria-label={t('common.loading')} />
            ) : batches.length ? (
              <ul className="mt-3 divide-y divide-line">
                {batches.slice(0, 3).map(({ batch, ingredient }) => (
                  <li key={batch.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-3">
                    <div>
                      <p className="font-semibold">{localized(ingredient.name, lang)}</p>
                      <p className="text-sm text-muted">{formatDate(batch.expires_at, lang)}</p>
                    </div>
                    <Qty value={batch.qty_remaining} unit={ingredient.unit} className="text-sm text-muted" />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-muted">{t('journey.today.noExpiry')}</p>
            )}
            <Link to="/inventory" className={detailLink}>
              {t('journey.today.viewInventory')}
              <ChevronLeft className="size-4 ltr:rotate-180" aria-hidden />
            </Link>
          </section>
        </Card>
        </div>
      </div>
    </>
  )
}

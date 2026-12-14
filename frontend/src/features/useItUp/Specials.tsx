import type { UseQueryResult } from '@tanstack/react-query'
import { CheckCircle2, Star } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ApiClientError } from '@/api/client'
import { useEndSpecial } from '@/api/hooks/useItUp'
import type { Special } from '@/api/proposed'
import { Money, Qty } from '@/components/common/Money'
import { ErrorState } from '@/components/common/States'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useLang } from '@/i18n'
import { formatDate, formatNumber, formatPct, localized } from '@/lib/format'

type SpecialsQuery = UseQueryResult<Special[]>

/** Today's active specials with an "end and measure" action (FE-8.2, FE-8.4). */
export function TodaySpecials({ specials }: { specials: SpecialsQuery }) {
  const { t } = useTranslation()
  const lang = useLang()
  const end = useEndSpecial()
  const active = (specials.data ?? []).filter((s) => s.status === 'active')

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-ink">{t('useItUp.openSpecials')}</h2>
      {specials.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : specials.isError ? (
        <ErrorState error={specials.error} onRetry={() => void specials.refetch()} />
      ) : active.length === 0 ? (
        <Card className="p-5 text-sm text-muted">{t('useItUp.noSpecials')}</Card>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {active.map((s) => (
            <li key={s.id}>
              <Card className="flex flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 font-semibold text-ink">
                      <Star className="size-4 text-warning" aria-hidden />
                      {localized(s.menu_item.name, lang)}
                    </div>
                    {s.ingredient && <p className="text-xs text-muted">{t('useItUp.uses', { ingredient: localized(s.ingredient.name, lang) })}</p>}
                  </div>
                  <span className="flex flex-col items-end">
                    <Money value={s.special_price} className="font-bold text-ink" />
                    {s.discount_pct > 0 && <span className="text-xs text-success">−{formatPct(s.discount_pct, lang)}</span>}
                  </span>
                </div>
                <p className="text-sm text-muted">{formatDate(s.date, lang, { day: 'numeric', month: 'short' })} · {t('useItUp.targetPlates', { count: s.target_portions })}</p>
                <Button size="sm" variant="secondary" className="self-start" disabled={end.isPending} onClick={() => end.mutate(s.id)}>
                  <CheckCircle2 className="size-4" aria-hidden />
                  {t('useItUp.endSpecial')}
                </Button>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {end.isError && (
        <p role="alert" className="text-sm text-danger">
          {end.error instanceof ApiClientError ? end.error.userMessage(lang) : t('common.error')}
        </p>
      )}
    </section>
  )
}

/** Ended specials and what they saved, measured from their sales (FE-8.4). */
export function PastSpecials({ specials }: { specials: SpecialsQuery }) {
  const { t } = useTranslation()
  const lang = useLang()
  const ended = (specials.data ?? []).filter((s) => s.status === 'ended' && s.result)
  if (!ended.length) return null
  const saved = ended.reduce((sum, s) => sum + (s.result?.value_saved ?? 0), 0)

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-ink">{t('useItUp.pastSpecials')}</h2>
        <span className="text-sm text-muted">
          {t('useItUp.savedTotal')} <Money value={saved} className="font-semibold text-success" />
        </span>
      </div>
      <ul className="flex flex-col gap-2">
        {ended.map((s) => (
          <li key={s.id}>
            <Card className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
              <div className="min-w-0">
                <div className="font-medium text-ink">{localized(s.menu_item.name, lang)}</div>
                <div className="text-xs text-muted">{formatDate(s.date, lang, { weekday: 'short', day: 'numeric', month: 'short' })}</div>
              </div>
              {s.result && (
                <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
                  <div>
                    <dt className="text-muted">{t('useItUp.sold')}</dt>
                    <dd className="tabular font-semibold text-ink">
                      {formatNumber(s.result.portions_sold, lang)} / {formatNumber(s.target_portions, lang)}
                    </dd>
                  </div>
                  {s.ingredient && (
                    <div>
                      <dt className="text-muted">{t('useItUp.used', { ingredient: localized(s.ingredient.name, lang) })}</dt>
                      <dd className="font-semibold text-ink">
                        <Qty value={s.result.qty_used} unit={s.ingredient.unit} />
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">{t('useItUp.saved')}</dt>
                    <dd>
                      <Money value={s.result.value_saved} className="font-semibold text-success" />
                    </dd>
                  </div>
                </dl>
              )}
              <Badge tone="neutral">{t('useItUp.ended')}</Badge>
            </Card>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">{t('useItUp.savedNote')}</p>
    </section>
  )
}

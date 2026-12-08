import { HandHeart, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ApiClientError } from '@/api/client'
import { usePatchRescueOffer, useRescueOffers, useRescuePartners } from '@/api/hooks/business'
import type { RescueOffer, RescueStatus } from '@/api/proposed'
import { Money, Qty } from '@/components/common/Money'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState } from '@/components/common/States'
import { StatusTabs } from '@/components/common/StatusTabs'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Select } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { useLang } from '@/i18n'
import { formatDate, formatNumber, localized } from '@/lib/format'
import { RescueOfferForm } from './RescueOfferForm'

const TONE: Record<RescueStatus, 'info' | 'warning' | 'success' | 'neutral'> = { open: 'info', reserved: 'warning', picked_up: 'success', expired: 'neutral' }
type Filter = 'active' | 'all' | RescueStatus

/** Offer safe surplus food to local partners and track what was collected (FE-6.3). */
export function RescuePage() {
  const { t } = useTranslation()
  const lang = useLang()
  const offers = useRescueOffers()
  const partners = useRescuePartners()
  const [creating, setCreating] = useState(false)
  const [filter, setFilter] = useState<Filter>('active')
  const all = offers.data?.items ?? []
  const rows = all.filter((o) => (filter === 'all' ? true : filter === 'active' ? o.status === 'open' || o.status === 'reserved' : o.status === filter))
  const s = offers.data?.summary

  return (
    <>
      <PageHeader
        title={t('nav.rescue')}
        description={t('rescue.description')}
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" aria-hidden />
            {t('rescue.new')}
          </Button>
        }
      />
      <div className="flex flex-col gap-6">
        <section className="grid gap-4 sm:grid-cols-3">
          {(
            [
              ['pickedUp', s ? formatNumber(s.picked_up, lang) : null],
              ['rescuedKg', s ? `${formatNumber(s.rescued_kg, lang, 1)} ${t('units.kg')}` : null],
              ['rescuedValue', s ? <Money key="v" value={s.rescued_value} /> : null],
            ] as const
          ).map(([key, value]) => (
            <Card key={key} className="flex flex-col gap-1 p-5">
              <span className="text-sm text-muted">{t(`rescue.${key}`)}</span>
              {value === null ? <Skeleton className="h-8 w-24" /> : <span className="tabular text-2xl font-bold text-ink">{value}</span>}
            </Card>
          ))}
        </section>
        <p className="-mt-3 text-xs text-muted">
          {t('rescue.impactHint')}{' '}
          <Link to="/impact" className="font-medium text-brand-700 underline-offset-2 hover:underline">
            {t('nav.impact')}
          </Link>
        </p>

        <div className="grid gap-6 xl:grid-cols-3 [&>*]:min-w-0">
          <div className="flex flex-col gap-4 xl:col-span-2">
            <StatusTabs
              label={t('rescue.filter')}
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'active' as Filter, label: t('rescue.active'), count: all.filter((o) => o.status === 'open' || o.status === 'reserved').length },
                { value: 'picked_up' as Filter, label: t('rescue.status.picked_up') },
                { value: 'expired' as Filter, label: t('rescue.status.expired') },
                { value: 'all' as Filter, label: t('rescue.all'), count: all.length },
              ]}
            />
            {offers.isPending ? (
              <Skeleton className="h-40 w-full" />
            ) : offers.isError ? (
              <ErrorState error={offers.error} onRetry={() => void offers.refetch()} />
            ) : rows.length === 0 ? (
              <Card>
                <EmptyState message={t('rescue.none')} />
              </Card>
            ) : (
              <ul className="flex flex-col gap-3">
                {rows.map((o) => (
                  <OfferRow key={o.id} offer={o} />
                ))}
              </ul>
            )}
          </div>

          <Card className="flex flex-col gap-3 self-start p-5">
            <h2 className="flex items-center gap-2 font-semibold text-ink">
              <HandHeart className="size-4 text-brand-700" aria-hidden />
              {t('rescue.partners')}
            </h2>
            {partners.isPending ? (
              <Skeleton className="h-24 w-full" />
            ) : (
              <ul className="flex flex-col gap-3 text-sm">
                {(partners.data ?? []).map((p) => (
                  <li key={p.id} className="border-b border-line pb-3 last:border-0 last:pb-0">
                    <div className="font-medium text-ink">{localized(p.name, lang)}</div>
                    <div className="text-xs text-muted">
                      {t(`rescue.kind.${p.kind}`)} · {localized(p.area, lang)} ·{' '}
                      <bdi dir="ltr" className="tabular">
                        {p.pickup_hours}
                      </bdi>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <Link to="/knowledge?doc=rescue-safety" className="text-xs font-medium text-brand-700 underline-offset-2 hover:underline">
              {t('rescue.safetyLink')}
            </Link>
          </Card>
        </div>
      </div>

      <Dialog open={creating} onClose={() => setCreating(false)} title={t('rescue.new')}>
        {creating && <RescueOfferForm onDone={() => setCreating(false)} />}
      </Dialog>
    </>
  )
}

function OfferRow({ offer }: { offer: RescueOffer }) {
  const { t } = useTranslation()
  const lang = useLang()
  const partners = useRescuePartners()
  const patch = usePatchRescueOffer()
  const [partnerId, setPartnerId] = useState('')
  const time = (iso: string) => `${formatDate(iso.slice(0, 10), lang)} ${iso.slice(11, 16)}`

  return (
    <li>
      <Card className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="font-semibold text-ink">
              {localized(offer.ingredient.name, lang)} · <Qty value={offer.qty} unit={offer.ingredient.unit} />
            </div>
            <div className="text-xs text-muted">
              ≈ {formatNumber(offer.est_kg, lang, 1)} {t('units.kg')} · <Money value={offer.value} /> ·{' '}
              {offer.status === 'picked_up' && offer.picked_up_at ? t('rescue.pickedUpAt', { time: time(offer.picked_up_at) }) : t('rescue.pickupBy', { time: time(offer.pickup_by) })}
            </div>
            {offer.partner && <div className="mt-1 text-sm text-ink">{localized(offer.partner.name, lang)}</div>}
            {offer.note && <div className="mt-1 text-xs text-muted">{offer.note}</div>}
          </div>
          <Badge tone={TONE[offer.status]}>{t(`rescue.status.${offer.status}`)}</Badge>
        </div>

        {(offer.status === 'open' || offer.status === 'reserved') && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
            {offer.status === 'open' && (
              <>
                <Select aria-label={t('rescue.partner')} value={partnerId} onChange={(e) => setPartnerId(e.target.value)} className="h-9 w-auto min-w-0 flex-1 sm:flex-none">
                  <option value="">{t('rescue.choosePartner')}</option>
                  {(partners.data ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {localized(p.name, lang)}
                    </option>
                  ))}
                </Select>
                <Button size="sm" disabled={!partnerId || patch.isPending} onClick={() => patch.mutate({ id: offer.id, status: 'reserved', partner_id: Number(partnerId) })}>
                  {t('rescue.reserve')}
                </Button>
              </>
            )}
            {offer.status === 'reserved' && (
              <>
                <Button size="sm" disabled={patch.isPending} onClick={() => patch.mutate({ id: offer.id, status: 'picked_up' })}>
                  {t('rescue.markPickedUp')}
                </Button>
                <Button size="sm" variant="secondary" disabled={patch.isPending} onClick={() => patch.mutate({ id: offer.id, status: 'open' })}>
                  {t('rescue.release')}
                </Button>
              </>
            )}
            <Button size="sm" variant="ghost" disabled={patch.isPending} onClick={() => patch.mutate({ id: offer.id, status: 'expired' })}>
              {t('rescue.markExpired')}
            </Button>
          </div>
        )}
        {patch.isError && (
          <p role="alert" className="text-sm text-danger">
            {patch.error instanceof ApiClientError ? patch.error.userMessage(lang) : t('common.error')}
          </p>
        )}
      </Card>
    </li>
  )
}

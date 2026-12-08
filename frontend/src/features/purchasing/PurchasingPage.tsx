import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { usePurchasing } from '@/api/hooks/forecast'
import type { PurchaseRow } from '@/api/types'
import { Money, Qty } from '@/components/common/Money'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState } from '@/components/common/States'
import { StatusTabs } from '@/components/common/StatusTabs'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useLang } from '@/i18n'
import { formatDate, localized } from '@/lib/format'
import { today } from '@/lib/period'

const HORIZONS = ['3', '7'] as const

export function PurchasingPage() {
  const { t } = useTranslation()
  const [horizon, setHorizon] = useState<(typeof HORIZONS)[number]>('3')
  const data = usePurchasing(Number(horizon))
  const rows = data.data?.rows ?? []

  return (
    <>
      <PageHeader
        title={t('nav.purchasing')}
        description={t('purchasing.description')}
        actions={
          <StatusTabs
            label={t('simulator.horizon')}
            value={horizon}
            onChange={setHorizon}
            options={HORIZONS.map((h) => ({ value: h, label: t('purchasing.horizon', { count: Number(h) }) }))}
          />
        }
      />
      {data.isPending ? (
        <Skeleton className="h-96 w-full" />
      ) : data.isError ? (
        <ErrorState error={data.error} onRetry={() => void data.refetch()} />
      ) : (
        <div className="flex flex-col gap-4">
          <Card className="flex flex-wrap items-baseline justify-between gap-2 bg-brand-800 p-5 text-cream-50">
            <span className="text-sm text-cream-300">
              {t('purchasing.total')} · {t('common.items', { count: rows.length })}
            </span>
            <Money value={data.data.total_cost} className="text-3xl font-bold text-cream-500" />
          </Card>
          {rows.length === 0 ? (
            <Card>
              <EmptyState message={t('purchasing.empty')} />
            </Card>
          ) : (
            <>
              <Card className="hidden overflow-x-auto lg:block">
                <PurchaseTable rows={rows} />
              </Card>
              <div className="flex flex-col gap-3 lg:hidden">
                {rows.map((r) => (
                  <PurchaseCard key={r.ingredient.id} row={r} />
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </>
  )
}

function OrderBy({ date }: { date: string | null }) {
  const { t } = useTranslation()
  const lang = useLang()
  if (!date) return <span className="text-muted">—</span>
  return date <= today() ? <Badge tone="danger">{t('purchasing.today')}</Badge> : <span className="tabular">{formatDate(date, lang, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
}

function PurchaseTable({ rows }: { rows: PurchaseRow[] }) {
  const { t } = useTranslation()
  const lang = useLang()
  return (
    <table className="w-full text-sm">
      <thead className="text-xs text-muted">
        <tr className="border-b border-line">
          <th className="px-4 py-2 text-start font-medium">{t('purchasing.ingredient')}</th>
          <th className="px-3 py-2 text-end font-medium">{t('purchasing.need')}</th>
          <th className="px-3 py-2 text-end font-medium">{t('purchasing.onHand')}</th>
          <th className="px-3 py-2 text-end font-medium">{t('purchasing.expiring')}</th>
          <th className="px-3 py-2 text-end font-medium">{t('purchasing.safety')}</th>
          <th className="px-3 py-2 text-end font-medium">{t('purchasing.order')}</th>
          <th className="px-3 py-2 text-end font-medium">{t('purchasing.cost')}</th>
          <th className="px-3 py-2 text-start font-medium">{t('purchasing.orderBy')}</th>
          <th className="px-4 py-2 text-start font-medium">{t('purchasing.why')}</th>
        </tr>
      </thead>
      <tbody className="tabular">
        {rows.map((r) => {
          const u = r.ingredient.unit
          return (
            <tr key={r.ingredient.id} className="border-b border-line align-top last:border-0">
              <td className="px-4 py-2.5 font-medium text-ink">{localized(r.ingredient.name, lang)}</td>
              <td className="px-3 py-2.5 text-end">
                <Qty value={r.forecast_need} unit={u} />
              </td>
              <td className="px-3 py-2.5 text-end text-muted">
                <Qty value={r.on_hand_qty} unit={u} />
              </td>
              <td className="px-3 py-2.5 text-end text-muted">{r.expiring_before_use > 0 ? <Qty value={r.expiring_before_use} unit={u} className="text-warning" /> : '—'}</td>
              <td className="px-3 py-2.5 text-end text-muted">
                <Qty value={r.safety_stock} unit={u} />
              </td>
              <td className="px-3 py-2.5 text-end font-bold text-brand-800">
                <Qty value={r.recommended_qty} unit={u} />
              </td>
              <td className="px-3 py-2.5 text-end">
                <Money value={r.est_cost} />
              </td>
              <td className="px-3 py-2.5">
                <OrderBy date={r.order_by_date} />
              </td>
              <td className="max-w-xs px-4 py-2.5 text-xs text-muted">{localized(r.reason, lang)}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function PurchaseCard({ row: r }: { row: PurchaseRow }) {
  const { t } = useTranslation()
  const lang = useLang()
  const u = r.ingredient.unit
  return (
    <Card className="flex flex-col gap-2 p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="font-semibold text-ink">{localized(r.ingredient.name, lang)}</span>
        <OrderBy date={r.order_by_date} />
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm text-muted">
          {t('purchasing.order')} <Qty value={r.recommended_qty} unit={u} className="text-lg font-bold text-brand-800" />
        </span>
        <Money value={r.est_cost} className="font-semibold text-ink" />
      </div>
      <dl className="tabular grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-muted">
        <dt>{t('purchasing.need')}</dt>
        <dd className="text-end">
          <Qty value={r.forecast_need} unit={u} />
        </dd>
        <dt>{t('purchasing.onHand')}</dt>
        <dd className="text-end">
          <Qty value={r.on_hand_qty} unit={u} />
        </dd>
        {r.expiring_before_use > 0 && (
          <>
            <dt>{t('purchasing.expiring')}</dt>
            <dd className="text-end text-warning">
              <Qty value={r.expiring_before_use} unit={u} />
            </dd>
          </>
        )}
      </dl>
      <p className="text-xs text-muted">{localized(r.reason, lang)}</p>
    </Card>
  )
}

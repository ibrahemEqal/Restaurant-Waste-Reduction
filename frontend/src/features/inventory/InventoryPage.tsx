import { ChevronDown, Search } from 'lucide-react'
import { Fragment, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useInventory } from '@/api/hooks/inventory'
import type { InventoryItem, StockStatus } from '@/api/types'
import { Money, Qty } from '@/components/common/Money'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState } from '@/components/common/States'
import { BatchStatusBadge, StockStatusBadge } from '@/components/common/StatusBadge'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { useLang } from '@/i18n'
import { formatDate, formatQty, localized } from '@/lib/format'
import { cn } from '@/lib/utils'
import { ExpiringSection } from './ExpiringSection'

const FILTERS: (StockStatus | 'all')[] = ['all', 'out', 'low', 'ok']
const STATUS_ORDER: Record<StockStatus, number> = { out: 0, low: 1, ok: 2 }

export function InventoryPage() {
  const { t } = useTranslation()
  const lang = useLang()
  const inventory = useInventory()
  const [filter, setFilter] = useState<StockStatus | 'all'>('all')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<number | null>(null)

  const all = useMemo(() => inventory.data?.items ?? [], [inventory.data])
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return all
      .filter((i) => filter === 'all' || i.status === filter)
      .filter((i) => !q || i.ingredient.name.ar.includes(q) || i.ingredient.name.en.toLowerCase().includes(q))
      .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || b.on_hand_value - a.on_hand_value)
  }, [all, filter, search])
  const totalValue = all.reduce((s, i) => s + i.on_hand_value, 0)
  const toggle = (id: number) => setOpen((cur) => (cur === id ? null : id))

  return (
    <>
      <PageHeader
        title={t('nav.inventory')}
        description={t('inventory.description')}
        actions={
          inventory.data && (
            <div className="text-end">
              <div className="text-xs text-muted">{t('inventory.totalValue')}</div>
              <Money value={totalValue} compact className="text-xl font-bold" />
            </div>
          )
        }
      />
      <div className="flex flex-col gap-6">
        <ExpiringSection />

        <Card className="flex flex-col">
          <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
            <div role="radiogroup" aria-label={t('inventory.status')} className="flex flex-wrap gap-1.5">
              {FILTERS.map((f) => {
                const count = f === 'all' ? all.length : all.filter((i) => i.status === f).length
                const active = f === filter
                return (
                  <button
                    key={f}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setFilter(f)}
                    className={cn(
                      'rounded-full border px-3 py-1 text-sm transition-colors',
                      active ? 'border-brand-800 bg-brand-800 text-cream-50' : 'border-line bg-surface text-muted hover:text-ink',
                    )}
                  >
                    {f === 'all' ? t('inventory.all') : t(`stockStatus.${f}`)} <span className="tabular opacity-80">{count}</span>
                  </button>
                )
              })}
            </div>
            <div className="relative ms-auto w-full sm:w-64">
              <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted" aria-hidden />
              <Input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('inventory.search')}
                aria-label={t('inventory.search')}
                className="ps-9"
              />
            </div>
          </div>

          {inventory.isPending ? (
            <div className="flex flex-col gap-2 p-4">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : inventory.isError ? (
            <div className="p-4">
              <ErrorState error={inventory.error} onRetry={() => void inventory.refetch()} />
            </div>
          ) : rows.length === 0 ? (
            <EmptyState message={t('inventory.noMatch')} />
          ) : (
            <>
              {/* Desktop: table */}
              <table className="hidden w-full text-sm md:table">
                <thead className="text-xs text-muted">
                  <tr className="border-b border-line">
                    <th scope="col" className="px-4 py-2 text-start font-medium">{t('inventory.ingredient')}</th>
                    <th scope="col" className="px-4 py-2 text-start font-medium">{t('inventory.onHand')}</th>
                    <th scope="col" className="px-4 py-2 text-start font-medium">{t('inventory.value')}</th>
                    <th scope="col" className="px-4 py-2 text-start font-medium">{t('inventory.status')}</th>
                    <th scope="col" className="px-4 py-2 text-start font-medium">{t('inventory.nearestExpiry')}</th>
                    <th scope="col" className="w-10 px-2 py-2">
                      <span className="sr-only">{t('inventory.batches')}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((item) => {
                    const expanded = open === item.ingredient.id
                    return (
                      <Fragment key={item.ingredient.id}>
                        <tr className={cn('border-b border-line', expanded && 'bg-brand-50')}>
                          <td className="px-4 py-3">
                            <div className="font-medium text-ink">{localized(item.ingredient.name, lang)}</div>
                            <div className="text-xs text-muted">{t(`ingredientCategory.${item.ingredient.category}`)}</div>
                          </td>
                          <td className="px-4 py-3">
                            <Qty value={item.on_hand_qty} unit={item.ingredient.unit} className="font-medium" />
                            <div className="text-xs text-muted">
                              {t('inventory.minStock', { value: formatQty(item.ingredient.min_stock, item.ingredient.unit, lang) })}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <Money value={item.on_hand_value} />
                          </td>
                          <td className="px-4 py-3">
                            <StockStatusBadge status={item.status} />
                          </td>
                          <td className="tabular px-4 py-3 text-muted">{item.nearest_expiry ? formatDate(item.nearest_expiry, lang) : '—'}</td>
                          <td className="px-2 py-3">
                            <ExpandButton expanded={expanded} disabled={!item.batches.length} onClick={() => toggle(item.ingredient.id)} name={localized(item.ingredient.name, lang)} />
                          </td>
                        </tr>
                        {expanded && (
                          <tr className="border-b border-line bg-brand-50">
                            <td colSpan={6} className="px-4 pb-4">
                              <BatchList item={item} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>

              {/* Mobile: cards */}
              <ul className="divide-y divide-line md:hidden">
                {rows.map((item) => {
                  const expanded = open === item.ingredient.id
                  return (
                    <li key={item.ingredient.id} className={cn('flex flex-col gap-2 p-4', expanded && 'bg-brand-50')}>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="font-medium text-ink">{localized(item.ingredient.name, lang)}</div>
                          <div className="text-xs text-muted">{t(`ingredientCategory.${item.ingredient.category}`)}</div>
                        </div>
                        <StockStatusBadge status={item.status} />
                      </div>
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span>
                          <Qty value={item.on_hand_qty} unit={item.ingredient.unit} className="font-medium" /> ·{' '}
                          <Money value={item.on_hand_value} className="text-muted" />
                        </span>
                        <ExpandButton expanded={expanded} disabled={!item.batches.length} onClick={() => toggle(item.ingredient.id)} name={localized(item.ingredient.name, lang)} />
                      </div>
                      {expanded && <BatchList item={item} />}
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </Card>
      </div>
    </>
  )
}

function ExpandButton({ expanded, disabled, onClick, name }: { expanded: boolean; disabled: boolean; onClick: () => void; name: string }) {
  const { t } = useTranslation()
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-expanded={expanded}
      aria-label={`${t('inventory.batches')}: ${name}`}
      className="grid size-8 place-items-center rounded-[var(--radius-control)] text-muted hover:bg-cream-100 disabled:opacity-30"
    >
      <ChevronDown className={cn('size-4 transition-transform', expanded && 'rotate-180')} aria-hidden />
    </button>
  )
}

function BatchList({ item }: { item: InventoryItem }) {
  const { t } = useTranslation()
  const lang = useLang()
  return (
    <div className="flex flex-col gap-1.5">
      <div className="text-xs font-semibold text-muted">{t('inventory.batches')}</div>
      <ul className="flex flex-col gap-1.5">
        {item.batches.map((b) => (
          <li key={b.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[var(--radius-control)] bg-surface px-3 py-2 text-sm">
            <Qty value={b.qty_remaining} unit={item.ingredient.unit} className="font-medium" />
            <span className="tabular text-xs text-muted">{t('inventory.received', { date: formatDate(b.received_at, lang) })}</span>
            <span className="tabular text-xs text-muted">{t('inventory.expires', { date: formatDate(b.expires_at, lang) })}</span>
            <span className="ms-auto">
              <BatchStatusBadge status={b.status} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

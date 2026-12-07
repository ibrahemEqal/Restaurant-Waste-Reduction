import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useIngredients } from '@/api/hooks/inventory'
import { useDeleteWaste, useWasteList } from '@/api/hooks/waste'
import type { WasteEntry, WasteQuery, WasteReason, WasteStage } from '@/api/types'
import { Money, Qty } from '@/components/common/Money'
import { PageHeader } from '@/components/common/PageHeader'
import { PeriodPicker } from '@/components/common/PeriodPicker'
import { EmptyState, ErrorState } from '@/components/common/States'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Select } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { useLang } from '@/i18n'
import { formatDate, formatMoney, formatNumber, formatQty, localized } from '@/lib/format'
import { today, usePeriod } from '@/lib/period'
import { WASTE_REASONS, WASTE_STAGES } from './options'
import { WasteForm } from './WasteForm'

const PAGE_SIZE = 50
type Filters = { reason?: WasteReason; stage?: WasteStage; ingredient_id?: number }

export function WastePage() {
  const { t } = useTranslation()
  const lang = useLang()
  const { preset, period, setPreset } = usePeriod()
  const ingredients = useIngredients()
  const [filters, setFilters] = useState<Filters>({})
  const [page, setPage] = useState(0)
  const [formOpen, setFormOpen] = useState(false)
  const [flash, setFlash] = useState<string | null>(null)

  // The list runs up to today so entries logged now show up straight away.
  const query: WasteQuery = { from: period.from, to: today(), ...filters, limit: PAGE_SIZE, offset: page * PAGE_SIZE }
  const list = useWasteList(query)
  const remove = useDeleteWaste()

  const showFlash = (message: string) => {
    setFlash(message)
    window.setTimeout(() => setFlash((current) => (current === message ? null : current)), 4000)
  }
  const updateFilters = (next: Filters) => {
    setFilters(next)
    setPage(0)
  }
  const onDelete = (entry: WasteEntry) => {
    if (!window.confirm(t('waste.confirmDelete'))) return
    remove.mutate(entry.id, { onSuccess: () => showFlash(t('waste.deleted')) })
  }

  const total = list.data?.total ?? 0
  const hasFilters = Boolean(filters.reason || filters.stage || filters.ingredient_id)

  return (
    <>
      <PageHeader
        title={t('nav.waste')}
        description={t('waste.description')}
        actions={
          <>
            <PeriodPicker
              value={preset}
              onChange={(days) => {
                setPreset(days)
                setPage(0)
              }}
            />
            <Button onClick={() => setFormOpen(true)}>
              <Plus className="size-4" aria-hidden />
              {t('waste.add')}
            </Button>
          </>
        }
      />

      <div role="status" aria-live="polite" className="empty:hidden mb-4 rounded-[var(--radius-control)] bg-success/10 px-4 py-2 text-sm text-success">
        {flash}
      </div>

      <Card className="flex flex-col">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-4">
          <Select
            aria-label={t('waste.reason')}
            className="w-auto"
            value={filters.reason ?? ''}
            onChange={(e) => updateFilters({ ...filters, reason: (e.target.value || undefined) as WasteReason | undefined })}
          >
            <option value="">{t('waste.allReasons')}</option>
            {WASTE_REASONS.map((r) => (
              <option key={r} value={r}>
                {t(`reason.${r}`)}
              </option>
            ))}
          </Select>
          <Select
            aria-label={t('waste.stage')}
            className="w-auto"
            value={filters.stage ?? ''}
            onChange={(e) => updateFilters({ ...filters, stage: (e.target.value || undefined) as WasteStage | undefined })}
          >
            <option value="">{t('waste.allStages')}</option>
            {WASTE_STAGES.map((s) => (
              <option key={s} value={s}>
                {t(`stage.${s}`)}
              </option>
            ))}
          </Select>
          <Select
            aria-label={t('waste.ingredient')}
            className="w-auto max-w-56"
            value={filters.ingredient_id ?? ''}
            onChange={(e) => updateFilters({ ...filters, ingredient_id: e.target.value ? Number(e.target.value) : undefined })}
          >
            <option value="">{t('waste.allIngredients')}</option>
            {[...(ingredients.data?.items ?? [])]
              .sort((a, b) => localized(a.name, lang).localeCompare(localized(b.name, lang), lang))
              .map((i) => (
                <option key={i.id} value={i.id}>
                  {localized(i.name, lang)}
                </option>
              ))}
          </Select>
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={() => updateFilters({})}>
              {t('waste.clear')}
            </Button>
          )}
          {list.data && (
            <span className="tabular ms-auto text-sm font-medium text-ink">
              {t('waste.total', { count: total, cost: formatMoney(list.data.total_cost, lang) })}
            </span>
          )}
        </div>

        {list.isPending ? (
          <div className="flex flex-col gap-2 p-4">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-11 w-full" />
            ))}
          </div>
        ) : list.isError ? (
          <div className="p-4">
            <ErrorState error={list.error} onRetry={() => void list.refetch()} />
          </div>
        ) : list.data.items.length === 0 ? (
          <EmptyState message={t('waste.empty')} />
        ) : (
          <div className={list.isPlaceholderData ? 'opacity-60 transition-opacity' : undefined}>
            <table className="hidden w-full text-sm md:table">
              <thead className="text-xs text-muted">
                <tr className="border-b border-line">
                  {(['when', 'ingredient', 'qty', 'cost', 'reason', 'stage', 'source'] as const).map((c) => (
                    <th key={c} scope="col" className="px-4 py-2 text-start font-medium">
                      {t(`waste.${c}`)}
                    </th>
                  ))}
                  <th scope="col" className="w-12 px-2 py-2">
                    <span className="sr-only">{t('waste.delete')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.data.items.map((w) => (
                  <tr key={w.id} className="border-b border-line last:border-0">
                    <td className="tabular whitespace-nowrap px-4 py-2.5 text-muted">
                      <When at={w.logged_at} />
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-ink">{localized(w.ingredient.name, lang)}</div>
                      {w.note && <div className="max-w-64 truncate text-xs text-muted">{w.note}</div>}
                    </td>
                    <td className="px-4 py-2.5">
                      <Qty value={w.qty} unit={w.ingredient.unit} />
                    </td>
                    <td className="px-4 py-2.5 font-semibold">
                      <Money value={w.cost} />
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge tone="neutral">{t(`reason.${w.reason}`)}</Badge>
                    </td>
                    <td className="px-4 py-2.5 text-muted">{t(`stage.${w.stage}`)}</td>
                    <td className="px-4 py-2.5 text-muted">{t(`source.${w.source}`)}</td>
                    <td className="px-2 py-2.5">
                      <DeleteButton entry={w} onDelete={onDelete} disabled={remove.isPending} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <ul className="divide-y divide-line md:hidden">
              {list.data.items.map((w) => (
                <li key={w.id} className="flex items-start gap-3 p-4">
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate font-medium text-ink">{localized(w.ingredient.name, lang)}</span>
                      <Money value={w.cost} className="font-semibold" />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                      <span>{formatQty(w.qty, w.ingredient.unit, lang)}</span>
                      <span aria-hidden>·</span>
                      <span>{t(`reason.${w.reason}`)}</span>
                      <span aria-hidden>·</span>
                      <span>{t(`stage.${w.stage}`)}</span>
                    </div>
                    <div className="tabular text-xs text-muted">
                      <When at={w.logged_at} /> · {t(`source.${w.source}`)}
                    </div>
                    {w.note && <div className="text-xs text-ink">{w.note}</div>}
                  </div>
                  <DeleteButton entry={w} onDelete={onDelete} disabled={remove.isPending} />
                </li>
              ))}
            </ul>

            {total > PAGE_SIZE && (
              <div className="flex items-center justify-between gap-3 border-t border-line p-3 text-sm">
                <Button variant="secondary" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                  {t('waste.prev')}
                </Button>
                <span className="tabular text-muted">
                  {t('waste.page', {
                    from: formatNumber(page * PAGE_SIZE + 1, lang),
                    to: formatNumber(Math.min((page + 1) * PAGE_SIZE, total), lang),
                    total: formatNumber(total, lang),
                  })}
                </span>
                <Button variant="secondary" size="sm" disabled={(page + 1) * PAGE_SIZE >= total} onClick={() => setPage((p) => p + 1)}>
                  {t('waste.next')}
                </Button>
              </div>
            )}
          </div>
        )}
      </Card>

      <Dialog open={formOpen} onClose={() => setFormOpen(false)} title={t('form.title')}>
        <WasteForm
          onCancel={() => setFormOpen(false)}
          onSaved={(entry) => {
            setFormOpen(false)
            showFlash(
              t('form.saved', {
                qty: formatQty(entry.qty, entry.ingredient.unit, lang),
                name: localized(entry.ingredient.name, lang),
                cost: formatMoney(entry.cost, lang),
              }),
            )
          }}
        />
      </Dialog>
    </>
  )
}

function When({ at }: { at: string }) {
  const lang = useLang()
  return <>{formatDate(at, lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })}</>
}

function DeleteButton({ entry, onDelete, disabled }: { entry: WasteEntry; onDelete: (e: WasteEntry) => void; disabled: boolean }) {
  const { t } = useTranslation()
  return (
    <button
      type="button"
      onClick={() => onDelete(entry)}
      disabled={disabled}
      aria-label={t('waste.delete')}
      title={t('waste.delete')}
      className="grid size-8 shrink-0 place-items-center rounded-[var(--radius-control)] text-muted hover:bg-danger/10 hover:text-danger disabled:opacity-40"
    >
      <Trash2 className="size-4" aria-hidden />
    </button>
  )
}

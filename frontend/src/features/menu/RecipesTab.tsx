import { ChevronDown, Pencil, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { usePatchMenuItem } from '@/api/hooks/catalog'
import { useMenuCategories, useMenuItems } from '@/api/hooks/menu'
import type { MenuCategory, MenuItem } from '@/api/types'
import { Money, Qty } from '@/components/common/Money'
import { EmptyState, ErrorState } from '@/components/common/States'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { useLang } from '@/i18n'
import { formatPct, localized } from '@/lib/format'
import { cn } from '@/lib/utils'
import { foodCostTone } from './foodCost'
import { RecipeEditForm } from './MenuItemForm'

export function RecipesTab() {
  const { t } = useTranslation()
  const lang = useLang()
  const categories = useMenuCategories()
  const items = useMenuItems()
  const patch = usePatchMenuItem()
  const [category, setCategory] = useState<MenuCategory | 'all'>('all')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<number | null>(null)
  const [editing, setEditing] = useState<MenuItem | null>(null)

  const all = useMemo(() => items.data?.items ?? [], [items.data])
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return all.filter((i) => (category === 'all' || i.category === category) && (!q || i.name.ar.includes(q) || i.name.en.toLowerCase().includes(q)))
  }, [all, category, search])
  const groups = (categories.data?.items ?? [])
    .map((c) => ({ ...c, items: filtered.filter((i) => i.category === c.key) }))
    .filter((g) => g.items.length)
  const active = all.filter((i) => i.is_active)
  const avgPct = active.length ? active.reduce((s, i) => s + i.food_cost_pct, 0) / active.length : 0
  const high = active.filter((i) => foodCostTone(i.food_cost_pct) === 'danger').length

  if (items.isPending || categories.isPending) {
    return (
      <div className="flex flex-col gap-3">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-14 w-full" />
        ))}
      </div>
    )
  }
  if (items.isError) return <ErrorState error={items.error} onRetry={() => void items.refetch()} />

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Card className="p-3 sm:p-4">
          <div className="text-xs text-muted sm:text-sm">{t('menu.activeItems')}</div>
          <div className="tabular text-xl font-bold sm:text-2xl">{active.length}</div>
        </Card>
        <Card className="p-3 sm:p-4">
          <div className="text-xs text-muted sm:text-sm">{t('menu.avgFoodCost')}</div>
          <div className="tabular text-xl font-bold sm:text-2xl">{formatPct(avgPct, lang)}</div>
        </Card>
        <Card className="p-3 sm:p-4">
          <div className="text-xs text-muted sm:text-sm">{t('menu.highFoodCost')}</div>
          <div className={cn('tabular text-xl font-bold sm:text-2xl', high && 'text-danger')}>{high}</div>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Select aria-label={t('menu.category')} value={category} onChange={(e) => setCategory(e.target.value as MenuCategory | 'all')} className="w-full sm:w-56">
          <option value="all">{t('menu.allCategories')}</option>
          {(categories.data?.items ?? []).map((c) => (
            <option key={c.key} value={c.key} disabled={!c.item_count}>
              {localized(c.name, lang)} ({c.item_count})
            </option>
          ))}
        </Select>
        <div className="relative w-full sm:ms-auto sm:w-64">
          <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted" aria-hidden />
          <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('menu.search')} aria-label={t('menu.search')} className="ps-9" />
        </div>
      </div>

      {groups.length === 0 ? (
        <EmptyState message={t('menu.noMatch')} />
      ) : (
        groups.map((group) => (
          <section key={group.key} aria-labelledby={`cat-${group.key}`}>
            <h2 id={`cat-${group.key}`} className="mb-2 text-lg font-semibold">
              {localized(group.name, lang)} <span className="text-sm font-normal text-muted">({group.items.length})</span>
            </h2>
            <Card>
              <ul className="divide-y divide-line">
                {group.items.map((item) => {
                  const expanded = open === item.id
                  return (
                    <li key={item.id} className={cn(!item.is_active && 'opacity-60')}>
                      <button
                        type="button"
                        onClick={() => setOpen(expanded ? null : item.id)}
                        aria-expanded={expanded}
                        className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-start hover:bg-cream-50"
                      >
                        <span className="min-w-0 flex-1 font-medium">
                          {localized(item.name, lang)}
                          {!item.is_active && <Badge className="ms-2">{t('menu.hidden')}</Badge>}
                        </span>
                        <span className="flex items-center gap-3 text-sm">
                          <Money value={item.price} />
                          <span className="text-muted">
                            {t('menu.foodCost')} <Money value={item.food_cost} />
                          </span>
                          <Badge tone={foodCostTone(item.food_cost_pct)}>{formatPct(item.food_cost_pct, lang)}</Badge>
                          <ChevronDown className={cn('size-4 text-muted transition-transform', expanded && 'rotate-180')} aria-hidden />
                        </span>
                      </button>
                      {expanded && (
                        <div className="flex flex-col gap-3 bg-cream-50 px-4 py-3">
                          <table className="w-full text-sm">
                            <caption className="sr-only">{t('menu.recipe')}</caption>
                            <thead className="text-xs text-muted">
                              <tr>
                                <th scope="col" className="py-1 text-start font-medium">{t('form.ingredient')}</th>
                                <th scope="col" className="py-1 text-start font-medium">{t('menu.perPortion')}</th>
                                <th scope="col" className="py-1 text-end font-medium">{t('menu.cost')}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {item.recipe.map((line) => (
                                <tr key={line.ingredient.id} className="border-t border-line/60">
                                  <td className="py-1.5">{localized(line.ingredient.name, lang)}</td>
                                  <td className="py-1.5">
                                    <Qty value={line.qty} unit={line.ingredient.unit} />
                                  </td>
                                  <td className="py-1.5 text-end">
                                    <Money value={line.cost} />
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          <div className="flex flex-wrap justify-end gap-2">
                            <Button variant="secondary" size="sm" onClick={() => patch.mutate({ id: item.id, is_active: !item.is_active })} disabled={patch.isPending}>
                              {item.is_active ? t('menu.hide') : t('menu.show')}
                            </Button>
                            <Button size="sm" onClick={() => setEditing(item)}>
                              <Pencil className="size-4" aria-hidden />
                              {t('menu.editRecipe')}
                            </Button>
                          </div>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </Card>
          </section>
        ))
      )}

      <Dialog open={editing !== null} onClose={() => setEditing(null)} title={editing ? t('menu.editRecipeOf', { name: localized(editing.name, lang) }) : ''}>
        {editing && <RecipeEditForm item={editing} onDone={() => setEditing(null)} />}
      </Dialog>
    </div>
  )
}

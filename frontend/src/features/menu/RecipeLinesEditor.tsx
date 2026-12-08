import { Plus, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useIngredients } from '@/api/hooks/inventory'
import { Money } from '@/components/common/Money'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/field'
import { CATEGORY_ORDER } from '@/features/waste/options'
import { useLang } from '@/i18n'
import { localized, unitLabel } from '@/lib/format'
import { newLine, type DraftLine } from './recipeLines'

/** Ingredient + quantity rows with a live food-cost preview (the API returns the real cost on save). */
export function RecipeLinesEditor({ lines, onChange, price }: { lines: DraftLine[]; onChange: (lines: DraftLine[]) => void; price?: number }) {
  const { t } = useTranslation()
  const lang = useLang()
  const ingredients = useIngredients()
  const all = ingredients.data?.items ?? []
  const byId = new Map(all.map((i) => [i.id, i]))
  const groups = CATEGORY_ORDER.map((category) => ({
    category,
    items: all.filter((i) => i.category === category).sort((a, b) => localized(a.name, lang).localeCompare(localized(b.name, lang), lang)),
  })).filter((g) => g.items.length)

  const update = (key: number, patch: Partial<DraftLine>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)))
  const used = new Set(lines.map((l) => l.ingredient_id))
  const preview = lines.reduce((sum, l) => {
    const ing = l.ingredient_id ? byId.get(l.ingredient_id) : undefined
    const qty = Number(l.qty)
    return ing && qty > 0 ? sum + qty * ing.unit_cost : sum
  }, 0)

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-sm font-medium text-ink">{t('menu.recipe')}</legend>
      {lines.map((line, index) => {
        const ing = line.ingredient_id ? byId.get(line.ingredient_id) : undefined
        const duplicate = line.ingredient_id !== null && lines.findIndex((l) => l.ingredient_id === line.ingredient_id) !== index
        return (
          <div key={line.key} className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
              <Select
                aria-label={t('menu.lineIngredient', { n: index + 1 })}
                value={line.ingredient_id ?? ''}
                onChange={(e) => update(line.key, { ingredient_id: e.target.value ? Number(e.target.value) : null })}
                aria-invalid={duplicate || undefined}
                className="min-w-0 basis-full sm:basis-0 sm:flex-1"
              >
                <option value="" disabled>
                  {t('form.choose')}
                </option>
                {groups.map((g) => (
                  <optgroup key={g.category} label={t(`ingredientCategory.${g.category}`)}>
                    {g.items.map((i) => (
                      <option key={i.id} value={i.id} disabled={used.has(i.id) && i.id !== line.ingredient_id}>
                        {localized(i.name, lang)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </Select>
              <div className="relative min-w-0 flex-1 sm:w-32 sm:flex-none">
                <Input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={line.qty}
                  onChange={(e) => update(line.key, { qty: e.target.value })}
                  aria-label={t('menu.lineQty', { n: index + 1 })}
                  className="pe-12"
                />
                {ing && <span className="pointer-events-none absolute inset-y-0 end-3 my-auto h-fit text-xs text-muted">{unitLabel(ing.unit, lang)}</span>}
              </div>
              <Button variant="ghost" size="icon" onClick={() => onChange(lines.filter((l) => l.key !== line.key))} aria-label={t('menu.removeLine')} disabled={lines.length === 1}>
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </div>
            {duplicate && <p className="text-xs text-danger">{t('menu.duplicateLine')}</p>}
          </div>
        )
      })}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="secondary" size="sm" onClick={() => onChange([...lines, newLine()])}>
          <Plus className="size-4" aria-hidden />
          {t('menu.addLine')}
        </Button>
        <div className="text-sm text-muted" aria-live="polite">
          {t('menu.costPreview')}: <Money value={preview} className="font-semibold text-ink" />
          {price ? <span className="tabular"> · {Math.round((preview / price) * 100)}%</span> : null}
        </div>
      </div>
    </fieldset>
  )
}

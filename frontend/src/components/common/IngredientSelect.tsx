import type { SelectHTMLAttributes } from 'react'
import { useTranslation } from 'react-i18next'
import { useIngredients } from '@/api/hooks/inventory'
import { Select } from '@/components/ui/field'
import { CATEGORY_ORDER } from '@/features/waste/options'
import { useLang } from '@/i18n'
import { localized } from '@/lib/format'

/** Ingredients grouped by category, sorted by name in the current language. Value is the id or "". */
export function IngredientSelect(props: Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'>) {
  const { t } = useTranslation()
  const lang = useLang()
  const ingredients = useIngredients()
  const all = ingredients.data?.items ?? []
  const groups = CATEGORY_ORDER.map((category) => ({
    category,
    items: all.filter((i) => i.category === category).sort((a, b) => localized(a.name, lang).localeCompare(localized(b.name, lang), lang)),
  })).filter((g) => g.items.length)
  return (
    <Select disabled={ingredients.isPending} {...props}>
      <option value="" disabled>
        {t('form.choose')}
      </option>
      {groups.map((g) => (
        <optgroup key={g.category} label={t(`ingredientCategory.${g.category}`)}>
          {g.items.map((i) => (
            <option key={i.id} value={i.id}>
              {localized(i.name, lang)}
            </option>
          ))}
        </optgroup>
      ))}
    </Select>
  )
}

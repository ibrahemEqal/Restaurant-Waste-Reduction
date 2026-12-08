import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCreateIngredient } from '@/api/hooks/catalog'
import type { IngredientCategory, Unit } from '@/api/types'
import { Button } from '@/components/ui/button'
import { Field, Input, Select } from '@/components/ui/field'
import { CATEGORY_ORDER } from '@/features/waste/options'
import { useLang } from '@/i18n'
import { localized, unitLabel } from '@/lib/format'
import { FormFeedback } from './FormFeedback'

const UNITS: Unit[] = ['kg', 'l', 'pcs']
const EMPTY = { name_ar: '', name_en: '', unit: '' as Unit | '', category: '' as IngredientCategory | '', unit_cost: '', shelf_life_days: '', min_stock: '', safety_stock: '', lead_time_days: '1', pack_size: '1' }

/** New ingredient (POST /ingredients), so it can be used in recipes, purchases and waste. */
export function IngredientForm() {
  const { t } = useTranslation()
  const lang = useLang()
  const create = useCreateIngredient()
  const [v, setV] = useState(EMPTY)
  const [tried, setTried] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)
  const set = (key: keyof typeof EMPTY) => (e: { target: { value: string } }) => setV({ ...v, [key]: e.target.value })
  const n = (key: keyof typeof EMPTY) => Number(v[key])
  const missing = {
    name_ar: !v.name_ar.trim(),
    name_en: !v.name_en.trim(),
    unit: !v.unit,
    category: !v.category,
    unit_cost: !(n('unit_cost') > 0),
    shelf_life_days: !(n('shelf_life_days') > 0),
  }
  const err = (key: keyof typeof missing, msg = 'required') => (tried && missing[key] ? t(`form.errors.${msg}`) : undefined)

  const submit = async () => {
    setTried(true)
    setSaved(null)
    if (Object.values(missing).some(Boolean) || !v.unit || !v.category) return
    const ing = await create.mutateAsync({
      name: { ar: v.name_ar.trim(), en: v.name_en.trim() },
      unit: v.unit,
      category: v.category,
      unit_cost: n('unit_cost'),
      shelf_life_days: Math.round(n('shelf_life_days')),
      min_stock: n('min_stock') || 0,
      safety_stock: n('safety_stock') || 0,
      lead_time_days: Math.round(n('lead_time_days')) || 1,
      pack_size: n('pack_size') || 1,
    })
    setSaved(t('entry.ingredientSaved', { name: localized(ing.name, lang) }))
    setV(EMPTY)
    setTried(false)
  }

  const num = (key: keyof typeof EMPTY, label: string, error?: string, step = 'any') => (
    <Field id={`i_${key}`} label={label} error={error}>
      <Input id={`i_${key}`} type="number" inputMode="decimal" step={step} min="0" value={v[key]} onChange={set(key)} />
    </Field>
  )

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void submit().catch(() => undefined)
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="i_name_ar" label={t('menu.nameAr')} error={err('name_ar')}>
          <Input id="i_name_ar" dir="rtl" value={v.name_ar} onChange={set('name_ar')} />
        </Field>
        <Field id="i_name_en" label={t('menu.nameEn')} error={err('name_en')}>
          <Input id="i_name_en" dir="ltr" value={v.name_en} onChange={set('name_en')} />
        </Field>
        <Field id="i_unit" label={t('entry.unit')} error={err('unit')}>
          <Select id="i_unit" value={v.unit} onChange={set('unit')}>
            <option value="" disabled>
              {t('form.choose')}
            </option>
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {unitLabel(u, lang)}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="i_category" label={t('menu.category')} error={err('category')}>
          <Select id="i_category" value={v.category} onChange={set('category')}>
            <option value="" disabled>
              {t('form.choose')}
            </option>
            {CATEGORY_ORDER.map((c) => (
              <option key={c} value={c}>
                {t(`ingredientCategory.${c}`)}
              </option>
            ))}
          </Select>
        </Field>
        {num('unit_cost', t('entry.unitCost'), err('unit_cost', 'positive'), '0.01')}
        {num('shelf_life_days', t('entry.shelfLife'), err('shelf_life_days', 'positive'), '1')}
        {num('min_stock', t('entry.minStock'))}
        {num('safety_stock', t('entry.safetyStock'))}
        {num('lead_time_days', t('entry.leadTime'), undefined, '1')}
        {num('pack_size', t('entry.packSize'))}
      </div>
      <FormFeedback success={saved} error={create.error} />
      <div className="flex justify-end">
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? t('form.saving') : t('entry.saveIngredient')}
        </Button>
      </div>
    </form>
  )
}

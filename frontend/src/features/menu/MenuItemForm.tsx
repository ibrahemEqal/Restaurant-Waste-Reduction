import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiClientError } from '@/api/client'
import { useCreateMenuItem, usePutRecipe } from '@/api/hooks/catalog'
import { useMenuCategories } from '@/api/hooks/menu'
import type { MenuCategory, MenuItem } from '@/api/types'
import { Button } from '@/components/ui/button'
import { Field, Input, Select } from '@/components/ui/field'
import { useLang } from '@/i18n'
import { localized } from '@/lib/format'
import { newLine, toRecipe, type DraftLine } from './recipeLines'
import { RecipeLinesEditor } from './RecipeLinesEditor'

/** New menu item with its recipe (POST /menu-items). */
export function MenuItemForm({ onDone, defaultCategory }: { onDone: (item: MenuItem) => void; defaultCategory?: MenuCategory }) {
  const { t } = useTranslation()
  const lang = useLang()
  const categories = useMenuCategories()
  const create = useCreateMenuItem()
  const [nameAr, setNameAr] = useState('')
  const [nameEn, setNameEn] = useState('')
  const [category, setCategory] = useState<MenuCategory | ''>(defaultCategory ?? '')
  const [price, setPrice] = useState('')
  const [prepped, setPrepped] = useState(false)
  const [prepQty, setPrepQty] = useState('')
  const [lines, setLines] = useState<DraftLine[]>([newLine()])
  const [tried, setTried] = useState(false)

  const recipe = toRecipe(lines)
  const priceNum = Number(price)
  const valid = nameAr.trim() && nameEn.trim() && category && priceNum > 0 && recipe

  const submit = async () => {
    setTried(true)
    if (!valid || !category || !recipe) return
    const item = await create.mutateAsync({
      name: { ar: nameAr.trim(), en: nameEn.trim() },
      category,
      price: priceNum,
      is_prepped: prepped,
      usual_prep_qty: prepped && Number(prepQty) > 0 ? Number(prepQty) : null,
      recipe,
    })
    onDone(item)
  }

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
        <Field id="name_ar" label={t('menu.nameAr')} error={tried && !nameAr.trim() ? t('form.errors.required') : undefined}>
          <Input id="name_ar" dir="rtl" value={nameAr} onChange={(e) => setNameAr(e.target.value)} />
        </Field>
        <Field id="name_en" label={t('menu.nameEn')} error={tried && !nameEn.trim() ? t('form.errors.required') : undefined}>
          <Input id="name_en" dir="ltr" value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
        </Field>
        <Field id="category" label={t('menu.category')} error={tried && !category ? t('form.errors.required') : undefined}>
          <Select id="category" value={category} onChange={(e) => setCategory(e.target.value as MenuCategory)}>
            <option value="" disabled>
              {t('form.choose')}
            </option>
            {(categories.data?.items ?? []).map((c) => (
              <option key={c.key} value={c.key}>
                {localized(c.name, lang)}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="price" label={t('menu.price')} error={tried && !(priceNum > 0) ? t('form.errors.positive') : undefined}>
          <Input id="price" type="number" inputMode="decimal" step="0.5" min="0" value={price} onChange={(e) => setPrice(e.target.value)} />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={prepped} onChange={(e) => setPrepped(e.target.checked)} className="size-4 accent-brand-800" />
        {t('menu.isPrepped')}
      </label>
      {prepped && (
        <Field id="prep_qty" label={t('menu.usualPrep')}>
          <Input id="prep_qty" type="number" inputMode="numeric" min="0" value={prepQty} onChange={(e) => setPrepQty(e.target.value)} />
        </Field>
      )}
      <RecipeLinesEditor lines={lines} onChange={setLines} price={priceNum > 0 ? priceNum : undefined} />
      {tried && !recipe && <p className="text-xs text-danger">{t('menu.recipeInvalid')}</p>}
      {create.isError && (
        <p role="alert" className="text-sm text-danger">
          {create.error instanceof ApiClientError ? create.error.userMessage(lang) : t('common.error')}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? t('form.saving') : t('form.save')}
        </Button>
      </div>
    </form>
  )
}

/** Replaces one item's recipe (PUT /menu-items/{id}/recipe). */
export function RecipeEditForm({ item, onDone }: { item: MenuItem; onDone: () => void }) {
  const { t } = useTranslation()
  const lang = useLang()
  const put = usePutRecipe()
  const [lines, setLines] = useState<DraftLine[]>(() => item.recipe.map((l) => newLine(l.ingredient.id, String(l.qty))))
  const recipe = toRecipe(lines)
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!recipe) return
        void put.mutateAsync({ id: item.id, lines: recipe }).then(onDone, () => undefined)
      }}
    >
      <RecipeLinesEditor lines={lines} onChange={setLines} price={item.price} />
      <p className="text-xs text-muted">{t('menu.recipeNote')}</p>
      {put.isError && (
        <p role="alert" className="text-sm text-danger">
          {put.error instanceof ApiClientError ? put.error.userMessage(lang) : t('common.error')}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="submit" disabled={!recipe || put.isPending}>
          {put.isPending ? t('form.saving') : t('form.save')}
        </Button>
      </div>
    </form>
  )
}

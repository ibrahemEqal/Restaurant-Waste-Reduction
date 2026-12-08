import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCreateCount } from '@/api/hooks/catalog'
import { useInventory } from '@/api/hooks/inventory'
import { IngredientSelect } from '@/components/common/IngredientSelect'
import { Money, Qty } from '@/components/common/Money'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/field'
import { useLang } from '@/i18n'
import { formatQty, localized, unitLabel } from '@/lib/format'
import { localDateTimeValue, toOffsetTimestamp } from '@/lib/period'
import { cn } from '@/lib/utils'
import { FormFeedback } from './FormFeedback'

/** Physical stock count (POST /inventory/counts). The gap is shown before saving so a typo is caught. */
export function CountForm() {
  const { t } = useTranslation()
  const lang = useLang()
  const inventory = useInventory()
  const create = useCreateCount()
  const [ingredientId, setIngredientId] = useState<number | null>(null)
  const [counted, setCounted] = useState('')
  const [countedAt, setCountedAt] = useState(localDateTimeValue())
  const [saved, setSaved] = useState<string | null>(null)
  const [tried, setTried] = useState(false)

  const item = inventory.data?.items.find((i) => i.ingredient.id === ingredientId)
  const countedNum = counted === '' ? NaN : Number(counted)
  const valid = item && Number.isFinite(countedNum) && countedNum >= 0
  const diff = valid ? countedNum - item.on_hand_qty : 0

  const submit = async () => {
    setTried(true)
    setSaved(null)
    if (!valid || !item) return
    await create.mutateAsync({ ingredient_id: item.ingredient.id, counted_qty: countedNum, counted_at: toOffsetTimestamp(countedAt) })
    setSaved(t('entry.countSaved', { name: localized(item.ingredient.name, lang), qty: formatQty(countedNum, item.ingredient.unit, lang) }))
    setCounted('')
    setTried(false)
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
      <Field id="c_ingredient" label={t('form.ingredient')} error={tried && !item ? t('form.errors.ingredient') : undefined}>
        <IngredientSelect id="c_ingredient" value={ingredientId ?? ''} onChange={(e) => setIngredientId(Number(e.target.value))} />
      </Field>
      {item && (
        <div className="rounded-[var(--radius-control)] bg-cream-100 px-4 py-3 text-sm">
          {t('entry.systemQty')}: <Qty value={item.on_hand_qty} unit={item.ingredient.unit} className="font-semibold" />
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="c_qty" label={t('entry.countedQty')} error={tried && !Number.isFinite(countedNum) ? t('form.errors.required') : undefined}>
          <div className="relative">
            <Input id="c_qty" type="number" inputMode="decimal" step="any" min="0" value={counted} onChange={(e) => setCounted(e.target.value)} className="pe-14" />
            {item && <span className="pointer-events-none absolute inset-y-0 end-3 my-auto h-fit text-sm text-muted">{unitLabel(item.ingredient.unit, lang)}</span>}
          </div>
        </Field>
        <Field id="c_at" label={t('entry.countedAt')}>
          <Input id="c_at" type="datetime-local" max={localDateTimeValue()} value={countedAt} onChange={(e) => setCountedAt(e.target.value)} />
        </Field>
      </div>
      {valid && item && diff !== 0 && (
        <div className={cn('rounded-[var(--radius-control)] px-4 py-3 text-sm', diff < 0 ? 'bg-danger/5 text-danger' : 'bg-info/10 text-info')} aria-live="polite">
          {diff < 0 ? t('entry.countShort') : t('entry.countOver')}: <Qty value={Math.abs(diff)} unit={item.ingredient.unit} className="font-semibold" /> ·{' '}
          <Money value={Math.abs(diff) * item.ingredient.unit_cost} className="font-semibold" />
          <p className="mt-1 text-xs text-muted">{t('entry.countNote')}</p>
        </div>
      )}
      <FormFeedback success={saved} error={create.error} />
      <div className="flex justify-end">
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? t('form.saving') : t('entry.saveCount')}
        </Button>
      </div>
    </form>
  )
}

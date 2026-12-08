import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCreatePurchase } from '@/api/hooks/catalog'
import { useIngredients } from '@/api/hooks/inventory'
import { IngredientSelect } from '@/components/common/IngredientSelect'
import { Money } from '@/components/common/Money'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/field'
import { useLang } from '@/i18n'
import { formatDate, formatMoney, formatQty, localized, unitLabel } from '@/lib/format'
import { localDateTimeValue, toOffsetTimestamp } from '@/lib/period'
import { FormFeedback } from './FormFeedback'

/** Receive a delivery: adds a batch (POST /inventory/purchases). */
export function PurchaseForm() {
  const { t } = useTranslation()
  const lang = useLang()
  const ingredients = useIngredients()
  const create = useCreatePurchase()
  const [ingredientId, setIngredientId] = useState<number | null>(null)
  const [qty, setQty] = useState('')
  const [unitCost, setUnitCost] = useState('')
  const [receivedAt, setReceivedAt] = useState(localDateTimeValue())
  const [expiresAt, setExpiresAt] = useState('')
  const [supplier, setSupplier] = useState('')
  const [tried, setTried] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)

  const ing = ingredients.data?.items.find((i) => i.id === ingredientId)
  const qtyNum = Number(qty)
  const costNum = Number(unitCost)
  const valid = ing && qtyNum > 0 && costNum > 0

  const choose = (id: number) => {
    setIngredientId(id)
    const next = ingredients.data?.items.find((i) => i.id === id)
    if (next && !unitCost) setUnitCost(String(next.unit_cost))
  }

  const submit = async () => {
    setTried(true)
    setSaved(null)
    if (!valid || !ing) return
    const batch = await create.mutateAsync({
      ingredient_id: ing.id,
      qty: qtyNum,
      unit_cost: costNum,
      received_at: toOffsetTimestamp(receivedAt),
      expires_at: expiresAt || undefined,
      supplier_name: supplier.trim() || undefined,
    })
    setSaved(
      t('entry.purchaseSaved', {
        qty: formatQty(batch.qty_received, ing.unit, lang),
        name: localized(ing.name, lang),
        cost: formatMoney(batch.qty_received * batch.unit_cost, lang),
        date: formatDate(batch.expires_at, lang),
      }),
    )
    setQty('')
    setExpiresAt('')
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
      <Field id="p_ingredient" label={t('form.ingredient')} error={tried && !ing ? t('form.errors.ingredient') : undefined}>
        <IngredientSelect id="p_ingredient" value={ingredientId ?? ''} onChange={(e) => choose(Number(e.target.value))} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="p_qty" label={t('form.qty')} error={tried && !(qtyNum > 0) ? t('form.errors.qty') : undefined}>
          <div className="relative">
            <Input id="p_qty" type="number" inputMode="decimal" step="any" min="0" value={qty} onChange={(e) => setQty(e.target.value)} className="pe-14" />
            {ing && <span className="pointer-events-none absolute inset-y-0 end-3 my-auto h-fit text-sm text-muted">{unitLabel(ing.unit, lang)}</span>}
          </div>
        </Field>
        <Field id="p_cost" label={t('entry.unitCost')} error={tried && !(costNum > 0) ? t('form.errors.positive') : undefined}>
          <Input id="p_cost" type="number" inputMode="decimal" step="0.01" min="0" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} />
        </Field>
        <Field id="p_received" label={t('entry.receivedAt')}>
          <Input id="p_received" type="datetime-local" max={localDateTimeValue()} value={receivedAt} onChange={(e) => setReceivedAt(e.target.value)} />
        </Field>
        <Field id="p_expires" label={t('entry.expiresAt')}>
          <Input id="p_expires" type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
        </Field>
      </div>
      {ing && !expiresAt && <p className="-mt-2 text-xs text-muted">{t('entry.expiryDefault', { count: ing.shelf_life_days })}</p>}
      <Field id="p_supplier" label={t('entry.supplier')}>
        <Input id="p_supplier" value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder={t('entry.supplierPlaceholder')} />
      </Field>
      <div className="flex items-center justify-between rounded-[var(--radius-control)] bg-cream-100 px-4 py-3" aria-live="polite">
        <span className="text-sm text-muted">{t('entry.total')}</span>
        {valid ? <Money value={qtyNum * costNum} className="text-lg font-bold" /> : <span className="text-muted">—</span>}
      </div>
      <FormFeedback success={saved} error={create.error} />
      <div className="flex justify-end">
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? t('form.saving') : t('entry.receive')}
        </Button>
      </div>
    </form>
  )
}

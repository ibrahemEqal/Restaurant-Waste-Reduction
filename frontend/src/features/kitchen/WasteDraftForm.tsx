import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiClientError } from '@/api/client'
import { useIngredients } from '@/api/hooks/inventory'
import { useCreateWaste } from '@/api/hooks/waste'
import type { Unit, WasteEntry, WasteReason, WasteSource, WasteStage } from '@/api/types'
import { StatusTabs } from '@/components/common/StatusTabs'
import { Button } from '@/components/ui/button'
import { Field, Input, Select } from '@/components/ui/field'
import { WASTE_REASONS, WASTE_STAGES } from '@/features/waste/options'
import { useLang } from '@/i18n'
import { formatMoney, localized, unitLabel } from '@/lib/format'

export type DraftValues = { ingredient_id: number | null; qty: number | null; reason: WasteReason | null; stage: WasteStage | null; note: string | null }

const QUICK_QTY: Record<Unit, number[]> = { kg: [0.25, 0.5, 1, 2], l: [0.25, 0.5, 1, 2], pcs: [1, 2, 5, 10] }

/** Confirm-and-edit form shared by tap, text and voice logging. Nothing is saved until "Log waste". */
export function WasteDraftForm({ initial, source, onSaved }: { initial: DraftValues; source: WasteSource; onSaved: (entry: WasteEntry) => void }) {
  const { t } = useTranslation()
  const lang = useLang()
  const ingredients = useIngredients()
  const create = useCreateWaste()
  const [ingredientId, setIngredientId] = useState(initial.ingredient_id)
  const [qty, setQty] = useState(initial.qty === null ? '' : String(initial.qty))
  const [reason, setReason] = useState<WasteReason | null>(initial.reason)
  const [stage, setStage] = useState<WasteStage | null>(initial.stage)

  const ingredient = ingredients.data?.items.find((i) => i.id === ingredientId)
  const amount = Number(qty)
  const valid = ingredientId !== null && amount > 0 && reason !== null && stage !== null
  const cost = ingredient && amount > 0 ? amount * ingredient.unit_cost : null

  const save = () => {
    if (!valid) return
    create.mutate(
      { ingredient_id: ingredientId, qty: amount, reason, stage, source, note: initial.note ?? undefined },
      { onSuccess: onSaved },
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <Field id="draft-ingredient" label={t('kitchen.ingredient')}>
        <Select id="draft-ingredient" value={ingredientId ?? ''} onChange={(e) => setIngredientId(e.target.value ? Number(e.target.value) : null)}>
          <option value="">{t('form.choose')}</option>
          {(ingredients.data?.items ?? []).map((i) => (
            <option key={i.id} value={i.id}>
              {localized(i.name, lang)}
            </option>
          ))}
        </Select>
      </Field>

      <Field id="draft-qty" label={`${t('kitchen.qty')}${ingredient ? ` (${unitLabel(ingredient.unit, lang)})` : ''}`}>
        <Input id="draft-qty" type="number" inputMode="decimal" min={0} step="any" value={qty} onChange={(e) => setQty(e.target.value)} className="h-12 text-lg" />
        {ingredient && (
          <div className="flex gap-2">
            {QUICK_QTY[ingredient.unit].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setQty(String(v))}
                className="tabular flex-1 rounded-[var(--radius-control)] border border-line bg-surface py-2 text-sm hover:border-brand-600"
              >
                {v}
              </button>
            ))}
          </div>
        )}
      </Field>

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-ink">{t('kitchen.reason')}</span>
        <StatusTabs label={t('kitchen.reason')} value={reason ?? ('' as WasteReason)} onChange={setReason} options={WASTE_REASONS.map((r) => ({ value: r, label: t(`reason.${r}`) }))} />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-ink">{t('kitchen.stage')}</span>
        <StatusTabs label={t('kitchen.stage')} value={stage ?? ('' as WasteStage)} onChange={setStage} options={WASTE_STAGES.map((s) => ({ value: s, label: t(`stage.${s}`) }))} />
      </div>

      {create.isError && (
        <p role="alert" className="text-sm text-danger">
          {create.error instanceof ApiClientError ? create.error.userMessage(lang) : t('common.error')}
        </p>
      )}

      <Button size="lg" className="h-12 w-full text-base" disabled={!valid || create.isPending} onClick={save}>
        {create.isPending ? t('form.saving') : t('kitchen.save')}
        {cost !== null && <span className="tabular opacity-80">· {formatMoney(cost, lang)}</span>}
      </Button>
    </div>
  )
}

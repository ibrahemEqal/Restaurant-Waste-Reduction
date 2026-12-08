import { ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCreateRescueOffer, useRescuePartners } from '@/api/hooks/business'
import { useExpiring } from '@/api/hooks/inventory'
import type { SafetyCheck } from '@/api/proposed'
import { IngredientSelect } from '@/components/common/IngredientSelect'
import { Button } from '@/components/ui/button'
import { Field, Input, Select, Textarea } from '@/components/ui/field'
import { FormFeedback } from '@/features/entry/FormFeedback'
import { useLang } from '@/i18n'
import { formatQty, localized } from '@/lib/format'
import { localDateTimeValue, toOffsetTimestamp } from '@/lib/period'

const CHECKS: SafetyCheck[] = ['kept_cold', 'within_date', 'sealed_labelled', 'never_served']

/** Tonight at 21:00, the usual end of partner pickup hours. */
function tonight(): string {
  const d = new Date()
  d.setHours(21, 0, 0, 0)
  return localDateTimeValue(d)
}

/** New donation offer: every food-safety check must be ticked before it can be sent (POST /rescue/offers). */
export function RescueOfferForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation()
  const lang = useLang()
  const expiring = useExpiring(2)
  const partners = useRescuePartners()
  const create = useCreateRescueOffer()
  const [ingredientId, setIngredientId] = useState('')
  const [qty, setQty] = useState('')
  const [pickupBy, setPickupBy] = useState(tonight())
  const [partnerId, setPartnerId] = useState('')
  const [note, setNote] = useState('')
  const [checks, setChecks] = useState<Record<SafetyCheck, boolean>>({ kept_cold: false, within_date: false, sealed_labelled: false, never_served: false })
  const [tried, setTried] = useState(false)

  const allChecked = CHECKS.every((c) => checks[c])
  const valid = ingredientId !== '' && Number(qty) > 0 && pickupBy !== '' && allChecked
  const suggestions = (expiring.data?.items ?? []).filter((e) => e.at_risk_qty > 0).slice(0, 4)

  const submit = async () => {
    setTried(true)
    if (!valid) return
    await create.mutateAsync({
      ingredient_id: Number(ingredientId),
      qty: Number(qty),
      pickup_by: toOffsetTimestamp(pickupBy),
      partner_id: partnerId ? Number(partnerId) : undefined,
      note: note.trim() || undefined,
      safety_checks: checks,
    })
    onDone()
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
      {suggestions.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted">{t('rescue.fromExpiring')}</span>
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((e) => (
              <button
                key={e.batch.id}
                type="button"
                onClick={() => {
                  setIngredientId(String(e.ingredient.id))
                  setQty(String(e.at_risk_qty))
                }}
                className="rounded-full border border-line bg-surface px-3 py-1 text-xs text-ink hover:bg-cream-100"
              >
                {localized(e.ingredient.name, lang)} · {formatQty(e.at_risk_qty, e.ingredient.unit, lang)}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
        <Field id="rescue-ingredient" label={t('form.ingredient')} error={tried && !ingredientId ? t('form.errors.required') : undefined}>
          <IngredientSelect id="rescue-ingredient" value={ingredientId} onChange={(e) => setIngredientId(e.target.value)} aria-invalid={tried && !ingredientId} />
        </Field>
        <Field id="rescue-qty" label={t('form.qty')} error={tried && !(Number(qty) > 0) ? t('form.errors.positive') : undefined}>
          <Input id="rescue-qty" type="number" inputMode="decimal" min="0" step="any" value={qty} onChange={(e) => setQty(e.target.value)} aria-invalid={tried && !(Number(qty) > 0)} />
        </Field>
        <Field id="rescue-pickup" label={t('rescue.pickupByLabel')} error={tried && !pickupBy ? t('form.errors.required') : undefined}>
          <Input id="rescue-pickup" type="datetime-local" value={pickupBy} onChange={(e) => setPickupBy(e.target.value)} />
        </Field>
        <Field id="rescue-partner" label={t('rescue.partnerOptional')}>
          <Select id="rescue-partner" value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
            <option value="">{t('rescue.anyPartner')}</option>
            {(partners.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {localized(p.name, lang)}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field id="rescue-note" label={t('form.note')}>
        <Textarea id="rescue-note" value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>

      <fieldset className="flex flex-col gap-2 rounded-[var(--radius-control)] border border-line p-3">
        <legend className="flex items-center gap-1.5 px-1 text-sm font-medium text-ink">
          <ShieldCheck className="size-4 text-brand-700" aria-hidden />
          {t('rescue.safetyTitle')}
        </legend>
        {CHECKS.map((c) => (
          <label key={c} className="flex items-start gap-2 text-sm text-ink">
            <input type="checkbox" className="mt-0.5 size-4 accent-brand-800" checked={checks[c]} onChange={(e) => setChecks((prev) => ({ ...prev, [c]: e.target.checked }))} />
            {t(`rescue.safety.${c}`)}
          </label>
        ))}
        {tried && !allChecked && (
          <p role="alert" className="text-xs text-danger">
            {t('rescue.safetyRequired')}
          </p>
        )}
      </fieldset>

      <FormFeedback success={null} error={create.error} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>
          {t('form.cancel')}
        </Button>
        <Button type="submit" disabled={create.isPending}>
          {t('rescue.send')}
        </Button>
      </div>
    </form>
  )
}

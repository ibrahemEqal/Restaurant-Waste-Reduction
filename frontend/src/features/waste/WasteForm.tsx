import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { ApiClientError } from '@/api/client'
import { useIngredients } from '@/api/hooks/inventory'
import { useCreateWaste } from '@/api/hooks/waste'
import type { Ingredient, WasteEntry, WasteReason, WasteStage } from '@/api/types'
import { Money } from '@/components/common/Money'
import { Button } from '@/components/ui/button'
import { Field, Input, Select, Textarea } from '@/components/ui/field'
import { useLang } from '@/i18n'
import { localized, unitLabel } from '@/lib/format'
import { localDateTimeValue, toOffsetTimestamp } from '@/lib/period'
import { CATEGORY_ORDER, WASTE_REASONS, WASTE_STAGES } from './options'


// Messages are i18n keys under form.errors.
const schema = z.object({
  ingredient_id: z.number({ error: 'ingredient' }).int().positive('ingredient'),
  qty: z.number({ error: 'qty' }).positive('qty'),
  reason: z.enum(WASTE_REASONS as [WasteReason, ...WasteReason[]], { error: 'reason' }),
  stage: z.enum(WASTE_STAGES as [WasteStage, ...WasteStage[]], { error: 'stage' }),
  note: z.string().max(200),
  logged_at: z.string().min(1),
})
type FormValues = z.infer<typeof schema>

const toNumber = (v: unknown) => (v === '' || v === null || v === undefined ? undefined : Number(v))

export function WasteForm({ onSaved, onCancel }: { onSaved: (entry: WasteEntry) => void; onCancel: () => void }) {
  const { t } = useTranslation()
  const lang = useLang()
  const ingredients = useIngredients()
  const create = useCreateWaste()
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { note: '', logged_at: localDateTimeValue() },
  })

  const [ingredientId, qty] = useWatch({ control, name: ['ingredient_id', 'qty'] })
  const ingredient = ingredients.data?.items.find((i) => i.id === ingredientId)
  const estimate = ingredient && qty > 0 ? qty * ingredient.unit_cost : null

  const groups = CATEGORY_ORDER.map((category) => ({
    category,
    items: (ingredients.data?.items ?? [])
      .filter((i) => i.category === category)
      .sort((a, b) => localized(a.name, lang).localeCompare(localized(b.name, lang), lang)),
  })).filter((g) => g.items.length)

  const onSubmit = handleSubmit(async (values) => {
    const entry = await create.mutateAsync({
      ingredient_id: values.ingredient_id,
      qty: values.qty,
      reason: values.reason,
      stage: values.stage,
      source: 'manual',
      note: values.note.trim() || undefined,
      logged_at: toOffsetTimestamp(values.logged_at),
    })
    onSaved(entry)
  })

  const error = (key?: string) => (key ? t(`form.errors.${key}`) : undefined)
  const described = (name: string, has: boolean) => (has ? { 'aria-invalid': true, 'aria-describedby': `${name}-error` } : {})

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4" noValidate>
      <Field id="ingredient_id" label={t('form.ingredient')} error={error(errors.ingredient_id?.message)}>
        <Select
          id="ingredient_id"
          defaultValue=""
          disabled={ingredients.isPending}
          {...described('ingredient_id', Boolean(errors.ingredient_id))}
          {...register('ingredient_id', { setValueAs: toNumber })}
        >
          <option value="" disabled>
            {t('form.choose')}
          </option>
          {groups.map((g) => (
            <optgroup key={g.category} label={t(`ingredientCategory.${g.category}`)}>
              {g.items.map((i: Ingredient) => (
                <option key={i.id} value={i.id}>
                  {localized(i.name, lang)}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </Field>

      <Field id="qty" label={t('form.qty')} error={error(errors.qty?.message)}>
        <div className="relative">
          <Input
            id="qty"
            type="number"
            inputMode="decimal"
            step="any"
            min="0"
            className="pe-16"
            {...described('qty', Boolean(errors.qty))}
            {...register('qty', { setValueAs: toNumber })}
          />
          {ingredient && (
            <span className="pointer-events-none absolute inset-y-0 end-3 my-auto h-fit text-sm text-muted">
              {unitLabel(ingredient.unit, lang)}
            </span>
          )}
        </div>
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="reason" label={t('form.reason')} error={error(errors.reason?.message)}>
          <Select id="reason" defaultValue="" {...described('reason', Boolean(errors.reason))} {...register('reason', { setValueAs: (v: string) => v || undefined })}>
            <option value="" disabled>
              {t('form.choose')}
            </option>
            {WASTE_REASONS.map((r) => (
              <option key={r} value={r}>
                {t(`reason.${r}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="stage" label={t('form.stage')} error={error(errors.stage?.message)}>
          <Select id="stage" defaultValue="" {...described('stage', Boolean(errors.stage))} {...register('stage', { setValueAs: (v: string) => v || undefined })}>
            <option value="" disabled>
              {t('form.choose')}
            </option>
            {WASTE_STAGES.map((s) => (
              <option key={s} value={s}>
                {t(`stage.${s}`)}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <Field id="logged_at" label={t('form.loggedAt')}>
        <Input id="logged_at" type="datetime-local" max={localDateTimeValue()} {...register('logged_at')} />
      </Field>

      <Field id="note" label={t('form.note')}>
        <Textarea id="note" placeholder={t('form.notePlaceholder')} maxLength={200} {...register('note')} />
      </Field>

      <div className="flex items-center justify-between rounded-[var(--radius-control)] bg-cream-100 px-4 py-3" aria-live="polite">
        <span className="text-sm text-muted">{t('form.estimatedCost')}</span>
        {estimate === null ? <span className="text-muted">—</span> : <Money value={estimate} className="text-lg font-bold text-danger" />}
      </div>

      {create.isError && (
        <p role="alert" className="text-sm text-danger">
          {create.error instanceof ApiClientError ? create.error.userMessage(lang) : t('common.error')}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {t('form.cancel')}
        </Button>
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? t('form.saving') : t('form.save')}
        </Button>
      </div>
    </form>
  )
}

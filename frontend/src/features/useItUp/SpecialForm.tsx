import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCreateSpecial } from '@/api/hooks/useItUp'
import type { UseItUpDish, UseItUpItem } from '@/api/proposed'
import { Money } from '@/components/common/Money'
import { Button } from '@/components/ui/button'
import { Field, Input, Select } from '@/components/ui/field'
import { FormFeedback } from '@/features/entry/FormFeedback'
import { useLang } from '@/i18n'
import { formatPct, localized } from '@/lib/format'

const DISCOUNTS = [0, 0.1, 0.15, 0.2, 0.25] as const

/** Make a dish today's special to use an at-risk ingredient (FE-8.2). */
export function SpecialForm({ item, dish, onDone }: { item: UseItUpItem; dish: UseItUpDish; onDone: () => void }) {
  const { t } = useTranslation()
  const lang = useLang()
  const create = useCreateSpecial()
  const [discount, setDiscount] = useState<number>(0.1)
  const [target, setTarget] = useState(String(dish.extra_portions))
  const targetNum = Number(target)
  const validTarget = Number.isInteger(targetNum) && targetNum >= 1 && targetNum <= 500

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        if (!validTarget) return
        create.mutate({ menu_item_id: dish.menu_item.id, ingredient_id: item.ingredient.id, discount_pct: discount, target_portions: targetNum }, { onSuccess: onDone })
      }}
    >
      <p className="text-sm text-ink">
        {t('useItUp.specialFor', { dish: localized(dish.menu_item.name, lang), ingredient: localized(item.ingredient.name, lang) })}
      </p>
      <Field id="special-discount" label={t('useItUp.discount')}>
        <Select id="special-discount" value={String(discount)} onChange={(e) => setDiscount(Number(e.target.value))}>
          {DISCOUNTS.map((d) => (
            <option key={d} value={d}>
              {d === 0 ? t('useItUp.noDiscount') : formatPct(d, lang)}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="special-target" label={t('useItUp.target')} error={validTarget ? undefined : t('useItUp.targetInvalid')}>
        <Input id="special-target" type="number" inputMode="numeric" min={1} max={500} value={target} onChange={(e) => setTarget(e.target.value)} />
        <p className="text-xs text-muted">{t('useItUp.targetHint', { count: dish.extra_portions })}</p>
      </Field>
      <div className="flex items-baseline justify-between rounded-[var(--radius-control)] bg-cream-100 p-3 text-sm">
        <span className="text-muted">{t('useItUp.specialPrice')}</span>
        <span className="flex items-baseline gap-2">
          {discount > 0 && <Money value={dish.price} className="text-xs text-muted line-through" />}
          <Money value={Math.round(dish.price * (1 - discount) * 100) / 100} className="text-lg font-bold text-ink" />
        </span>
      </div>
      <FormFeedback success={null} error={create.error} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>
          {t('form.cancel')}
        </Button>
        <Button type="submit" disabled={create.isPending || !validTarget}>
          {t('useItUp.confirmSpecial')}
        </Button>
      </div>
    </form>
  )
}

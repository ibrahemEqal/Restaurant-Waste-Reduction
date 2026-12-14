import { Star } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useSpecials } from '@/api/hooks/useItUp'
import { Money } from '@/components/common/Money'
import { Card } from '@/components/ui/card'
import { useLang } from '@/i18n'
import { localized } from '@/lib/format'

/** Today's specials, so the kitchen preps for them (FE-8.2). Hidden when there are none. */
export function KitchenSpecials() {
  const { t } = useTranslation()
  const lang = useLang()
  const specials = useSpecials('active')
  const items = specials.data ?? []
  if (!items.length) return null
  return (
    <Card className="mb-4 flex flex-col gap-2 border-warning/40 bg-warning/5 p-4">
      <h2 className="flex items-center gap-1.5 font-semibold text-ink">
        <Star className="size-4 text-warning" aria-hidden />
        {t('useItUp.todaySpecials')}
      </h2>
      <ul className="flex flex-col gap-1.5 text-sm">
        {items.map((s) => (
          <li key={s.id} className="flex items-baseline justify-between gap-2">
            <span className="text-ink">
              {localized(s.menu_item.name, lang)}
              {s.ingredient && <span className="text-xs text-muted"> · {t('useItUp.uses', { ingredient: localized(s.ingredient.name, lang) })}</span>}
            </span>
            <span className="flex shrink-0 items-baseline gap-2">
              <span className="text-xs text-muted">{t('useItUp.targetPlates', { count: s.target_portions })}</span>
              <Money value={s.special_price} className="font-semibold text-ink" />
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

import { CheckCircle2, Star } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { useCreateFeedback } from '@/api/hooks/feedback'
import { useMenuItems } from '@/api/hooks/menu'
import type { MenuCategory } from '@/api/types'
import { LangToggle } from '@/components/common/LangToggle'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, Select } from '@/components/ui/field'
import { FormFeedback } from '@/features/entry/FormFeedback'
import { useLang } from '@/i18n'
import { localized } from '@/lib/format'
import { cn } from '@/lib/utils'

const FOOD: ReadonlySet<MenuCategory> = new Set(['pizza', 'pasta', 'manakish', 'focaccia', 'salad', 'calzone', 'appetizer', 'dessert', 'main', 'breakfast', 'sandwich'])
const MAX_COMMENT = 500

/** Customer-facing rating form, opened from a table QR code (FE-9.3). No sign-in. */
export function RatePage() {
  const { t } = useTranslation()
  const [params] = useSearchParams()
  const source = params.get('src') === 'qr' ? 'qr' : 'app'
  const preset = params.get('dish') ?? ''
  const [done, setDone] = useState(false)

  return (
    <div className="flex min-h-dvh flex-col items-center bg-cream-50 px-4 pb-10">
      <header className="flex w-full max-w-md items-center justify-between py-4">
        <span className="flex items-center gap-2">
          <img src="/logo.png" alt="" className="size-9 rounded-xl" />
          <span className="font-bold text-ink">{t('app.restaurant')}</span>
        </span>
        <LangToggle />
      </header>
      <Card className="flex w-full max-w-md flex-col gap-5 p-6">
        {done ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <CheckCircle2 className="size-12 text-success" aria-hidden />
            <h1 className="text-xl font-bold text-ink">{t('rate.thanks')}</h1>
            <p className="text-sm text-muted">{t('rate.thanksBody')}</p>
            <Button variant="secondary" onClick={() => setDone(false)}>
              {t('rate.another')}
            </Button>
          </div>
        ) : (
          <RateForm source={source} preset={preset} onDone={() => setDone(true)} />
        )}
      </Card>
      <p className="mt-4 max-w-md text-center text-xs text-muted">{t('rate.privacy')}</p>
    </div>
  )
}

export function RateForm({ source, preset, onDone }: { source: 'qr' | 'app'; preset: string; onDone: () => void }) {
  const { t } = useTranslation()
  const lang = useLang()
  const menu = useMenuItems({ is_active: true })
  const create = useCreateFeedback()
  const [dish, setDish] = useState(preset)
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [tried, setTried] = useState(false)
  const items = (menu.data?.items ?? []).filter((m) => FOOD.has(m.category)).sort((a, b) => localized(a.name, lang).localeCompare(localized(b.name, lang), lang))

  return (
    <form
      className="flex flex-col gap-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        setTried(true)
        if (!dish || !rating) return
        create.mutate({ menu_item_id: Number(dish), rating, comment: comment.trim() || null, source }, { onSuccess: onDone })
      }}
    >
      <div>
        <h1 className="text-xl font-bold text-ink">{t('rate.title')}</h1>
        <p className="text-sm text-muted">{t('rate.subtitle')}</p>
      </div>
      <Field id="rate-dish" label={t('rate.dish')} error={tried && !dish ? t('form.errors.required') : undefined}>
        <Select id="rate-dish" value={dish} disabled={menu.isPending} onChange={(e) => setDish(e.target.value)}>
          <option value="" disabled>
            {t('form.choose')}
          </option>
          {items.map((m) => (
            <option key={m.id} value={m.id}>
              {localized(m.name, lang)}
            </option>
          ))}
        </Select>
      </Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-ink">{t('rate.stars')}</legend>
        <div className="flex justify-center gap-2" role="radiogroup" aria-label={t('rate.stars')}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={t('feedback.starsLabel', { value: n })}
              onClick={() => setRating(n)}
              className="rounded-full p-1 focus-visible:outline-2 focus-visible:outline-brand-600"
            >
              <Star className={cn('size-10 transition-colors', n <= rating ? 'fill-warning text-warning' : 'text-line')} aria-hidden />
            </button>
          ))}
        </div>
        {tried && !rating && (
          <p role="alert" className="text-center text-xs text-danger">
            {t('rate.starsRequired')}
          </p>
        )}
      </fieldset>
      <Field id="rate-comment" label={t('rate.comment')}>
        <textarea
          id="rate-comment"
          rows={3}
          maxLength={MAX_COMMENT}
          dir="auto"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={t('rate.commentPlaceholder')}
          className="rounded-[var(--radius-control)] border border-line bg-surface p-3 text-sm text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-brand-600"
        />
      </Field>
      <FormFeedback success={null} error={create.error} />
      <Button type="submit" size="lg" disabled={create.isPending}>
        {create.isPending ? t('rate.sending') : t('rate.send')}
      </Button>
    </form>
  )
}

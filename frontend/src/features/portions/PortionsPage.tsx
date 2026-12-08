import { Camera, FlaskConical, ImageUp } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { API_MODE } from '@/api/client'
import { useMenuItems } from '@/api/hooks/menu'
import { useEstimatePortion } from '@/api/hooks/organization'
import type { PortionEstimate } from '@/api/proposed'
import type { MenuCategory } from '@/api/types'
import { Money } from '@/components/common/Money'
import { PageHeader } from '@/components/common/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, Select } from '@/components/ui/field'
import { FormFeedback } from '@/features/entry/FormFeedback'
import { useLang, type Lang } from '@/i18n'
import { formatNumber, formatPct, localized } from '@/lib/format'

const STATUS_TONE = { ok: 'success', over: 'danger', under: 'warning' } as const
// Plated food only: drinks and hookah are not checked by photo.
const PLATED: ReadonlySet<MenuCategory> = new Set(['pizza', 'pasta', 'manakish', 'focaccia', 'salad', 'calzone', 'appetizer', 'dessert', 'main', 'breakfast', 'sandwich'])

/** Experimental: photo of a plated dish → estimated portion vs the recipe (FE-7.3). */
export function PortionsPage() {
  const { t } = useTranslation()
  const lang = useLang()
  const menu = useMenuItems({ is_active: true })
  const estimate = useEstimatePortion()
  const [itemId, setItemId] = useState('')
  const [image, setImage] = useState<File | null>(null)
  const [tried, setTried] = useState(false)
  const preview = useMemo(() => (image ? URL.createObjectURL(image) : null), [image])
  useEffect(() => () => (preview ? URL.revokeObjectURL(preview) : undefined), [preview])

  const items = (menu.data?.items ?? []).filter((m) => PLATED.has(m.category) && m.recipe.length > 0).sort((a, b) => localized(a.name, lang).localeCompare(localized(b.name, lang), lang))
  const valid = itemId !== '' && image !== null

  return (
    <>
      <PageHeader title={t('nav.portions')} description={t('portions.description')} />
      <p className="mb-5 flex gap-2 rounded-[var(--radius-control)] bg-warning/10 p-3 text-xs text-ink">
        <FlaskConical className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />
        <span>
          {t('portions.experimental')} {API_MODE === 'mock' && t('portions.mockNote')}
        </span>
      </p>
      <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <Card className="flex flex-col gap-4 p-5">
          <Field id="portion-item" label={t('portions.dish')} error={tried && !itemId ? t('form.errors.required') : undefined}>
            <Select
              id="portion-item"
              value={itemId}
              disabled={menu.isPending}
              onChange={(e) => {
                setItemId(e.target.value)
                estimate.reset()
              }}
            >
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

          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-ink">{t('portions.photo')}</span>
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-[var(--radius-card)] border-2 border-dashed border-line bg-cream-50 p-4 text-center text-sm text-muted hover:bg-cream-100">
              {preview ? (
                <img src={preview} alt={t('portions.previewAlt')} className="max-h-64 w-full rounded-[var(--radius-control)] object-contain" />
              ) : (
                <>
                  <Camera className="size-8" aria-hidden />
                  {t('portions.takePhoto')}
                </>
              )}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={(e) => {
                  setImage(e.target.files?.[0] ?? null)
                  estimate.reset()
                }}
              />
            </label>
            {tried && !image && (
              <p role="alert" className="text-xs text-danger">
                {t('portions.photoRequired')}
              </p>
            )}
          </div>

          <FormFeedback success={null} error={estimate.error} />
          <Button
            disabled={estimate.isPending}
            onClick={() => {
              setTried(true)
              if (valid && image) estimate.mutate({ menuItemId: Number(itemId), image })
            }}
          >
            <ImageUp className="size-4" aria-hidden />
            {estimate.isPending ? t('portions.checking') : t('portions.check')}
          </Button>
        </Card>

        {estimate.data ? (
          <Result r={estimate.data} lang={lang} />
        ) : (
          <Card className="flex items-center justify-center p-8 text-center text-sm text-muted">{t('portions.empty')}</Card>
        )}
      </div>
    </>
  )
}

function Result({ r, lang }: { r: PortionEstimate; lang: Lang }) {
  const { t } = useTranslation()
  const g = (v: number) => `${formatNumber(v, lang, 0)} ${t('portions.grams')}`
  return (
    <Card className="flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-ink">{localized(r.menu_item.name, lang)}</h2>
        <Badge tone={STATUS_TONE[r.status]}>{t(`portions.status.${r.status}`)}</Badge>
      </div>
      <dl className="grid grid-cols-3 gap-3 text-sm">
        <div>
          <dt className="text-xs text-muted">{t('portions.estimated')}</dt>
          <dd className="tabular text-xl font-bold text-ink">{g(r.estimated_g)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">{t('portions.recipe')}</dt>
          <dd className="tabular text-xl font-bold text-ink">{g(r.recipe_g)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">{t('portions.diff')}</dt>
          <dd className={r.status === 'ok' ? 'tabular text-xl font-bold text-ink' : 'tabular text-xl font-bold text-danger'}>{formatPct(r.diff_pct, lang, { signed: true })}</dd>
        </div>
      </dl>
      <div className="flex flex-col gap-1.5">
        <span className="flex justify-between text-xs text-muted">
          {t('portions.confidence')}
          <span className="tabular">{formatPct(r.confidence, lang)}</span>
        </span>
        <div className="h-2 rounded-full bg-cream-100">
          <div className="h-2 rounded-full bg-info" style={{ inlineSize: `${r.confidence * 100}%` }} />
        </div>
      </div>
      {r.extra_cost_per_plate > 0 && (
        <p className="text-sm text-ink">
          {t('portions.extraCost')} <Money value={r.extra_cost_per_plate} className="font-semibold text-danger" />
        </p>
      )}
      <p className="text-xs text-muted">{t(`portions.advice.${r.status}`)}</p>
      <p className="text-xs text-muted">{t('portions.model', { model: r.model })}</p>
    </Card>
  )
}

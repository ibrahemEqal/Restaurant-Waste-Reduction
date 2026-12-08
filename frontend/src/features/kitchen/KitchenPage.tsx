import { CheckCircle2, Mic, Square, Wand2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiClientError } from '@/api/client'
import { useWasteBreakdown } from '@/api/hooks/analytics'
import { useIngredients } from '@/api/hooks/inventory'
import { useDeleteWaste, useParseWaste } from '@/api/hooks/waste'
import type { WasteEntry, WasteParseResult, WasteSource } from '@/api/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { useLang } from '@/i18n'
import { formatMoney, formatPct, formatQty, localized } from '@/lib/format'
import { presetPeriod } from '@/lib/period'
import { cn } from '@/lib/utils'
import { speechSupported, useSpeechInput } from './speech'
import { WasteDraftForm, type DraftValues } from './WasteDraftForm'

type Pending = { values: DraftValues; source: WasteSource; parse?: WasteParseResult; heard?: string }

const EMPTY: DraftValues = { ingredient_id: null, qty: null, reason: null, stage: null, note: null }

export function KitchenPage() {
  const { t } = useTranslation()
  const lang = useLang()
  const period = useMemo(() => presetPeriod(30), [])
  const top = useWasteBreakdown(period, 'ingredient')
  const ingredients = useIngredients()
  const parse = useParseWaste()
  const undo = useDeleteWaste()
  const [text, setText] = useState('')
  const [pending, setPending] = useState<Pending | null>(null)
  const [saved, setSaved] = useState<WasteEntry | null>(null)

  const read = (value: string, source: 'nlp' | 'voice') => {
    if (!value.trim()) return
    parse.mutate(
      { text: value.trim(), lang },
      {
        onSuccess: (result) =>
          setPending({
            source,
            parse: result,
            heard: source === 'voice' ? value.trim() : undefined,
            values: { ingredient_id: result.draft.ingredient?.id ?? null, qty: result.draft.qty, reason: result.draft.reason, stage: result.draft.stage, note: result.draft.note },
          }),
      },
    )
  }
  const speech = useSpeechInput(lang, (heard) => {
    setText(heard)
    read(heard, 'voice')
  })

  const quick = (top.data?.rows ?? [])
    .map((r) => ingredients.data?.items.find((i) => String(i.id) === r.key))
    .filter((i) => i !== undefined)
    .slice(0, 8)

  const onSaved = (entry: WasteEntry) => {
    setPending(null)
    setText('')
    setSaved(entry)
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold text-ink">{t('kitchen.title')}</h1>
        <p className="text-sm text-muted">{t('kitchen.subtitle')}</p>
      </div>

      {saved && (
        <div role="status" className="flex items-center gap-3 rounded-[var(--radius-card)] border border-success/30 bg-success/10 p-3 text-sm text-ink">
          <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden />
          <span className="flex-1">
            {t('kitchen.saved', { qty: formatQty(saved.qty, saved.ingredient.unit, lang), name: localized(saved.ingredient.name, lang), cost: formatMoney(saved.cost, lang) })}
          </span>
          <Button size="sm" variant="ghost" disabled={undo.isPending} onClick={() => undo.mutate(saved.id, { onSuccess: () => setSaved(null) })}>
            {t('kitchen.undo')}
          </Button>
        </div>
      )}

      <section aria-labelledby="quick-title" className="flex flex-col gap-2">
        <h2 id="quick-title" className="text-sm font-semibold text-muted">
          {t('kitchen.quick')}
        </h2>
        {top.isPending || ingredients.isPending ? (
          <Skeleton className="h-48 w-full" />
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {quick.map((ing) => (
              <button
                key={ing.id}
                type="button"
                onClick={() => setPending({ source: 'manual', values: { ...EMPTY, ingredient_id: ing.id } })}
                className="flex min-h-20 flex-col items-start justify-between rounded-[var(--radius-card)] border border-line bg-surface p-3 text-start shadow-[var(--shadow-soft)] transition-colors active:bg-brand-50 hover:border-brand-600"
              >
                <span className="font-semibold leading-snug text-ink">{localized(ing.name, lang)}</span>
                <span className="text-xs text-muted">{formatMoney(ing.unit_cost, lang)} / {t(`units.${ing.unit}`)}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      <Card className="flex flex-col gap-3 p-4">
        <h2 className="font-semibold text-ink">{t('kitchen.describe')}</h2>
        <Textarea
          aria-label={t('kitchen.describe')}
          placeholder={t('kitchen.describePlaceholder')}
          value={speech.listening ? speech.interim : text}
          onChange={(e) => setText(e.target.value)}
          readOnly={speech.listening}
          className="min-h-24 text-base"
        />
        <div className="flex gap-2">
          {speechSupported && (
            <Button
              variant={speech.listening ? 'danger' : 'secondary'}
              size="lg"
              className={cn('flex-1', speech.listening && 'animate-pulse')}
              onClick={speech.toggle}
              aria-pressed={speech.listening}
            >
              {speech.listening ? <Square className="size-5" aria-hidden /> : <Mic className="size-5" aria-hidden />}
              {speech.listening ? t('kitchen.listening') : t('kitchen.speak')}
            </Button>
          )}
          <Button size="lg" className="flex-1" disabled={!text.trim() || parse.isPending || speech.listening} onClick={() => read(text, 'nlp')}>
            <Wand2 className="size-5" aria-hidden />
            {parse.isPending ? t('kitchen.understanding') : t('kitchen.understand')}
          </Button>
        </div>
        {!speechSupported && <p className="text-xs text-muted">{t('kitchen.noVoice')}</p>}
        {speech.error && <p className="text-sm text-warning">{t('kitchen.voiceError')}</p>}
        {parse.isError && (
          <p role="alert" className="text-sm text-danger">
            {parse.error instanceof ApiClientError ? parse.error.userMessage(lang) : t('common.error')}
          </p>
        )}
      </Card>

      <Dialog open={pending !== null} onClose={() => setPending(null)} title={t('kitchen.confirm')}>
        {pending && (
          <div className="flex flex-col gap-4">
            {pending.parse && (
              <div className="flex flex-col gap-2 text-sm">
                {pending.heard && <p className="text-muted">{t('kitchen.heard', { text: pending.heard })}</p>}
                <div className="flex flex-wrap gap-2">
                  <Badge tone="brand">{t(`kitchen.parser.${pending.parse.parser}`)}</Badge>
                  <Badge tone="neutral">{t('kitchen.confidence', { value: formatPct(pending.parse.confidence, lang) })}</Badge>
                </div>
                {pending.parse.missing_fields.length > 0 && (
                  <p className="text-warning">
                    {t('kitchen.missing', { fields: pending.parse.missing_fields.map((f) => t(`kitchen.fields.${f}`, { defaultValue: f })).join(lang === 'ar' ? '، ' : ', ') })}
                  </p>
                )}
              </div>
            )}
            <WasteDraftForm initial={pending.values} source={pending.source} onSaved={onSaved} />
          </div>
        )}
      </Dialog>
    </div>
  )
}

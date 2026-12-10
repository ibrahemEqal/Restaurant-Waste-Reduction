import { Scale, Trash2, Zap } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { API_MODE, ApiClientError } from '@/api/client'
import { useSettings } from '@/api/hooks/meta'
import { useIngredients } from '@/api/hooks/inventory'
import { useAssignReading, useDiscardReading, usePendingReadings, useSimulateReading } from '@/api/hooks/iot'
import type { IotReading, WasteEntry, WasteReason, WasteStage } from '@/api/types'
import { ErrorState } from '@/components/common/States'
import { StatusTabs } from '@/components/common/StatusTabs'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, Input, Select } from '@/components/ui/field'
import { WASTE_REASONS, WASTE_STAGES } from '@/features/waste/options'
import { useLang } from '@/i18n'
import { formatMoney, formatNumber, formatQty, localized } from '@/lib/format'

function ReadingCard({ reading, onLogged }: { reading: IotReading; onLogged: (entry: WasteEntry) => void }) {
  const { t } = useTranslation()
  const lang = useLang()
  const ingredients = useIngredients()
  const assign = useAssignReading()
  const discard = useDiscardReading()
  const [ingredientId, setIngredientId] = useState<number | null>(null)
  const [reason, setReason] = useState<WasteReason>('overproduction')
  const [stage, setStage] = useState<WasteStage>('prep')
  const [pieces, setPieces] = useState('')

  const ingredient = ingredients.data?.items.find((i) => i.id === ingredientId)
  const byPiece = ingredient?.unit === 'pcs'
  const valid = ingredientId !== null && (!byPiece || Number(pieces) > 0)
  const error = assign.error ?? discard.error
  const time = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en', { hour: 'numeric', minute: '2-digit' }).format(new Date(reading.measured_at))

  return (
    <Card className="flex flex-col gap-4 p-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="tabular text-5xl font-bold text-brand-800">
            {formatNumber(reading.weight_kg, lang, 3)}
            <span className="ms-1 text-xl font-semibold text-muted">{t('units.kg')}</span>
          </div>
          <div className="mt-1 text-xs text-muted">
            {t('scale.device', { id: reading.device_id })} · {t('scale.at', { time })}
          </div>
        </div>
        <Button variant="ghost" size="sm" disabled={discard.isPending} onClick={() => discard.mutate(reading.id)}>
          <Trash2 className="size-4" aria-hidden />
          {t('scale.discard')}
        </Button>
      </div>

      <Field id={`reading-${reading.id}-ingredient`} label={t('kitchen.ingredient')}>
        <Select id={`reading-${reading.id}-ingredient`} value={ingredientId ?? ''} onChange={(e) => setIngredientId(e.target.value ? Number(e.target.value) : null)}>
          <option value="">{t('form.choose')}</option>
          {(ingredients.data?.items ?? []).map((i) => (
            <option key={i.id} value={i.id}>
              {localized(i.name, lang)}
            </option>
          ))}
        </Select>
      </Field>
      {byPiece && (
        <Field id={`reading-${reading.id}-pieces`} label={t('scale.pieces')}>
          <Input id={`reading-${reading.id}-pieces`} type="number" inputMode="numeric" min={1} value={pieces} onChange={(e) => setPieces(e.target.value)} />
          <p className="text-xs text-muted">{t('scale.piecesHint')}</p>
        </Field>
      )}
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-ink">{t('kitchen.reason')}</span>
        <StatusTabs label={t('kitchen.reason')} value={reason} onChange={setReason} options={WASTE_REASONS.map((r) => ({ value: r, label: t(`reason.${r}`) }))} />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-ink">{t('kitchen.stage')}</span>
        <StatusTabs label={t('kitchen.stage')} value={stage} onChange={setStage} options={WASTE_STAGES.map((s) => ({ value: s, label: t(`stage.${s}`) }))} />
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error instanceof ApiClientError ? error.userMessage(lang) : t('common.error')}
        </p>
      )}
      <Button
        size="lg"
        disabled={!valid || assign.isPending}
        onClick={() =>
          ingredientId !== null &&
          assign.mutate({ id: reading.id, ingredient_id: ingredientId, reason, stage, qty_override: byPiece ? Number(pieces) : undefined }, { onSuccess: onLogged })
        }
      >
        {t('scale.assign')}
        {ingredient && !byPiece && <span className="tabular opacity-80">· {formatMoney(reading.weight_kg * ingredient.unit_cost, lang)}</span>}
      </Button>
    </Card>
  )
}

export function ScalePage() {
  const { t } = useTranslation()
  const lang = useLang()
  const readings = usePendingReadings()
  const simulate = useSimulateReading()
  const settings = useSettings()
  const [logged, setLogged] = useState<WasteEntry | null>(null)
  const items = readings.data?.items ?? []

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink">{t('scale.title')}</h1>
          <p className="text-sm text-muted">{t('scale.subtitle')}</p>
        </div>
        {(API_MODE === 'mock' || settings.data?.demo_mode) && <Button variant="secondary" disabled={simulate.isPending} onClick={() => simulate.mutate(undefined)}>
          <Zap className="size-4" aria-hidden />
          {simulate.isPending ? t('scale.simulating') : t('scale.simulate')}
        </Button>}
      </div>

      {simulate.isError && <ErrorState error={simulate.error} onRetry={() => simulate.mutate(undefined)} />}

      {logged && (
        <p role="status" className="rounded-[var(--radius-card)] border border-success/30 bg-success/10 p-3 text-sm text-ink">
          {t('kitchen.saved', { qty: formatQty(logged.qty, logged.ingredient.unit, lang), name: localized(logged.ingredient.name, lang), cost: formatMoney(logged.cost, lang) })}
        </p>
      )}

      {readings.isError ? (
        <ErrorState error={readings.error} onRetry={() => void readings.refetch()} />
      ) : items.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-10 text-center">
          <span className="relative grid size-16 place-items-center rounded-full bg-brand-50 text-brand-800">
            <span className="absolute inset-0 animate-ping rounded-full bg-brand-100 opacity-60" aria-hidden />
            <Scale className="relative size-8" aria-hidden />
          </span>
          <p className="font-semibold text-ink">{t('scale.waiting')}</p>
          <p className="text-xs text-muted">{t('scale.polling')}</p>
        </Card>
      ) : (
        <section aria-labelledby="pending-title" className="flex flex-col gap-3">
          <h2 id="pending-title" className="text-sm font-semibold text-muted">
            {t('scale.pending')} · <span className="tabular">{items.length}</span>
          </h2>
          {items.map((r) => (
            <ReadingCard key={r.id} reading={r} onLogged={setLogged} />
          ))}
        </section>
      )}
    </div>
  )
}

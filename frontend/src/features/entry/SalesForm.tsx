import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { API_MODE } from '@/api/client'
import { useSpecials } from '@/api/hooks/useItUp'
import { useCreateSales, useSalesSummary } from '@/api/hooks/catalog'
import { useMenuCategories, useMenuItems } from '@/api/hooks/menu'
import { Money } from '@/components/common/Money'
import { EmptyState } from '@/components/common/States'
import { Button } from '@/components/ui/button'
import { Field, Input, Select } from '@/components/ui/field'
import { useLang } from '@/i18n'
import { formatNumber, localized } from '@/lib/format'
import { localDateTimeValue, toOffsetTimestamp, today } from '@/lib/period'
import { FormFeedback } from './FormFeedback'

type Line = { key: number; menu_item_id: number | null; qty: string; special: boolean }
let nextKey = 1
const newLine = (): Line => ({ key: nextKey++, menu_item_id: null, qty: '1', special: false })

/** Record sold dishes (POST /sales) for restaurants without a POS export; stock leaves by recipe. */
export function SalesForm() {
  const { t } = useTranslation()
  const lang = useLang()
  const categories = useMenuCategories()
  const items = useMenuItems({ is_active: true })
  const create = useCreateSales()
  const specials = useSpecials('active')
  const day = today()
  const todaySales = useSalesSummary({ from: day, to: day }, 'menu_item')
  const [lines, setLines] = useState<Line[]>([newLine()])
  const [soldAt, setSoldAt] = useState(localDateTimeValue())
  const [saved, setSaved] = useState<string | null>(null)

  const all = items.data?.items ?? []
  const byId = new Map(all.map((i) => [i.id, i]))
  const ready = lines.filter((l) => l.menu_item_id && Number(l.qty) > 0)
  const specialsByDish = new Map((specials.data ?? []).map((item) => [item.menu_item.id, item]))
  const promotion = (line: Line) => line.special ? specialsByDish.get(line.menu_item_id!) : undefined
  const hasPromotion = ready.some((line) => line.special)
  const stalePromotion = ready.some((line) => line.special && !promotion(line))
  const total = ready.reduce((s, l) => s + (promotion(l)?.special_price ?? byId.get(l.menu_item_id!)?.price ?? 0) * Number(l.qty), 0)
  const update = (key: number, patch: Partial<Line>) => setLines(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)))

  const submit = async () => {
    setSaved(null)
    if (!ready.length || stalePromotion) return
    const result = await create.mutateAsync({
      sold_at: hasPromotion ? undefined : toOffsetTimestamp(soldAt),
      lines: ready.map((l) => ({
        menu_item_id: l.menu_item_id!, qty: Math.round(Number(l.qty)), special_id: promotion(l)?.id,
      })),
    })
    setSaved(t('entry.salesSaved', { count: result.created }))
    setLines([newLine()])
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[3fr_2fr] [&>*]:min-w-0">
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void submit().catch(() => undefined)
        }}
      >
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-medium">{t('entry.soldItems')}</legend>
          {lines.map((line, index) => (
            <div key={line.key} className="flex flex-wrap items-center gap-2">
              <Select
                aria-label={t('entry.lineItem', { n: index + 1 })}
                value={line.menu_item_id ?? ''}
                onChange={(e) => update(line.key, { menu_item_id: Number(e.target.value), special: false })}
                className="min-w-0 flex-1"
              >
                <option value="" disabled>
                  {t('form.choose')}
                </option>
                {(categories.data?.items ?? []).map((c) => {
                  const inCat = all.filter((i) => i.category === c.key)
                  return inCat.length ? (
                    <optgroup key={c.key} label={localized(c.name, lang)}>
                      {inCat.map((i) => (
                        <option key={i.id} value={i.id}>
                          {localized(i.name, lang)}
                        </option>
                      ))}
                    </optgroup>
                  ) : null
                })}
              </Select>
              <Input
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                value={line.qty}
                onChange={(e) => update(line.key, { qty: e.target.value })}
                aria-label={t('entry.lineQty', { n: index + 1 })}
                className="w-20 shrink-0"
              />
              <Button variant="ghost" size="icon" onClick={() => setLines(lines.filter((l) => l.key !== line.key))} disabled={lines.length === 1} aria-label={t('menu.removeLine')}>
                <Trash2 className="size-4" aria-hidden />
              </Button>
              {API_MODE === 'live' && line.menu_item_id !== null && (line.special || specialsByDish.has(line.menu_item_id)) && (
                <label className="flex basis-full items-center gap-2 text-sm">
                  <input type="checkbox" checked={line.special} onChange={(e) => update(line.key, { special: e.target.checked })} />
                  {t('entry.recordSpecial')}
                </label>
              )}
            </div>
          ))}
          <div>
            <Button variant="secondary" size="sm" onClick={() => setLines([...lines, newLine()])}>
              <Plus className="size-4" aria-hidden />
              {t('entry.addItem')}
            </Button>
          </div>
        </fieldset>
        <Field id="s_at" label={t('entry.soldAt')}>
          <Input id="s_at" type="datetime-local" max={localDateTimeValue()} value={soldAt} disabled={hasPromotion} onChange={(e) => setSoldAt(e.target.value)} />
          {hasPromotion && <p className="text-xs text-muted">{t('entry.specialUsesCurrentTime')}</p>}
        </Field>
        <div className="flex items-center justify-between rounded-[var(--radius-control)] bg-cream-100 px-4 py-3" aria-live="polite">
          <span className="text-sm text-muted">{t('entry.total')}</span>
          <Money value={total} className="text-lg font-bold" />
        </div>
        <p className="text-xs text-muted">{t('entry.salesNote')}</p>
        {stalePromotion && <p role="alert" className="text-sm text-danger">{t('entry.specialUnavailable')}</p>}
        <FormFeedback success={saved} error={create.error} />
        <div className="flex justify-end">
          <Button type="submit" disabled={create.isPending || !ready.length || stalePromotion}>
            {create.isPending ? t('form.saving') : t('entry.saveSales')}
          </Button>
        </div>
      </form>

      <section aria-labelledby="today-sales" className="rounded-[var(--radius-card)] border border-line bg-cream-50 p-4">
        <h3 id="today-sales" className="mb-3 font-semibold">
          {t('entry.todaySales')}
        </h3>
        {todaySales.data && todaySales.data.rows.length ? (
          <>
            <ul className="flex flex-col gap-2 text-sm">
              {todaySales.data.rows.map((r) => (
                <li key={r.key} className="flex justify-between gap-3">
                  <span className="min-w-0 truncate">
                    <span className="tabular text-muted">{formatNumber(r.qty, lang, 0)}×</span> {localized(r.label, lang)}
                  </span>
                  <Money value={r.revenue} />
                </li>
              ))}
            </ul>
            <div className="mt-3 flex justify-between border-t border-line pt-2 text-sm font-semibold">
              <span>{t('entry.total')}</span>
              <Money value={todaySales.data.totals.revenue} />
            </div>
          </>
        ) : (
          <EmptyState message={t('entry.noSalesToday')} />
        )}
      </section>
    </div>
  )
}

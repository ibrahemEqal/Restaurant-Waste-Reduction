import { Bot, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { API_MODE } from '@/api/client'
import { useCreateMenuItem, usePatchMenuItem } from '@/api/hooks/catalog'
import { useDishIdeas } from '@/api/hooks/useItUp'
import type { DishIdea } from '@/api/proposed'
import { Money, Qty } from '@/components/common/Money'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FormFeedback } from '@/features/entry/FormFeedback'
import { useLang } from '@/i18n'
import { formatPct, localized } from '@/lib/format'
import { cn } from '@/lib/utils'

/** AI ideas for new dishes from stock at risk; cost and price from the recipe (FE-8.3). */
export function DishIdeasSection({ ingredientIds }: { ingredientIds: number[] }) {
  const { t } = useTranslation()
  const ideas = useDishIdeas()

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-ink">{t('useItUp.ideasTitle')}</h2>
          <p className="text-sm text-muted">{t('useItUp.ideasDescription')}</p>
        </div>
        <Button variant="secondary" disabled={ideas.isPending} onClick={() => ideas.mutate({ ingredient_ids: ingredientIds.slice(0, 3) })}>
          <Bot className="size-4" aria-hidden />
          {ideas.isPending ? t('useItUp.thinking') : ideas.data ? t('useItUp.moreIdeas') : t('useItUp.getIdeas')}
        </Button>
      </div>
      <FormFeedback success={null} error={ideas.error} />
      {ideas.data && (
        <>
          <ul className="grid gap-3 lg:grid-cols-3">
            {ideas.data.ideas.map((idea) => (
              <IdeaCard key={localized(idea.name, 'en')} idea={idea} />
            ))}
          </ul>
          <p className="text-xs text-muted">
            {t('useItUp.ideasNote')} {API_MODE === 'mock' && t('useItUp.ideasMock')}
          </p>
        </>
      )}
    </section>
  )
}

function IdeaCard({ idea }: { idea: DishIdea }) {
  const { t } = useTranslation()
  const lang = useLang()
  const create = useCreateMenuItem()
  const hide = usePatchMenuItem()
  const [added, setAdded] = useState(false)

  const addDraft = () =>
    create.mutate(
      {
        name: idea.name,
        category: idea.category,
        price: idea.suggested_price,
        is_prepped: false,
        recipe: idea.recipe.map((l) => ({ ingredient_id: l.ingredient.id, qty: l.qty })),
      },
      // A draft stays hidden from the menu until the chef has tried it.
      { onSuccess: (item) => hide.mutate({ id: item.id, is_active: false }, { onSuccess: () => setAdded(true) }) },
    )

  return (
    <li>
      <Card className="flex h-full flex-col gap-3 p-4">
        <div className="flex flex-col gap-1">
          <Badge tone="info" className="self-start">
            <Bot className="size-3" aria-hidden /> {t('useItUp.aiIdea')}
          </Badge>
          <h3 className="font-semibold text-ink">{localized(idea.name, lang)}</h3>
          <p className="text-sm text-muted">{localized(idea.description, lang)}</p>
        </div>
        <ul className="flex flex-col gap-1 text-sm">
          {idea.recipe.map((l) => (
            <li key={l.ingredient.id} className={cn('flex justify-between gap-2', l.at_risk ? 'font-medium text-danger' : 'text-ink')}>
              <span>{localized(l.ingredient.name, lang)}</span>
              <Qty value={l.qty} unit={l.ingredient.unit} />
            </li>
          ))}
        </ul>
        <dl className="mt-auto grid grid-cols-3 gap-2 border-t border-line pt-3 text-xs">
          <div>
            <dt className="text-muted">{t('useItUp.cost')}</dt>
            <dd>
              <Money value={idea.cost_per_plate} className="font-semibold text-ink" />
            </dd>
          </div>
          <div>
            <dt className="text-muted">{t('useItUp.price')}</dt>
            <dd>
              <Money value={idea.suggested_price} className="font-semibold text-ink" />
            </dd>
          </div>
          <div>
            <dt className="text-muted">{t('useItUp.foodCost')}</dt>
            <dd className="tabular font-semibold text-ink">{formatPct(idea.food_cost_pct, lang)}</dd>
          </div>
        </dl>
        <FormFeedback success={null} error={create.error ?? hide.error} />
        <Button size="sm" variant="secondary" disabled={added || create.isPending || hide.isPending} onClick={addDraft}>
          <Plus className="size-4" aria-hidden />
          {added ? t('useItUp.addedDraft') : t('useItUp.addDraft')}
        </Button>
      </Card>
    </li>
  )
}

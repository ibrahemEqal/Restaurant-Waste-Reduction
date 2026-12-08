/**
 * Mock for the experimental portion check (FE-7.3): `POST /portions/estimate`.
 * There is no vision model in mock mode: the estimate is derived from the photo's
 * byte size so the same photo always gives the same answer. The UI says so.
 */
import type { PortionEstimate } from '@/api/proposed'
import { validation } from './engine'
import { round2 } from './fixtures/history'
import { menuItems } from './fixtures/seed'
import { toKg } from './impact'

/** Plate weight in grams from the recipe (pieces converted where we know their weight). */
export function recipeGrams(menuItemId: number): number {
  const item = menuItems.find((m) => m.id === menuItemId)
  return item ? Math.round(item.recipe.reduce((g, line) => g + toKg(line.ingredient.id, line.qty) * 1000, 0)) : 0
}

export function estimatePortion(menuItemId: number, image: File | null): PortionEstimate {
  const item = menuItems.find((m) => m.id === menuItemId)
  if (!item) throw validation('menu_item_id is unknown', 'اختار الصنف', 'Choose a dish', { field: 'menu_item_id' })
  if (!image || !image.type.startsWith('image/')) throw validation('image is required', 'صوّر الصحن أو ارفع صورة', 'Take or upload a photo of the plate', { field: 'image' })
  const recipe = recipeGrams(item.id)
  if (recipe <= 0) throw validation('no recipe weight for this item', 'ما في وزن وصفة لهالصنف', 'This dish has no recipe weight to compare with', { field: 'menu_item_id' })

  const factor = 0.82 + ((image.size % 4300) / 10_000) // 0.82 – 1.25
  const estimated = Math.round(recipe * factor)
  const diff = (estimated - recipe) / recipe
  const status = Math.abs(diff) <= 0.1 ? 'ok' : diff > 0 ? 'over' : 'under'
  return {
    menu_item: { id: item.id, name: item.name },
    estimated_g: estimated,
    recipe_g: recipe,
    diff_pct: Math.round(diff * 1000) / 1000,
    status,
    confidence: Math.round((0.55 + (image.size % 25) / 100) * 100) / 100,
    extra_cost_per_plate: status === 'over' ? round2(item.food_cost * diff) : 0,
    model: 'mock-size-hash',
    experimental: true,
  }
}

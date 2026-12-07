import type { IngredientCategory, WasteReason, WasteStage } from '@/api/types'

export const WASTE_REASONS: WasteReason[] = ['overproduction', 'expiration', 'spoilage', 'prep_error', 'customer_return', 'portioning_error']
export const WASTE_STAGES: WasteStage[] = ['storage', 'prep', 'cooking', 'service']
export const CATEGORY_ORDER: IngredientCategory[] = ['dairy', 'prepared', 'produce', 'protein', 'sauce', 'dry', 'beverage', 'hookah']

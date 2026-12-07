/**
 * Builds contract-shaped fixtures from the shared seed files in data/seed/
 * (the same files the backend seeds from). Never hand-copy menu data.
 */
import ingredientsJson from '@seed/ingredients.json'
import menuJson from '@seed/menu.json'
import type { Ingredient, IngredientRef, MenuCategory, MenuCategoryInfo, MenuItem } from '@/api/types'

type SeedIngredient = Ingredient & { key: string }
type SeedMenuItem = {
  id: number
  name: { ar: string; en: string }
  category: MenuCategory
  price: number
  is_prepped: boolean
  popularity: number
  recipe: { ingredient_id: number; ingredient_key: string; qty: number }[]
}
type SeedCategory = { key: MenuCategory; name: { ar: string; en: string }; weekday_demand: number; daypart: string | null }

const seedIngredients = ingredientsJson as SeedIngredient[]
const seedMenu = menuJson as unknown as { categories: SeedCategory[]; items: SeedMenuItem[] }

export const restaurant = (menuJson as { restaurant: { name: { ar: string; en: string } } }).restaurant

export const ingredients: Ingredient[] = seedIngredients.map(({ key: _key, ...rest }) => rest)

const ingredientById = new Map(ingredients.map((i) => [i.id, i]))

export function ingredientRef(id: number): IngredientRef {
  const ing = ingredientById.get(id)
  if (!ing) throw new Error(`Unknown ingredient ${id}`)
  return { id: ing.id, name: ing.name, unit: ing.unit }
}

const round2 = (n: number) => Math.round(n * 100) / 100

/** Average weekday demand for an item = category demand × its popularity share (DATA_MODEL §9). */
function weekdayDemand(item: SeedMenuItem): number {
  const category = seedMenu.categories.find((c) => c.key === item.category)
  const siblings = seedMenu.items.filter((i) => i.category === item.category)
  const totalPopularity = siblings.reduce((sum, i) => sum + i.popularity, 0)
  return category ? (category.weekday_demand * item.popularity) / totalPopularity : 0
}

export const menuItems: MenuItem[] = seedMenu.items.map((item) => {
  const recipe = item.recipe.map((line) => {
    const ing = ingredientById.get(line.ingredient_id)!
    return { ingredient: ingredientRef(line.ingredient_id), qty: line.qty, cost: round2(line.qty * ing.unit_cost) }
  })
  const food_cost = round2(recipe.reduce((sum, l) => sum + l.cost, 0))
  return {
    id: item.id,
    name: item.name,
    category: item.category,
    price: item.price,
    is_active: true,
    is_prepped: item.is_prepped,
    usual_prep_qty: item.is_prepped ? Math.round(1.25 * weekdayDemand(item)) : null,
    recipe,
    food_cost,
    food_cost_pct: Math.round((food_cost / item.price) * 1000) / 1000,
  }
})

export const menuCategories: MenuCategoryInfo[] = seedMenu.categories.map((c) => ({
  key: c.key,
  name: c.name,
  item_count: menuItems.filter((m) => m.category === c.key).length,
}))

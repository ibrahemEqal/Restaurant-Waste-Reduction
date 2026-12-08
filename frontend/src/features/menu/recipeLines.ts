export type DraftLine = { key: number; ingredient_id: number | null; qty: string }

let nextKey = 1
export const newLine = (ingredient_id: number | null = null, qty = ''): DraftLine => ({ key: nextKey++, ingredient_id, qty })

/** Valid lines for the API, or null when a line is incomplete or repeated. */
export function toRecipe(lines: DraftLine[]): { ingredient_id: number; qty: number }[] | null {
  const out = lines.map((l) => ({ ingredient_id: l.ingredient_id ?? 0, qty: Number(l.qty) }))
  const ids = new Set(out.map((l) => l.ingredient_id))
  const ok = out.length > 0 && ids.size === out.length && out.every((l) => l.ingredient_id > 0 && Number.isFinite(l.qty) && l.qty > 0)
  return ok ? out : null
}

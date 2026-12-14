/**
 * Mocks for the Phase 8 "use it up" endpoints FE proposed to BE (src/api/proposed.ts):
 * dishes that use stock the forecast will not use before it expires, daily specials,
 * and dish ideas. In mock mode the ideas come from templates, not an LLM.
 */
import type { DishIdea, DishIdeaLine, DishIdeas, Special, SpecialCreate, UseItUp, UseItUpDish } from '@/api/proposed'
import type { LocalizedText, MenuCategory } from '@/api/types'
import { expiring, MockError, validation } from './engine'
import { addDays, db, FOOD_CATEGORIES, nowStamp, round2, stamp, usersOf, type MockState } from './fixtures/history'
import { ingredientById, ingredientId, ingredientKeyById, ingredientRef, menuItems, weekdayDemand } from './fixtures/seed'
import { usableOnHand } from './intelligence'

const fixQty = (ingId: number, q: number) => (ingredientById.get(ingId)?.unit === 'pcs' ? Math.round(q) : Math.round(q * 1000) / 1000)

// ---------------------------------------------------------------- specials store

/** atRisk: the qty at risk when the special started; only that much counts as saved. */
type Store = { specials: Special[]; nextId: number; atRisk: Map<number, number> }
const stores = new WeakMap<MockState, Store>()

function makeSpecial(id: number, date: string, itemId: number, ingKey: string | null, discount: number, target: number): Special {
  const item = menuItems.find((m) => m.id === itemId)
  if (!item) throw new Error(`mock: menu item ${itemId} missing`)
  return {
    id,
    date,
    menu_item: { id: item.id, name: item.name },
    ingredient: ingKey ? ingredientRef(ingredientId(ingKey)) : null,
    price: item.price,
    discount_pct: discount,
    special_price: round2(item.price * (1 - discount)),
    target_portions: target,
    status: 'active',
    created_at: stamp(date, 10),
    result: null,
  }
}

/** Mock measurement: a deterministic share of the target sold. Live: from the special's sales. */
function measure(s: Special, atRisk = Infinity): Special {
  const item = menuItems.find((m) => m.id === s.menu_item.id)
  const line = s.ingredient ? item?.recipe.find((r) => r.ingredient.id === s.ingredient?.id) : undefined
  const sold = Math.max(1, Math.round(s.target_portions * (0.7 + (s.id % 4) * 0.1)))
  const used = line ? fixQty(line.ingredient.id, sold * line.qty) : 0
  const unitCost = s.ingredient ? (ingredientById.get(s.ingredient.id)?.unit_cost ?? 0) : 0
  return { ...s, status: 'ended', result: { portions_sold: sold, qty_used: used, value_saved: round2(Math.min(used, atRisk) * unitCost) } }
}

function seedSpecials(today: string): Special[] {
  const salad = menuItems.find((m) => m.category === 'salad' && m.recipe.some((r) => ingredientKeyById.get(r.ingredient.id) === 'arugula'))
  const pasta = menuItems.find((m) => m.category === 'pasta' && m.recipe.some((r) => ingredientKeyById.get(r.ingredient.id) === 'mushrooms'))
  const past: Special[] = []
  if (salad) past.push(measure(makeSpecial(1, addDays(today, -9), salad.id, 'arugula', 0.15, 12)))
  if (pasta) past.push(measure(makeSpecial(2, addDays(today, -4), pasta.id, 'mushrooms', 0.1, 10)))
  return past
}

function store(): Store {
  let s = stores.get(db.state)
  if (!s) {
    const specials = seedSpecials(db.state.today)
    s = { specials, nextId: specials.length + 1, atRisk: new Map() }
    stores.set(db.state, s)
  }
  return s
}

// ---------------------------------------------------------------- use it up

const DISHES_PER_ITEM = 4

export function atRiskStock(days: number): UseItUp {
  const today = db.state.today
  const active = new Map(store().specials.filter((s) => s.status === 'active' && s.date === today).map((s) => [s.menu_item.id, s.id]))
  const items = expiring(days)
    .filter((e) => e.at_risk_qty > 0)
    .map((e) => {
      const ing = ingredientById.get(e.ingredient.id)
      const unitCost = ing?.unit_cost ?? e.batch.unit_cost
      const dishes: UseItUpDish[] = (usersOf.get(e.ingredient.id) ?? [])
        .map((u) => ({ item: menuItems[u.index], qty: u.qty }))
        .filter((u): u is { item: (typeof menuItems)[number]; qty: number } => Boolean(u.item?.is_active && FOOD_CATEGORIES.has(u.item.category)) && u.qty > 0)
        .map(({ item, qty }) => ({
          menu_item: { id: item.id, name: item.name },
          category: item.category,
          price: item.price,
          qty_per_portion: qty,
          extra_portions: Math.max(1, Math.ceil(e.at_risk_qty / qty)),
          usual_per_day: Math.round(weekdayDemand(item) * 10) / 10,
          at_risk_value_per_plate: round2(qty * unitCost),
          margin_per_plate: round2(item.price - item.food_cost),
          food_cost_pct: item.food_cost_pct,
          special_id: active.get(item.id) ?? null,
        }))
        .sort((a, b) => b.at_risk_value_per_plate - a.at_risk_value_per_plate || b.usual_per_day - a.usual_per_day)
        .slice(0, DISHES_PER_ITEM)
      return {
        ingredient: e.ingredient,
        batch_id: e.batch.id,
        expires_at: e.batch.expires_at,
        days_to_expiry: e.batch.days_to_expiry,
        batch_qty: e.batch.qty_remaining,
        at_risk_qty: e.at_risk_qty,
        at_risk_value: round2(e.at_risk_qty * unitCost),
        dishes,
      }
    })
    .sort((a, b) => b.at_risk_value - a.at_risk_value)
  return {
    days,
    generated_at: nowStamp(),
    at_risk_value: round2(items.reduce((s, i) => s + i.at_risk_value, 0)),
    items,
  }
}

// ---------------------------------------------------------------- specials

export function listSpecials(status: string | null): Special[] {
  const all = [...store().specials].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
  if (status === 'active') return all.filter((s) => s.status === 'active')
  if (status === 'ended') return all.filter((s) => s.status === 'ended')
  return all
}

export function createSpecial(body: Partial<SpecialCreate>): Special {
  const s = store()
  const item = menuItems.find((m) => m.id === Number(body.menu_item_id))
  if (!item) throw validation('menu_item_id not found', 'الصنف مش موجود.', 'Dish not found.', { field: 'menu_item_id' })
  const discount = Number(body.discount_pct ?? 0)
  if (!Number.isFinite(discount) || discount < 0 || discount > 0.5) {
    throw validation('discount_pct must be 0–0.5', 'الخصم لازم يكون بين 0 و50%.', 'Discount must be between 0 and 50%.', { field: 'discount_pct' })
  }
  const target = Math.round(Number(body.target_portions))
  if (!Number.isFinite(target) || target < 1 || target > 500) {
    throw validation('target_portions must be 1–500', 'عدد الصحون لازم يكون بين 1 و500.', 'Plates must be between 1 and 500.', { field: 'target_portions' })
  }
  const today = db.state.today
  if (s.specials.some((x) => x.status === 'active' && x.date === today && x.menu_item.id === item.id)) {
    throw new MockError(409, { error: { code: 'conflict', message: 'special already active', message_localized: { ar: 'هالصنف عرض اليوم من قبل.', en: 'This dish is already today’s special.' } } })
  }
  const ingId = body.ingredient_id == null ? null : Number(body.ingredient_id)
  const ingKey = ingId != null && ingredientById.has(ingId) ? (ingredientKeyById.get(ingId) ?? null) : null
  const special = { ...makeSpecial(s.nextId++, today, item.id, ingKey, discount, target), created_at: nowStamp() }
  if (ingId != null) s.atRisk.set(special.id, atRiskStock(7).items.filter((i) => i.ingredient.id === ingId).reduce((sum, i) => sum + i.at_risk_qty, 0))
  s.specials.push(special)
  return special
}

export function patchSpecial(id: number, body: { status?: unknown }): Special {
  const s = store()
  const i = s.specials.findIndex((x) => x.id === id)
  const current = s.specials[i]
  if (!current) throw new MockError(404, { error: { code: 'not_found', message: 'special not found', message_localized: { ar: 'العرض مش موجود.', en: 'Special not found.' } } })
  if (body.status !== 'ended') throw validation('status must be ended', 'الحالة لازم تكون منتهي.', 'Status must be ended.', { field: 'status' })
  if (current.status === 'ended') throw new MockError(409, { error: { code: 'conflict', message: 'special already ended', message_localized: { ar: 'العرض منتهي من قبل.', en: 'This special already ended.' } } })
  const ended = measure(current, s.atRisk.get(id) ?? Infinity)
  s.specials[i] = ended
  return ended
}

// ---------------------------------------------------------------- dish ideas (mock: templates)

type Template = { category: MenuCategory; name: (n: LocalizedText) => LocalizedText; description: LocalizedText; lead: number; base: [string, number][] }

const CHEESES = new Set(['mozzarella', 'arabic_cheese', 'feta', 'parmesan', 'labneh'])
const GREENS = new Set(['vegetables', 'mushrooms', 'tomatoes', 'arugula', 'lettuce', 'cucumbers', 'green_zaatar', 'mint', 'olives'])
const NOODLES = new Set(['ravioli', 'linguine', 'penne'])
const PASTA = new Set([...NOODLES, 'cooking_cream', 'pesto', 'salami'])
const SWEET = new Set(['fresh_fruit', 'milk', 'ice_cream', 'chocolate', 'nuts_dried', 'pistachio_cream'])

function templateFor(key: string): Template {
  if (CHEESES.has(key)) {
    return {
      category: 'pizza',
      name: (n) => ({ ar: `بيتزا اليوم بـ${n.ar}`, en: `Pizza of the day with ${n.en}` }),
      description: { ar: 'عجينة بيتزا مع صلصة بندورة وخضار، والمادة اللي لازم تخلص هي النجمة.', en: 'Pizza dough with tomato sauce and vegetables, starring the stock to use up.' },
      lead: 0.12,
      base: [['pizza_dough', 1], ['tomato_sauce', 0.08], ['vegetables', 0.05]],
    }
  }
  if (PASTA.has(key)) {
    return {
      category: 'pasta',
      name: (n) => ({ ar: `باستا الشيف بـ${n.ar}`, en: `Chef’s pasta with ${n.en}` }),
      description: { ar: 'صحن باستا بصوص كريمي خفيف وفطر وبارميزان.', en: 'A pasta plate with a light cream sauce, mushrooms and parmesan.' },
      lead: 0.15,
      base: [['penne', 0.12], ['cooking_cream', 0.06], ['mushrooms', 0.04], ['parmesan', 0.01]],
    }
  }
  if (SWEET.has(key)) {
    return {
      category: 'dessert',
      name: (n) => ({ ar: `كاسة ${n.ar} الحلوة`, en: `${n.en} dessert cup` }),
      description: { ar: 'كاسة حلو باردة مع آيس كريم ومكسرات.', en: 'A cold dessert cup with ice cream and nuts.' },
      lead: 0.15,
      base: [['ice_cream', 0.08], ['nuts_dried', 0.015]],
    }
  }
  if (GREENS.has(key)) {
    return {
      category: 'salad',
      name: (n) => ({ ar: `سلطة اليوم بـ${n.ar}`, en: `Salad of the day with ${n.en}` }),
      description: { ar: 'سلطة طازجة مع بندورة وجبنة فيتا وزيت زيتون وليمون.', en: 'A fresh salad with tomatoes, feta, olive oil and lemon.' },
      lead: 0.15,
      base: [['tomatoes', 0.08], ['feta', 0.04], ['olive_oil', 0.02], ['lemons', 0.02]],
    }
  }
  return {
    category: 'focaccia',
    name: (n) => ({ ar: `فوكاتشيا بـ${n.ar}`, en: `Focaccia with ${n.en}` }),
    description: { ar: 'فوكاتشيا من عجينة الخبز مع زيت زيتون وزعتر.', en: 'Focaccia from bread dough with olive oil and za’atar.' },
    lead: 0.08,
    base: [['bread_dough', 0.2], ['olive_oil', 0.02], ['zaatar_mix', 0.005]],
  }
}

function line(ingId: number, qty: number, atRisk: boolean): DishIdeaLine {
  const q = fixQty(ingId, qty) || 1
  return { ingredient: ingredientRef(ingId), qty: q, cost: round2(q * (ingredientById.get(ingId)?.unit_cost ?? 0)), at_risk: atRisk }
}

function idea(ingId: number): DishIdea | null {
  const key = ingredientKeyById.get(ingId) ?? ''
  const t = templateFor(key)
  const today = db.state.today
  const lead = ingredientById.get(ingId)?.unit === 'pcs' ? 2 : t.lead
  const recipe = [line(ingId, lead, true)]
  for (const [k, qty] of t.base) {
    const id = ingredientId(k)
    if (id === ingId) continue
    // The lead already is the pasta: no second kind of pasta in the same plate.
    if (NOODLES.has(key) && NOODLES.has(k)) continue
    // Only stock the restaurant has now.
    if (usableOnHand(id, today) < qty) continue
    recipe.push(line(id, qty, false))
  }
  if (recipe.length < 2) return null
  const cost = round2(recipe.reduce((s, l) => s + l.cost, 0))
  // Price for a ~30% food cost, rounded up to a whole shekel.
  const price = Math.max(10, Math.ceil(cost / 0.3))
  return {
    name: t.name(ingredientRef(ingId).name),
    description: t.description,
    category: t.category,
    recipe,
    cost_per_plate: cost,
    suggested_price: price,
    food_cost_pct: round2(cost / price),
    ai_generated: true,
  }
}

export function dishIdeas(body: { ingredient_ids?: unknown }): DishIdeas {
  const asked = Array.isArray(body.ingredient_ids) ? body.ingredient_ids.map(Number).filter((id) => ingredientById.has(id)) : []
  const ids = asked.length ? asked : atRiskStock(3).items.slice(0, 3).map((i) => i.ingredient.id)
  if (!ids.length) {
    throw validation('nothing at risk', 'ما في مخزون معرّض للتلف حالياً لنقترح عليه.', 'No stock is at risk right now to suggest dishes for.')
  }
  const ideas = ids.map(idea).filter((d): d is DishIdea => d !== null)
  return { generated_at: nowStamp(), model: 'mock-templates', based_on: ids.map(ingredientRef), ideas }
}

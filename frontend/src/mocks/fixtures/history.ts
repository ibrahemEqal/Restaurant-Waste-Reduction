/**
 * Mock history for the demo: 90 days of sales, waste and current stock built from the
 * real menu in data/seed, following DATA_MODEL.md §9 (demand model + planted stories).
 * Deterministic (fixed random seed) so rehearsals show the same numbers.
 * BE builds the real dataset; this only has to tell the same story in mock mode.
 */
import type { MenuCategory, Recommendation, WasteEntry, WasteReason, WasteSource, WasteStage } from '@/api/types'
import { ingredientById, ingredientId, ingredientRef, ingredients, menuItems, resetCatalog, weekdayDemand } from './seed'

export const HISTORY_DAYS = 90

// ---------- dates (restaurant local dates as YYYY-MM-DD) ----------
const pad = (n: number) => String(n).padStart(2, '0')

export function todayIso(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function toUtc(iso: string): Date {
  const [y = 1970, m = 1, d = 1] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

export function addDays(iso: string, n: number): string {
  const d = toUtc(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** 0 = Sunday … 6 = Saturday */
export function weekdayOf(iso: string): number {
  return toUtc(iso).getUTCDay()
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / 86_400_000)
}

/** Asia/Hebron is UTC+2 in winter, matching the contract examples. */
const TZ = '+02:00'
export const stamp = (date: string, hour: number, minute = 0) => `${date}T${pad(hour)}:${pad(minute)}:00${TZ}`

export function nowStamp(): string {
  const d = new Date()
  return stamp(todayIso(), d.getHours(), d.getMinutes())
}

export const round2 = (n: number) => Math.round(n * 100) / 100
const round3 = (n: number) => Math.round(n * 1000) / 1000

// ---------- deterministic randomness ----------
export function mulberry32(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
  }
}

type Rng = () => number
const uniform = (rng: Rng, a: number, b: number) => a + (b - a) * rng()
const chance = (rng: Rng, p: number) => rng() < p
const intBetween = (rng: Rng, a: number, b: number) => Math.floor(uniform(rng, a, b + 1))
function gauss(rng: Rng): number {
  const u = Math.max(rng(), 1e-9)
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng())
}

// ---------- state ----------
export const FOOD_CATEGORIES: ReadonlySet<MenuCategory> = new Set([
  'pizza', 'pasta', 'manakish', 'focaccia', 'salad', 'calzone', 'appetizer', 'dessert', 'main', 'breakfast', 'sandwich',
])

export type DaySales = {
  date: string
  dow: number
  /** Units sold per menu item, same order as `menuItems`. */
  units: number[]
  revenue: number
  meals: number
  /** Σ units × recipe cost: what the food should have cost. */
  theoretical_cost: number
  /** Stock that left without a sale or a waste entry (S1 + counting noise), in ₪. */
  unexplained_cost: number
  /** The same per ingredient, in its base unit (what daily counts show beyond recipes and waste). */
  unexplained: Map<number, number>
}

export type MockBatch = {
  id: number
  ingredient_id: number
  qty_received: number
  qty_remaining: number
  unit_cost: number
  received_at: string
  expires_at: string
}

export type MockState = {
  today: string
  days: DaySales[]
  waste: WasteEntry[]
  batches: MockBatch[]
  recommendations: Recommendation[]
  nextWasteId: number
  nextBatchId: number
}

/** Which menu items use an ingredient, and how much per unit sold. */
export const usersOf = new Map<number, { index: number; qty: number }[]>()
menuItems.forEach((item, index) => {
  for (const line of item.recipe) {
    const list = usersOf.get(line.ingredient.id) ?? []
    list.push({ index, qty: line.qty })
    usersOf.set(line.ingredient.id, list)
  }
})

/** Expected (recipe) usage of an ingredient on a day. */
export function usageOn(day: DaySales, ingId: number): number {
  return (usersOf.get(ingId) ?? []).reduce((sum, u) => sum + (day.units[u.index] ?? 0) * u.qty, 0)
}

export function averageUsage(days: DaySales[], ingId: number): number {
  return days.length ? days.reduce((sum, d) => sum + usageOn(d, ingId), 0) / days.length : 0
}

// Sun … Sat. Thursday includes its busier evening (§9: Thu 1.10, evening 1.20).
export const DOW_FACTOR = [1, 1, 1, 1, 1.15, 1.35, 1.3]
const isWeekday = (dow: number) => dow <= 4

function buildSales(rng: Rng, today: string): DaySales[] {
  const start = addDays(today, -HISTORY_DAYS)
  const demand = menuItems.map((m) => weekdayDemand(m))
  return Array.from({ length: HISTORY_DAYS }, (_, n) => {
    const date = addDays(start, n)
    const dow = weekdayOf(date)
    const trend = 0.97 + (0.03 * n) / (HISTORY_DAYS - 1)
    const units = demand.map((d) => Math.max(0, Math.round(d * (DOW_FACTOR[dow] ?? 1) * trend * (1 + 0.1 * gauss(rng)))))
    let revenue = 0
    let meals = 0
    let theoretical = 0
    menuItems.forEach((m, i) => {
      const u = units[i] ?? 0
      revenue += u * m.price
      theoretical += u * m.food_cost
      if (FOOD_CATEGORIES.has(m.category)) meals += u
    })
    return { date, dow, units, revenue: round2(revenue), meals, theoretical_cost: round2(theoretical), unexplained_cost: 0, unexplained: new Map<number, number>() }
  })
}

function buildWaste(rng: Rng, days: DaySales[], today: string) {
  const waste: WasteEntry[] = []
  let nextId = 1
  const log = (date: string, hour: number, ingId: number, qty: number, reason: WasteReason, stage: WasteStage, source: WasteSource = 'seed') => {
    const ing = ingredientById.get(ingId)
    const q = ing?.unit === 'pcs' ? Math.round(qty) : round3(qty)
    if (!ing || q <= 0) return
    waste.push({
      id: nextId++,
      ingredient: ingredientRef(ingId),
      qty: q,
      unit_cost: ing.unit_cost,
      cost: round2(q * ing.unit_cost),
      reason,
      stage,
      source,
      note: null,
      logged_at: stamp(date, hour, intBetween(rng, 0, 59)),
    })
  }

  const id = {
    mozzarella: ingredientId('mozzarella'),
    pizzaDough: ingredientId('pizza_dough'),
    breadDough: ingredientId('bread_dough'),
    arugula: ingredientId('arugula'),
    milk: ingredientId('milk'),
    ravioli: ingredientId('ravioli'),
  }
  const produce = ['tomatoes', 'lettuce', 'vegetables', 'mushrooms', 'mint', 'fresh_fruit', 'cucumbers', 'green_zaatar', 'lemons'].map(ingredientId)
  const shortLife = ['cooking_cream', 'labneh', 'arabic_cheese', 'feta', 'pesto', 'salami'].map(ingredientId)
  const prepErrors = ['tomato_sauce', 'vegetables', 'pesto', 'cooking_cream', 'caesar_dressing', 'mushrooms'].map(ingredientId)
  const foodItems = menuItems.map((m, i) => ({ m, i })).filter(({ m }) => FOOD_CATEGORIES.has(m.category) && m.recipe.length)

  const weekdays = days.filter((d) => isWeekday(d.dow))
  // S2: dough is prepped at 1.25 × average weekday demand (≈ 75 balls vs ≈ 60 sold).
  const doughPrep = Math.round(1.25 * averageUsage(weekdays, id.pizzaDough))
  // S6: manakish/bread dough prep cut by 15% on weekdays from 21 days ago.
  const breadPrep = 1.25 * averageUsage(weekdays, id.breadDough)
  const s6Start = addDays(today, -21)
  const s4Start = addDays(today, -14)
  let s1MonthlyExtra = 0
  let doughLeftoverCost = 0

  for (const day of days) {
    const used = (ingId: number) => usageOn(day, ingId)

    // S2 — leftover pizza dough at close, most evenings.
    const doughLeft = doughPrep - used(id.pizzaDough)
    if (doughLeft > 0) {
      log(day.date, 23, id.pizzaDough, doughLeft, 'overproduction', 'prep')
      if (isWeekday(day.dow)) doughLeftoverCost += doughLeft * (ingredientById.get(id.pizzaDough)?.unit_cost ?? 0)
    }

    // S6 — bread dough leftover after the morning, smaller once the recommendation was applied.
    const prep = isWeekday(day.dow) && day.date >= s6Start ? breadPrep * 0.85 : breadPrep
    log(day.date, 13, id.breadDough, prep - used(id.breadDough), 'overproduction', 'prep')

    // S1 — Thursday evenings use 25% more mozzarella than the recipes explain; ~35% of it gets logged.
    if (day.dow === 4) {
      const extra = used(id.mozzarella) * 0.55 * 0.25
      const logged = extra * 0.35
      const parts = intBetween(rng, 2, 3)
      for (let p = 0; p < parts; p++) log(day.date, intBetween(rng, 19, 22), id.mozzarella, logged / parts, 'portioning_error', 'service')
      const mozzCost = ingredientById.get(id.mozzarella)?.unit_cost ?? 0
      day.unexplained.set(id.mozzarella, extra - logged)
      s1MonthlyExtra += extra * mozzCost
    }

    // Everyday mozzarella losses (spills, burnt pies, shredded too much).
    if (chance(rng, 0.75)) log(day.date, intBetween(rng, 12, 22), id.mozzarella, uniform(rng, 0.4, 1.0), 'prep_error', 'prep')

    // S4 — arugula spoils ~3× more often in the last 14 days.
    const s4 = day.date >= s4Start
    if (chance(rng, s4 ? 0.75 : 0.3)) log(day.date, intBetween(rng, 9, 11), id.arugula, uniform(rng, s4 ? 0.35 : 0.25, s4 ? 0.55 : 0.4), 'spoilage', 'storage')

    // Background: produce spoilage, dairy and fresh-pasta expiry, prep errors, returns.
    for (const ingId of produce) {
      if (chance(rng, 0.45)) log(day.date, intBetween(rng, 8, 11), ingId, Math.max(used(ingId) * uniform(rng, 0.08, 0.16), uniform(rng, 0.4, 1.2)), 'spoilage', 'storage')
    }
    if (chance(rng, 0.35)) log(day.date, 8, id.milk, uniform(rng, 1.5, 4), 'expiration', 'storage')
    if (chance(rng, 0.12)) log(day.date, 9, id.ravioli, uniform(rng, 0.6, 1.4), 'expiration', 'storage')
    for (const ingId of shortLife) {
      if (chance(rng, 0.12)) log(day.date, intBetween(rng, 8, 10), ingId, uniform(rng, 0.3, 1.0), 'expiration', 'storage')
    }
    if (chance(rng, 0.8)) {
      const ingId = prepErrors[intBetween(rng, 0, prepErrors.length - 1)] ?? id.mozzarella
      log(day.date, intBetween(rng, 11, 21), ingId, uniform(rng, 0.3, 0.9), 'prep_error', chance(rng, 0.5) ? 'prep' : 'cooking')
    }
    if (chance(rng, 0.7) && foodItems.length) {
      const pick = foodItems[intBetween(rng, 0, foodItems.length - 1)]
      const hour = intBetween(rng, 12, 23)
      for (const line of pick?.m.recipe.slice(0, 2) ?? []) log(day.date, hour, line.ingredient.id, line.qty, 'customer_return', 'service')
    }

    // Counting noise: daily counts drift a little from recipes (slightly more often short than over).
    for (const ing of ingredients) {
      const usage = used(ing.id)
      if (usage > 0) day.unexplained.set(ing.id, (day.unexplained.get(ing.id) ?? 0) + usage * uniform(rng, -0.015, 0.03))
    }
    day.unexplained_cost = round2(
      [...day.unexplained.entries()].reduce((sum, [ingId, qty]) => sum + qty * (ingredientById.get(ingId)?.unit_cost ?? 0), 0),
    )
  }

  // S5 — the last 7 days are ~18% worse than the 7 before; mozzarella (≈ ₪430) is the biggest contributor.
  const mozzCost = ingredientById.get(id.mozzarella)?.unit_cost ?? 1
  const lastWeek = { from: addDays(today, -7), to: addDays(today, -1) }
  const prevWeek = { from: addDays(today, -14), to: addDays(today, -8) }
  const costIn = (p: { from: string; to: string }, ingId?: number) =>
    waste
      .filter((w) => w.logged_at.slice(0, 10) >= p.from && w.logged_at.slice(0, 10) <= p.to && (!ingId || w.ingredient.id === ingId))
      .reduce((s, w) => s + w.cost, 0)
  const addMozzarellaLastWeek = (cost: number) => {
    const kg = cost / mozzCost / 7
    for (let n = 7; n >= 1; n--) {
      const date = addDays(today, -n)
      log(date, intBetween(rng, 17, 21), id.mozzarella, kg * 0.6, 'overproduction', 'prep')
      log(date, intBetween(rng, 19, 23), id.mozzarella, kg * 0.4, 'portioning_error', 'service')
    }
  }
  addMozzarellaLastWeek(Math.max(0, 430 - costIn(lastWeek, id.mozzarella)))
  const prevTarget = costIn(lastWeek) / 1.18
  const prevGap = prevTarget - costIn(prevWeek)
  if (prevGap > 0) {
    // The week before had its usual losses spread across produce and sauces.
    const spread = ['vegetables', 'lettuce', 'mushrooms', 'tomato_sauce', 'labneh'].map(ingredientId)
    for (let n = 14; n >= 8; n--) {
      const ingId = spread[n % spread.length] ?? id.milk
      const cost = ingredientById.get(ingId)?.unit_cost ?? 1
      log(addDays(today, -n), intBetween(rng, 8, 11), ingId, prevGap / 7 / cost, n % 2 ? 'spoilage' : 'expiration', 'storage')
    }
  } else {
    addMozzarellaLastWeek(costIn(prevWeek) * 1.18 - costIn(lastWeek))
  }

  const thursdays = days.filter((d) => d.dow === 4).length || 1
  const weekdayCount = weekdays.length || 1
  return {
    waste,
    nextId,
    s1MonthlySaving: round2((s1MonthlyExtra / thursdays) * 4.3 * 0.8),
    s2MonthlySaving: round2((doughLeftoverCost / weekdayCount) * 22 * 0.8),
  }
}

function buildBatches(rng: Rng, days: DaySales[], today: string): MockBatch[] {
  const recent = days.slice(-28)
  const batches: MockBatch[] = []
  let nextId = 1
  const add = (ingId: number, received: number, remaining: number, receivedDaysAgo: number, shelfLife: number) => {
    const ing = ingredientById.get(ingId)
    if (!ing || remaining <= 0) return
    const fix = (q: number) => (ing.unit === 'pcs' ? Math.round(q) : round2(q))
    const receivedOn = addDays(today, -receivedDaysAgo)
    batches.push({
      id: nextId++,
      ingredient_id: ingId,
      qty_received: fix(Math.max(received, remaining)),
      qty_remaining: fix(remaining),
      unit_cost: ing.unit_cost,
      received_at: stamp(receivedOn, 8),
      expires_at: addDays(receivedOn, shelfLife),
    })
  }

  const ravioli = ingredientId('ravioli')
  const milk = ingredientId('milk')
  const low = new Set(['lettuce', 'parmesan', 'charcoal'].map(ingredientId))
  const out = new Set([ingredientId('soda')])

  for (const ing of ingredients) {
    if (out.has(ing.id)) continue
    if (ing.id === ravioli) {
      // S3 — a 3 kg fresh-ravioli batch that expires in 2 days, more than the forecast will use.
      add(ing.id, 4, 3, 2, 4)
      continue
    }
    const perDay = averageUsage(recent, ing.id)
    const shelf = ing.shelf_life_days
    if (low.has(ing.id)) {
      add(ing.id, ing.min_stock * 2, ing.min_stock * 0.6, Math.max(1, Math.floor(shelf * 0.3)), shelf)
    } else if (perDay <= 0 || perDay * shelf * 0.6 < ing.min_stock * 1.1) {
      // Slow movers: one recent delivery, sized to the minimum stock, far from expiry.
      add(ing.id, ing.min_stock * 2, ing.min_stock * uniform(rng, 1.3, 2), 0, shelf)
    } else if (shelf <= 3) {
      // Made or delivered daily (dough, herbs): about a day and a half of stock.
      add(ing.id, perDay * 1.6, perDay * uniform(rng, 1.1, 1.5), 0, shelf)
    } else {
      // Enough cover for a few days, never more than the shelf life can use: older batch first (FEFO), then a recent one.
      const target = Math.max(perDay * Math.min(shelf <= 7 ? uniform(rng, 1.6, 3) : uniform(rng, 4, 9), shelf * 0.6), ing.min_stock * 1.3)
      add(ing.id, target * uniform(rng, 1.4, 2), target * 0.35, Math.max(1, Math.floor(shelf * 0.35)), shelf)
      add(ing.id, target * 0.7, target * 0.65, 1, shelf)
    }
    if (ing.id === milk) add(ing.id, 6, 1.5, ing.shelf_life_days + 1, ing.shelf_life_days)
  }
  return batches
}

function buildRecommendations(today: string, s1: number, s2: number): Recommendation[] {
  const mozzarella = ingredientRef(ingredientId('mozzarella'))
  const dough = ingredientRef(ingredientId('pizza_dough'))
  const bread = ingredientRef(ingredientId('bread_dough'))
  return [
    {
      id: 1,
      type: 'adjust_portion',
      title: { ar: 'ضبط كمية الموزاريلا مساء الخميس', en: 'Control mozzarella portions on Thursday evenings' },
      body: {
        ar: 'الاستهلاك الفعلي للموزاريلا مساء الخميس أعلى من الوصفات بحوالي 25%. استعمل كوب قياس للتوزيع وراجع الوزن على أول 10 بيتزا.',
        en: 'Actual mozzarella use on Thursday evenings is about 25% above the recipes. Use a portion cup and weigh the first 10 pizzas.',
      },
      expected_monthly_saving: s1,
      confidence: 0.78,
      ingredient: mozzarella,
      menu_item: null,
      anomaly_id: 1,
      status: 'pending',
      created_at: stamp(addDays(today, -2), 7),
      decided_at: null,
      applied_at: null,
      result: null,
    },
    {
      id: 2,
      type: 'reduce_prep',
      title: { ar: 'حضّر حوالي 60 عجينة بيتزا بأيام الأسبوع بدل 75', en: 'Prep about 60 pizza dough balls on weekdays instead of 75' },
      body: {
        ar: 'الطلب الفعلي على البيتزا والكلزوني بأيام الأسبوع حوالي 60 عجينة، والباقي بينرمى آخر الليل.',
        en: 'Weekday demand for pizza and calzone is about 60 dough balls; the rest is thrown away at closing.',
      },
      expected_monthly_saving: s2,
      confidence: 0.84,
      ingredient: dough,
      menu_item: null,
      anomaly_id: null,
      status: 'pending',
      created_at: stamp(addDays(today, -1), 7),
      decided_at: null,
      applied_at: null,
      result: null,
    },
    {
      id: 3,
      type: 'reduce_prep',
      title: { ar: 'خفّض تحضير عجينة المناقيش بأيام الأسبوع 15%', en: 'Reduce weekday manakish dough prep by 15%' },
      body: {
        ar: 'عجينة المناقيش كانت تزيد كل يوم بعد الظهر. التخفيض ما سبب نقص بالبيع.',
        en: 'Manakish dough was left over every afternoon. The cut caused no extra stock-outs.',
      },
      expected_monthly_saving: 350,
      confidence: 0.8,
      ingredient: bread,
      menu_item: null,
      anomaly_id: null,
      status: 'applied',
      created_at: stamp(addDays(today, -23), 7),
      decided_at: stamp(addDays(today, -22), 10),
      applied_at: stamp(addDays(today, -21), 7),
      result: {
        measured_at: stamp(addDays(today, -7), 7),
        actual_monthly_saving: 310,
        note: { ar: 'توفير فعلي 310 ₪ بالشهر مقابل 350 ₪ متوقع، وبدون نقص إضافي.', en: 'Actual saving ₪310/month vs ₪350 expected, with no extra stock-outs.' },
      },
    },
  ]
}

export function buildState(): MockState {
  const rng = mulberry32(20_261_207)
  const today = todayIso()
  const days = buildSales(rng, today)
  const { waste, nextId, s1MonthlySaving, s2MonthlySaving } = buildWaste(rng, days, today)
  const batches = buildBatches(rng, days, today)
  return {
    today,
    days,
    waste,
    batches,
    recommendations: buildRecommendations(today, s1MonthlySaving, s2MonthlySaving),
    nextWasteId: nextId,
    nextBatchId: batches.length + 1,
  }
}

/** In-memory database for mock mode. Mutations (log waste, delete) change it until reload or demo reset. */
export const db: { state: MockState } = { state: buildState() }

export function resetState() {
  resetCatalog()
  db.state = buildState()
}

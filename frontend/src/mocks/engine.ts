/**
 * Mock implementations of the contract's read/write logic over the in-memory history.
 * Formulas follow DATA_MODEL.md §2–§4; where the mock simplifies, the comment says how.
 */
import type {
  ApiError,
  Batch,
  BreakdownBy,
  BreakdownRow,
  ExpiringBatch,
  InventoryItem,
  Kpi,
  KpiKey,
  LocalizedText,
  Overview,
  Period,
  StockStatus,
  WasteBreakdown,
  WasteCreate,
  WasteEntry,
  WasteList,
  WasteReason,
  WasteSource,
  WasteStage,
  WasteTrend,
} from '@/api/types'
import type { ProposedBreakdownBy, Shift } from '@/api/proposed'
import {
  addDays,
  averageUsage,
  daysBetween,
  db,
  HISTORY_DAYS,
  nowStamp,
  round2,
  usersOf,
  weekdayOf,
  type MockBatch,
} from './fixtures/history'
import { ingredientById, ingredientRef, ingredients, menuItems, weekdayDemand } from './fixtures/seed'

export class MockError extends Error {
  readonly status: number
  readonly body: ApiError

  constructor(status: number, body: ApiError) {
    super(body.error.message)
    this.status = status
    this.body = body
  }
}

export function validation(message: string, ar: string, en: string, details?: Record<string, unknown>): MockError {
  return new MockError(422, { error: { code: 'validation_error', message, message_localized: { ar, en }, details } })
}

// ---------- labels BE sends with breakdown rows ----------
export const REASONS: Record<WasteReason, LocalizedText> = {
  overproduction: { ar: 'إنتاج زائد', en: 'Overproduction' },
  expiration: { ar: 'انتهاء صلاحية', en: 'Expiration' },
  spoilage: { ar: 'تلف', en: 'Spoilage' },
  prep_error: { ar: 'خطأ تحضير', en: 'Prep error' },
  customer_return: { ar: 'مرتجع زبون', en: 'Customer return' },
  portioning_error: { ar: 'خطأ بالكمية', en: 'Portioning error' },
}
export const STAGES: Record<WasteStage, LocalizedText> = {
  storage: { ar: 'التخزين', en: 'Storage' },
  prep: { ar: 'التحضير', en: 'Prep' },
  cooking: { ar: 'الطبخ', en: 'Cooking' },
  service: { ar: 'التقديم', en: 'Service' },
}
const SOURCES: ReadonlySet<WasteSource> = new Set(['manual', 'nlp', 'voice', 'iot', 'seed', 'import'])
export const WEEKDAYS: LocalizedText[] = [
  { ar: 'الأحد', en: 'Sunday' },
  { ar: 'الاثنين', en: 'Monday' },
  { ar: 'الثلاثاء', en: 'Tuesday' },
  { ar: 'الأربعاء', en: 'Wednesday' },
  { ar: 'الخميس', en: 'Thursday' },
  { ar: 'الجمعة', en: 'Friday' },
  { ar: 'السبت', en: 'Saturday' },
]

// ---------- periods ----------
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** `from`/`to` from the query; default = last 30 days ending yesterday (contract). */
export function periodFrom(params: URLSearchParams): Period {
  const today = db.state.today
  const from = params.get('from') ?? addDays(today, -30)
  const to = params.get('to') ?? addDays(today, -1)
  if (!DATE_RE.test(from) || !DATE_RE.test(to) || from > to) {
    throw validation('Invalid period', 'الفترة مش صحيحة', 'Invalid period', { from, to })
  }
  return { from, to }
}

function previousOf(p: Period): Period {
  const length = daysBetween(p.from, p.to) + 1
  return { from: addDays(p.from, -length), to: addDays(p.from, -1) }
}

export const inPeriod = (date: string, p: Period) => date >= p.from && date <= p.to
export const wasteIn = (p: Period) => db.state.waste.filter((w) => inPeriod(w.logged_at.slice(0, 10), p))
export const daysIn = (p: Period) => db.state.days.filter((d) => inPeriod(d.date, p))
const dataStart = () => addDays(db.state.today, -HISTORY_DAYS)

// ---------- overview ----------
function inventoryValue(): number {
  return inventory().reduce((sum, i) => sum + i.on_hand_value, 0)
}

type Totals = Record<KpiKey, number>

function totals(p: Period, invValue: number): Totals {
  const days = daysIn(p)
  const waste = wasteIn(p)
  const sales = days.reduce((s, d) => s + d.revenue, 0)
  const meals = days.reduce((s, d) => s + d.meals, 0)
  const wasteCost = waste.reduce((s, w) => s + w.cost, 0)
  // Mock simplification: actual = theoretical + recorded waste + unexplained (what counts would show).
  const actual = days.reduce((s, d) => s + d.theoretical_cost + d.unexplained_cost, 0) + wasteCost
  const recs = db.state.recommendations
  return {
    sales_total: round2(sales),
    meals_sold: meals,
    actual_food_cost: round2(actual),
    food_cost_pct: sales ? actual / sales : 0,
    waste_cost: round2(wasteCost),
    waste_pct: actual ? wasteCost / actual : 0,
    waste_per_meal: meals ? round2(wasteCost / meals) : 0,
    // Mock simplification: value of stock that expired = expiration waste in the period.
    expired_stock_value: round2(waste.filter((w) => w.reason === 'expiration').reduce((s, w) => s + w.cost, 0)),
    // Mock simplification: average inventory value ≈ today's value.
    inventory_turnover: invValue ? round2(actual / invValue) : 0,
    forecast_accuracy: 0.86,
    // Expected savings of every live recommendation that has no measured result yet.
    estimated_savings: round2(recs.filter((r) => r.status !== 'rejected' && !r.result).reduce((s, r) => s + r.expected_monthly_saving, 0)),
    // A period ending yesterday still counts results measured today, so a new measurement shows at once.
    realized_savings: round2(
      recs
        .filter((r) => r.result && inPeriod(r.result.measured_at.slice(0, 10), { from: p.from, to: p.to >= addDays(db.state.today, -1) ? db.state.today : p.to }))
        .reduce((s, r) => s + (r.result?.actual_monthly_saving ?? 0), 0),
    ),
  }
}

const KPI_KEYS: KpiKey[] = [
  'sales_total', 'meals_sold', 'actual_food_cost', 'food_cost_pct', 'waste_cost', 'waste_pct',
  'waste_per_meal', 'expired_stock_value', 'inventory_turnover', 'forecast_accuracy', 'estimated_savings', 'realized_savings',
]

export function overview(p: Period): Overview {
  const prevPeriod = previousOf(p)
  const invValue = inventoryValue()
  const now = totals(p, invValue)
  const hasPrevious = prevPeriod.from >= dataStart()
  const before = hasPrevious ? totals(prevPeriod, invValue) : null
  if (before) before.forecast_accuracy = 0.84

  const kpis = Object.fromEntries(
    KPI_KEYS.map((key): [KpiKey, Kpi] => {
      const value = now[key]
      // Savings are running totals, not per-period flows, so the estimate has no previous value.
      const previous = before && key !== 'estimated_savings' ? before[key] : null
      const delta_pct = previous ? Math.round(((value - previous) / previous) * 1000) / 1000 : null
      return [key, { value, previous, delta_pct }]
    }),
  ) as Record<KpiKey, Kpi>

  const byIngredient = breakdown(p, 'ingredient')
  return {
    period: p,
    previous_period: prevPeriod,
    kpis,
    top_waste_ingredients: byIngredient.rows.slice(0, 5).map((r) => ({
      ingredient: ingredientRef(Number(r.key)),
      cost: r.cost,
      qty: r.qty ?? 0,
      share: r.share,
    })),
    // Filled in by the handler from the anomaly list (S1, S3, S4).
    open_anomalies: 0,
    pending_recommendations: db.state.recommendations.filter((r) => r.status === 'pending').length,
  }
}

// ---------- breakdown & trend ----------
const BREAKDOWNS: ReadonlySet<ProposedBreakdownBy> = new Set(['ingredient', 'reason', 'stage', 'weekday', 'hour', 'menu_item', 'shift'])

// Proposed `by=shift` (STATUS → Requests for BE): morning before 12:00, lunch 12–16, evening after.
export const SHIFTS: Record<Shift, LocalizedText> = {
  morning: { ar: 'الصبح', en: 'Morning' },
  lunch: { ar: 'الغدا', en: 'Lunch' },
  evening: { ar: 'المسا', en: 'Evening' },
}
export const shiftOf = (hour: number): Shift => (hour < 12 ? 'morning' : hour < 16 ? 'lunch' : 'evening')

export function parseBreakdownBy(value: string | null): ProposedBreakdownBy {
  const by = (value ?? 'ingredient') as ProposedBreakdownBy
  if (!BREAKDOWNS.has(by)) throw validation(`Unknown breakdown ${value}`, 'نوع التقسيم مش معروف', 'Unknown breakdown', { by: value })
  return by
}

type Group = { key: string; label: LocalizedText; qty: number; cost: number; count: number; order: number }

export function breakdown(p: Period, by: ProposedBreakdownBy): WasteBreakdown {
  const waste = wasteIn(p)
  const total = waste.reduce((s, w) => s + w.cost, 0)
  const groups = new Map<string, Group>()
  const add = (key: string, label: LocalizedText, qty: number, cost: number, order: number, count = 1) => {
    const g = groups.get(key) ?? { key, label, qty: 0, cost: 0, count: 0, order }
    g.qty += qty
    g.cost += cost
    g.count += count
    groups.set(key, g)
  }

  if (by === 'menu_item') {
    // Attribute each ingredient's waste to the dishes that use it, by sold quantity × recipe share (approximation).
    const units = menuItems.map((_, i) => daysIn(p).reduce((s, d) => s + (d.units[i] ?? 0), 0))
    for (const w of waste) {
      const users = (usersOf.get(w.ingredient.id) ?? []).map((u) => ({ ...u, weight: (units[u.index] ?? 0) * u.qty }))
      const sum = users.reduce((s, u) => s + u.weight, 0)
      if (!sum) continue
      for (const u of users) {
        const item = menuItems[u.index]
        if (item && u.weight) add(String(item.id), item.name, 0, (w.cost * u.weight) / sum, item.id, u.weight / sum)
      }
    }
  } else {
    for (const w of waste) {
      if (by === 'ingredient') add(String(w.ingredient.id), w.ingredient.name, w.qty, w.cost, w.ingredient.id)
      else if (by === 'reason') add(w.reason, REASONS[w.reason], 0, w.cost, 0)
      else if (by === 'stage') add(w.stage, STAGES[w.stage], 0, w.cost, 0)
      else if (by === 'shift') {
        const shift = shiftOf(Number(w.logged_at.slice(11, 13)))
        add(shift, SHIFTS[shift], 0, w.cost, ['morning', 'lunch', 'evening'].indexOf(shift))
      }
      else if (by === 'weekday') {
        const dow = weekdayOf(w.logged_at.slice(0, 10))
        add(String(dow), WEEKDAYS[dow] ?? WEEKDAYS[0]!, 0, w.cost, dow)
      } else {
        const hour = Number(w.logged_at.slice(11, 13))
        const label = `${String(hour).padStart(2, '0')}:00`
        add(String(hour), { ar: label, en: label }, 0, w.cost, hour)
      }
    }
  }

  const natural = by === 'weekday' || by === 'hour' || by === 'shift'
  const rows: BreakdownRow[] = [...groups.values()]
    .sort((a, b) => (natural ? a.order - b.order : b.cost - a.cost))
    .map((g) => ({
      key: g.key,
      label: g.label,
      qty: by === 'ingredient' ? Math.round(g.qty * 1000) / 1000 : null,
      cost: round2(g.cost),
      share: total ? Math.round((g.cost / total) * 1000) / 1000 : 0,
      count: Math.round(g.count),
    }))
  return { period: p, by: by as BreakdownBy, rows, total_cost: round2(total) }
}

export function trend(p: Period, interval: 'day' | 'week'): WasteTrend {
  const wasteByDate = new Map<string, number>()
  for (const w of wasteIn(p)) {
    const d = w.logged_at.slice(0, 10)
    wasteByDate.set(d, (wasteByDate.get(d) ?? 0) + w.cost)
  }
  const salesByDate = new Map(daysIn(p).map((d) => [d.date, d.revenue]))
  const buckets = new Map<string, { waste: number; sales: number }>()
  for (let date = p.from; date <= p.to; date = addDays(date, 1)) {
    const weekStart = addDays(date, -weekdayOf(date))
    const key = interval === 'day' ? date : weekStart < p.from ? p.from : weekStart
    const b = buckets.get(key) ?? { waste: 0, sales: 0 }
    b.waste += wasteByDate.get(date) ?? 0
    b.sales += salesByDate.get(date) ?? 0
    buckets.set(key, b)
  }
  return {
    period: p,
    interval,
    points: [...buckets.entries()].map(([date, b]) => ({
      date,
      waste_cost: round2(b.waste),
      sales_total: round2(b.sales),
      waste_pct_of_sales: b.sales ? Math.round((b.waste / b.sales) * 10000) / 10000 : 0,
    })),
  }
}

// ---------- inventory ----------
function batchView(b: MockBatch): Batch {
  const days = daysBetween(db.state.today, b.expires_at)
  return {
    id: b.id,
    qty_received: b.qty_received,
    qty_remaining: b.qty_remaining,
    unit_cost: b.unit_cost,
    received_at: b.received_at,
    expires_at: b.expires_at,
    days_to_expiry: days,
    status: days < 0 ? 'expired' : days <= 3 ? 'expiring' : 'ok',
  }
}

export const fefo = (ingId: number) =>
  db.state.batches.filter((b) => b.ingredient_id === ingId && b.qty_remaining > 0).sort((a, b) => a.expires_at.localeCompare(b.expires_at))

export function inventory(status?: StockStatus): InventoryItem[] {
  const today = db.state.today
  const items = ingredients.map((ing): InventoryItem => {
    const batches = fefo(ing.id).map(batchView)
    const usable = batches.filter((b) => b.expires_at >= today)
    const onHand = usable.reduce((s, b) => s + b.qty_remaining, 0)
    const qty = ing.unit === 'pcs' ? Math.round(onHand) : round2(onHand)
    return {
      ingredient: { ...ingredientRef(ing.id), category: ing.category, unit_cost: ing.unit_cost, min_stock: ing.min_stock },
      on_hand_qty: qty,
      on_hand_value: round2(onHand * ing.unit_cost),
      status: onHand <= 0 ? 'out' : onHand < ing.min_stock ? 'low' : 'ok',
      nearest_expiry: usable[0]?.expires_at ?? null,
      batches,
    }
  })
  return status ? items.filter((i) => i.status === status) : items
}

export function expiring(days: number): ExpiringBatch[] {
  const today = db.state.today
  const recent = db.state.days.slice(-28)
  const rows: ExpiringBatch[] = []
  for (const ing of ingredients) {
    const perDay = averageUsage(recent, ing.id)
    const users = (usersOf.get(ing.id) ?? [])
      .map((u) => ({ item: menuItems[u.index], qty: u.qty }))
      .filter((u): u is { item: (typeof menuItems)[number]; qty: number } => Boolean(u.item))
      .sort((a, b) => weekdayDemand(b.item) - weekdayDemand(a.item))
    let usedByEarlier = 0
    for (const raw of fefo(ing.id)) {
      const batch = batchView(raw)
      if (batch.expires_at < today) continue
      // Forecast need until expiry, after earlier batches are used first (FEFO). Mock forecast = 28-day average.
      const need = Math.max(0, perDay * Math.max(batch.days_to_expiry, 0.5) - usedByEarlier)
      usedByEarlier += batch.qty_remaining
      if (batch.days_to_expiry > days) continue
      const atRisk = Math.max(0, batch.qty_remaining - need)
      const fix = (q: number) => (ing.unit === 'pcs' ? Math.round(q) : round2(q))
      rows.push({
        batch,
        ingredient: ingredientRef(ing.id),
        value: round2(batch.qty_remaining * batch.unit_cost),
        forecast_need_until_expiry: fix(need),
        at_risk_qty: fix(atRisk),
        use_in: users.slice(0, 3).map((u) => ({ id: u.item.id, name: u.item.name })),
        suggestion: suggestion(atRisk, users[0]),
      })
    }
  }
  return rows.sort((a, b) => b.at_risk_qty * b.batch.unit_cost - a.at_risk_qty * a.batch.unit_cost || a.batch.days_to_expiry - b.batch.days_to_expiry)
}

function suggestion(atRisk: number, top: { item: { name: LocalizedText }; qty: number } | undefined): LocalizedText {
  if (atRisk <= 0) {
    return {
      ar: 'الطلب المتوقع بيكفي لاستهلاكها قبل انتهاء الصلاحية. استعمل هاي الدفعة أولاً.',
      en: 'Expected demand should use it up before it expires. Use this batch first.',
    }
  }
  if (!top) {
    return { ar: 'استعمل هاي الكمية بأسرع وقت أو حوّلها لطبق خاص اليوم.', en: 'Use this stock soon or turn it into a special today.' }
  }
  const extra = Math.max(1, Math.ceil(atRisk / top.qty))
  return {
    ar: `اعرض ${top.item.name.ar} كطبق اليوم لبيع حوالي ${extra} طلب إضافي قبل ما تخلص الصلاحية.`,
    en: `Feature ${top.item.name.en} as today's special to sell ~${extra} extra orders before the batch expires.`,
  }
}

// ---------- waste ----------
export function wasteList(params: URLSearchParams): WasteList {
  const p = {
    from: params.get('from') ?? addDays(db.state.today, -30),
    to: params.get('to') ?? addDays(db.state.today, -1),
  }
  periodFrom(new URLSearchParams(p))
  const reason = params.get('reason')
  const stage = params.get('stage')
  const source = params.get('source')
  const ingredientId = params.get('ingredient_id')
  const limit = Math.min(Math.max(Number(params.get('limit') ?? 50) || 50, 1), 500)
  const offset = Math.max(Number(params.get('offset') ?? 0) || 0, 0)

  const filtered = wasteIn(p)
    .filter((w) => (!reason || w.reason === reason) && (!stage || w.stage === stage) && (!source || w.source === source))
    .filter((w) => !ingredientId || w.ingredient.id === Number(ingredientId))
    .sort((a, b) => b.logged_at.localeCompare(a.logged_at) || b.id - a.id)
  return {
    items: filtered.slice(offset, offset + limit),
    total: filtered.length,
    total_cost: round2(filtered.reduce((s, w) => s + w.cost, 0)),
  }
}

export function createWaste(body: Partial<WasteCreate>): WasteEntry {
  const ing = ingredientById.get(Number(body.ingredient_id))
  if (!ing) throw validation('Unknown ingredient', 'اختار مادة من القائمة', 'Choose an ingredient from the list', { field: 'ingredient_id' })
  const qty = Number(body.qty)
  if (!Number.isFinite(qty) || qty <= 0) throw validation('qty must be > 0', 'الكمية لازم تكون أكبر من صفر', 'Quantity must be greater than zero', { field: 'qty' })
  if (!body.reason || !(body.reason in REASONS)) throw validation('Invalid reason', 'اختار السبب', 'Choose a reason', { field: 'reason' })
  if (!body.stage || !(body.stage in STAGES)) throw validation('Invalid stage', 'اختار المرحلة', 'Choose a stage', { field: 'stage' })
  const source: WasteSource = body.source && SOURCES.has(body.source) ? body.source : 'manual'

  const state = db.state
  const entry: WasteEntry = {
    id: state.nextWasteId++,
    ingredient: ingredientRef(ing.id),
    qty,
    unit_cost: ing.unit_cost,
    cost: round2(qty * ing.unit_cost),
    reason: body.reason,
    stage: body.stage,
    source,
    note: body.note?.trim() || null,
    logged_at: body.logged_at ?? nowStamp(),
  }
  state.waste.push(entry)

  // Waste leaves stock FEFO: earliest-expiring usable batch first.
  let left = qty
  for (const b of fefo(ing.id).filter((x) => x.expires_at >= state.today)) {
    const take = Math.min(left, b.qty_remaining)
    b.qty_remaining = round2(b.qty_remaining - take)
    left -= take
    if (left <= 0) break
  }
  return entry
}

export function deleteWaste(id: number): boolean {
  const index = db.state.waste.findIndex((w) => w.id === id)
  if (index < 0) return false
  db.state.waste.splice(index, 1)
  return true
}

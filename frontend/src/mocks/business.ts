/**
 * Mocks for Phase 6 business endpoints FE proposed to BE (src/api/proposed.ts):
 * suppliers, monthly budget and benchmarks. Quantities come from the same mock
 * history as the contract endpoints; supplier names are fictional.
 */
import type { Benchmark, Benchmarks, Budget, BudgetAnalytics, Supplier, SupplierAnalytics, SupplierComparison, SupplierOption, SupplierStats } from '@/api/proposed'
import type { IngredientCategory, LocalizedText, Period } from '@/api/types'
import { daysIn, overview, validation, wasteIn } from './engine'
import { addDays, db, nowStamp, round2, usageOn, type MockState } from './fixtures/history'
import { ingredientById, ingredientKeyById, ingredientRef, ingredients } from './fixtures/seed'

// ---------------------------------------------------------------- suppliers

type SupplierProfile = {
  id: number
  name: LocalizedText
  categories: IngredientCategory[]
  lead_time_days: number
  deliveries_per_week: number
  on_time_rate: number
  rejection_rate: number
}

const SUPPLIERS: SupplierProfile[] = [
  { id: 1, name: { ar: 'ألبان الوادي', en: 'Valley Dairy' }, categories: ['dairy'], lead_time_days: 1, deliveries_per_week: 6, on_time_rate: 0.82, rejection_rate: 0.04 },
  { id: 2, name: { ar: 'ألبان التلال الخضراء', en: 'Green Hills Dairy' }, categories: ['dairy'], lead_time_days: 2, deliveries_per_week: 3, on_time_rate: 0.95, rejection_rate: 0.01 },
  { id: 3, name: { ar: 'خضار الحقل', en: 'Field Produce' }, categories: ['produce'], lead_time_days: 1, deliveries_per_week: 6, on_time_rate: 0.9, rejection_rate: 0.03 },
  { id: 4, name: { ar: 'السوق الطازج', en: 'Fresh Market Co.' }, categories: ['produce'], lead_time_days: 1, deliveries_per_week: 4, on_time_rate: 0.93, rejection_rate: 0.02 },
  { id: 5, name: { ar: 'مواد الشمال الغذائية', en: 'North Food Supplies' }, categories: ['dry', 'sauce', 'protein', 'prepared'], lead_time_days: 2, deliveries_per_week: 2, on_time_rate: 0.97, rejection_rate: 0.005 },
  { id: 6, name: { ar: 'بيت البن', en: 'Bean House' }, categories: ['beverage'], lead_time_days: 3, deliveries_per_week: 1, on_time_rate: 0.98, rejection_rate: 0 },
  { id: 7, name: { ar: 'لوازم الأرجيلة', en: 'Hookah Supplies' }, categories: ['hookah'], lead_time_days: 3, deliveries_per_week: 1, on_time_rate: 0.96, rejection_rate: 0.01 },
]
const supplierById = new Map(SUPPLIERS.map((s) => [s.id, s]))

/** Who delivers an ingredient: supplier, share of volume, price × factor, spoilage after delivery. */
type Source = { supplier: number; share: number; costFactor: number; spoilage: number }

const BASE_SPOILAGE: Partial<Record<IngredientCategory, number>> = { dairy: 0.03, produce: 0.05, prepared: 0.03 }
const PRIMARY: Record<IngredientCategory, number> = { dairy: 1, produce: 3, dry: 5, sauce: 5, protein: 5, prepared: 5, beverage: 6, hookah: 7 }

// Planted story: Valley Dairy sells mozzarella cheaper (₪36) but more of it spoils (12%),
// so Green Hills (₪38, 3%) is cheaper per usable kg.
const OVERRIDES: Record<string, Source[]> = {
  mozzarella: [
    { supplier: 1, share: 0.6, costFactor: 36 / 38, spoilage: 0.12 },
    { supplier: 2, share: 0.4, costFactor: 1, spoilage: 0.03 },
  ],
  tomatoes: [
    { supplier: 3, share: 0.5, costFactor: 1, spoilage: 0.07 },
    { supplier: 4, share: 0.5, costFactor: 0.94, spoilage: 0.04 },
  ],
  lettuce: [
    { supplier: 3, share: 0.7, costFactor: 1, spoilage: 0.09 },
    { supplier: 4, share: 0.3, costFactor: 15 / 14, spoilage: 0.04 },
  ],
  labneh: [{ supplier: 2, share: 1, costFactor: 1, spoilage: 0.02 }],
  milk: [{ supplier: 2, share: 1, costFactor: 1, spoilage: 0.02 }],
}
// Made in-house, so no supplier.
const IN_HOUSE = new Set(['pizza_dough', 'bread_dough'])

function sourcesOf(ingId: number): Source[] {
  const key = ingredientKeyById.get(ingId) ?? ''
  if (IN_HOUSE.has(key)) return []
  const override = OVERRIDES[key]
  if (override) return override
  const ing = ingredientById.get(ingId)
  if (!ing) return []
  return [{ supplier: PRIMARY[ing.category], share: 1, costFactor: 1, spoilage: BASE_SPOILAGE[ing.category] ?? 0.01 }]
}

export function suppliers(): Supplier[] {
  return SUPPLIERS.map((s) => ({
    id: s.id,
    name: s.name,
    categories: s.categories,
    lead_time_days: s.lead_time_days,
    ingredient_ids: ingredients.filter((i) => sourcesOf(i.id).some((src) => src.supplier === s.id)).map((i) => i.id),
  }))
}

/** Quantity bought in a period ≈ recipe usage + logged waste (the mock keeps stock level over time). */
function boughtQty(p: Period): Map<number, number> {
  const qty = new Map<number, number>()
  for (const day of daysIn(p)) for (const ing of ingredients) qty.set(ing.id, (qty.get(ing.id) ?? 0) + usageOn(day, ing.id))
  for (const w of wasteIn(p)) qty.set(w.ingredient.id, (qty.get(w.ingredient.id) ?? 0) + w.qty)
  return qty
}

export function supplierAnalytics(p: Period): SupplierAnalytics {
  const days = Math.max(daysIn(p).length, 1)
  const qty = boughtQty(p)
  const stats = new Map<number, { value: number; spoiledValue: number }>()
  const comparisons: SupplierComparison[] = []

  for (const ing of ingredients) {
    const q = qty.get(ing.id) ?? 0
    const sources = sourcesOf(ing.id)
    if (q <= 0 || !sources.length) continue
    for (const src of sources) {
      const value = q * src.share * ing.unit_cost * src.costFactor
      const s = stats.get(src.supplier) ?? { value: 0, spoiledValue: 0 }
      s.value += value
      s.spoiledValue += value * src.spoilage
      stats.set(src.supplier, s)
    }
    if (sources.length < 2) continue
    const options: SupplierOption[] = sources.map((src) => {
      const supplier = supplierById.get(src.supplier)
      const unit = ing.unit_cost * src.costFactor
      return {
        supplier: { id: src.supplier, name: supplier?.name ?? { ar: '—', en: '—' } },
        avg_unit_cost: round2(unit),
        spoilage_rate: src.spoilage,
        true_cost_per_usable_unit: round2(unit / (1 - src.spoilage)),
        share: src.share,
      }
    })
    const best = options.reduce((a, b) => (b.true_cost_per_usable_unit < a.true_cost_per_usable_unit ? b : a))
    const monthly = (q / days) * 30
    const saving = options.reduce((sum, o) => sum + monthly * o.share * (o.true_cost_per_usable_unit - best.true_cost_per_usable_unit), 0)
    comparisons.push({
      ingredient: ingredientRef(ing.id),
      monthly_qty: ing.unit === 'pcs' ? Math.round(monthly) : round2(monthly),
      options,
      best_supplier_id: best.supplier.id,
      monthly_saving_if_switched: round2(saving),
    })
  }

  const rows: SupplierStats[] = SUPPLIERS.filter((s) => stats.has(s.id)).map((s) => {
    const st = stats.get(s.id) ?? { value: 0, spoiledValue: 0 }
    return {
      supplier: { id: s.id, name: s.name },
      purchased_value: round2(st.value),
      deliveries: Math.round((days * s.deliveries_per_week) / 7),
      on_time_rate: s.on_time_rate,
      rejection_rate: s.rejection_rate,
      spoilage_rate: st.value ? Math.round((st.spoiledValue / st.value) * 1000) / 1000 : 0,
    }
  })
  return {
    period: p,
    suppliers: rows.sort((a, b) => b.purchased_value - a.purchased_value),
    comparisons: comparisons.sort((a, b) => b.monthly_saving_if_switched - a.monthly_saving_if_switched),
  }
}

// ---------------------------------------------------------------- budget

const budgets = new WeakMap<MockState, Map<string, Budget>>()
function budgetsOf(state: MockState) {
  const map = budgets.get(state) ?? new Map<string, Budget>()
  budgets.set(state, map)
  return map
}

const daysInMonth = (month: string) => {
  const [y = 1970, m = 1] = month.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}

/** Food spend of a day ≈ what stock was used: recipe cost + unexplained loss + waste (same as actual food cost). */
function dailySpend(p: Period): Map<string, number> {
  const spend = new Map<string, number>()
  for (const d of daysIn(p)) spend.set(d.date, d.theoretical_cost + d.unexplained_cost)
  for (const w of wasteIn(p)) {
    const date = w.logged_at.slice(0, 10)
    spend.set(date, (spend.get(date) ?? 0) + w.cost)
  }
  return spend
}

function parseMonth(month: string | null): string {
  const current = db.state.today.slice(0, 7)
  if (!month) return current
  if (!/^\d{4}-\d{2}$/.test(month)) throw validation('month must be YYYY-MM', 'الشهر لازم يكون بصيغة YYYY-MM', 'Month must be YYYY-MM', { field: 'month' })
  if (month > current) throw validation('month is in the future', 'ما في بيانات لشهر جاي', 'No data for a future month', { field: 'month' })
  return month
}

function monthSpend(month: string) {
  const total = daysInMonth(month)
  const yesterday = addDays(db.state.today, -1)
  const p: Period = { from: `${month}-01`, to: `${month}-${String(total).padStart(2, '0')}` }
  const elapsedTo = p.to < yesterday ? p.to : yesterday
  const spend = dailySpend({ from: p.from, to: elapsedTo })
  const elapsed = elapsedTo >= p.from ? Math.round((Date.parse(elapsedTo) - Date.parse(p.from)) / 86_400_000) + 1 : 0
  const spent = [...spend.values()].reduce((s, v) => s + v, 0)
  return { p, total, elapsed, elapsedTo, spend, spent, projected: elapsed ? (spent / elapsed) * total : null }
}

/** Demo default: the current month is planned just under its pace, so the projection runs slightly over. */
function budgetFor(month: string): Budget {
  const store = budgetsOf(db.state)
  const saved = store.get(month)
  if (saved) return saved
  const m = monthSpend(month)
  const base = month === db.state.today.slice(0, 7) ? (m.projected ?? m.spent) * 0.96 : m.spent * 1.03
  const budget = { month, amount: Math.max(Math.round(base / 100) * 100, 100), updated_at: `${month}-01T09:00:00+02:00` }
  store.set(month, budget)
  return budget
}

export function getBudget(month: string | null): Budget {
  return budgetFor(parseMonth(month))
}

export function putBudget(month: string | null, body: { amount?: unknown }): Budget {
  const m = parseMonth(month)
  const amount = Number(body.amount)
  if (!Number.isFinite(amount) || amount <= 0) throw validation('amount must be > 0', 'المبلغ لازم يكون أكبر من صفر', 'Amount must be greater than zero', { field: 'amount' })
  const budget = { month: m, amount: round2(amount), updated_at: nowStamp() }
  budgetsOf(db.state).set(m, budget)
  return budget
}

export function budgetAnalytics(monthParam: string | null): BudgetAnalytics {
  const month = parseMonth(monthParam)
  const m = monthSpend(month)
  const budget = budgetFor(month).amount
  const projected = m.projected === null ? null : round2(m.projected)
  const variance = projected === null ? null : round2(projected - budget)
  const status: BudgetAnalytics['status'] = projected === null ? 'on_track' : projected > budget ? 'over' : projected > budget * 0.98 ? 'at_risk' : 'on_track'

  let cumulative = 0
  const daily = Array.from({ length: m.total }, (_, i) => {
    const date = `${month}-${String(i + 1).padStart(2, '0')}`
    const elapsed = date <= m.elapsedTo
    const spend = elapsed ? (m.spend.get(date) ?? 0) : null
    if (spend !== null) cumulative += spend
    return { date, spend: spend === null ? null : round2(spend), cumulative: elapsed ? round2(cumulative) : null, budget_line: round2((budget * (i + 1)) / m.total) }
  })

  // Split the month's spend by ingredient category, by recipe usage + waste value.
  const byCat = new Map<IngredientCategory, number>()
  const elapsedPeriod: Period = { from: m.p.from, to: m.elapsedTo }
  if (m.elapsed) {
    const qty = boughtQty(elapsedPeriod)
    let raw = 0
    for (const ing of ingredients) {
      const v = (qty.get(ing.id) ?? 0) * ing.unit_cost
      raw += v
      byCat.set(ing.category, (byCat.get(ing.category) ?? 0) + v)
    }
    for (const [cat, v] of byCat) byCat.set(cat, raw ? (v / raw) * m.spent : 0)
  }
  return {
    month,
    budget,
    spent_to_date: round2(m.spent),
    days_elapsed: m.elapsed,
    days_in_month: m.total,
    projected_month_end: projected,
    projected_variance: variance,
    status,
    daily,
    by_category: [...byCat.entries()]
      .map(([category, spend]) => ({ category, spend: round2(spend), share: m.spent ? spend / m.spent : 0 }))
      .sort((a, b) => b.spend - a.spend),
  }
}

// ---------------------------------------------------------------- benchmarks

const DEMO_SOURCE: LocalizedText = { ar: 'نطاق مرجعي تجريبي — لازم يتبدّل بمصدر منشور', en: 'Demo reference range — to be replaced with a cited source' }

export function benchmarks(p: Period): Benchmarks {
  const k = overview(p).kpis
  const actual = k.actual_food_cost.value
  const unexplained = daysIn(p).reduce((s, d) => s + d.unexplained_cost, 0)
  const rows: Omit<Benchmark, 'position' | 'source' | 'cited'>[] = [
    { metric: 'food_cost_pct', ours: k.food_cost_pct.value, unit: 'pct', range_low: 0.28, range_high: 0.35, better: 'lower' },
    { metric: 'waste_pct', ours: k.waste_pct.value, unit: 'pct', range_low: 0.04, range_high: 0.1, better: 'lower' },
    { metric: 'waste_per_meal', ours: k.waste_per_meal.value, unit: 'ils', range_low: 0.5, range_high: 1.5, better: 'lower' },
    { metric: 'unexplained_pct', ours: actual ? unexplained / actual : 0, unit: 'pct', range_low: 0, range_high: 0.02, better: 'lower' },
  ]
  return {
    period: p,
    segment: { ar: 'مقهى ومطعم بيتزا متوسط الحجم', en: 'Mid-size café & pizzeria' },
    items: rows.map((r) => {
      // Compare at the precision people see (whole percent, agorot), so "28%" never reads as below a 28% floor.
      const shown = r.unit === 'pct' ? Math.round(r.ours * 100) / 100 : round2(r.ours)
      return {
        ...r,
        ours: r.unit === 'pct' ? Math.round(r.ours * 1000) / 1000 : round2(r.ours),
        position: shown < r.range_low ? 'better' : shown <= r.range_high ? 'within' : 'worse',
        source: DEMO_SOURCE,
        cited: false,
      }
    }),
  }
}


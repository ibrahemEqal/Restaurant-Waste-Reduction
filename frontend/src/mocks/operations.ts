/**
 * Mocks for endpoints FE proposed to BE (src/api/proposed.ts): alerts, reports, waste forecast.
 * Every number is derived from the same mock history as the contract endpoints.
 */
import type { Alert, AlertList, ReportPeriod, ReportSummary, StockoutRisk, WasteForecast } from '@/api/proposed'
import type { Period } from '@/api/types'
import { breakdown, expiring, inventory, MockError, overview, validation, wasteIn } from './engine'
import { addDays, db, nowStamp, round2, stamp, usersOf, weekdayOf, type MockState } from './fixtures/history'
import { ingredientById, ingredientRef, ingredients, menuItems } from './fixtures/seed'
import { anomalies, ingredientNeed, purchasing, usableOnHand } from './intelligence'

// ---------- alerts ----------
const readAlerts = new WeakMap<MockState, Set<string>>()
function readOf(state: MockState) {
  const set = readAlerts.get(state) ?? new Set<string>()
  readAlerts.set(state, set)
  return set
}

function buildAlerts(): Alert[] {
  const state = db.state
  const created = stamp(state.today, 7)
  const list: Omit<Alert, 'read'>[] = []

  for (const e of expiring(3)) {
    if (e.at_risk_qty <= 0) continue
    const days = e.batch.days_to_expiry
    list.push({
      id: `expiring-${e.batch.id}`,
      type: 'expiring',
      severity: days <= 1 ? 'high' : 'medium',
      title: {
        ar: `${e.ingredient.name.ar} بتخلص صلاحيتها ${days <= 0 ? 'اليوم' : days === 1 ? 'بكرا' : `خلال ${days} أيام`}`,
        en: `${e.ingredient.name.en} expires ${days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}`,
      },
      body: e.suggestion,
      link: '/inventory',
      created_at: created,
    })
  }

  for (const item of inventory()) {
    if (item.status === 'ok') continue
    const out = item.status === 'out'
    list.push({
      id: `${out ? 'out' : 'low'}-${item.ingredient.id}`,
      type: out ? 'out_of_stock' : 'low_stock',
      severity: out ? 'high' : 'medium',
      title: {
        ar: out ? `${item.ingredient.name.ar} خلصت من المخزن` : `${item.ingredient.name.ar} تحت الحد الأدنى`,
        en: out ? `${item.ingredient.name.en} is out of stock` : `${item.ingredient.name.en} is below minimum stock`,
      },
      body: {
        ar: `المتوفر ${item.on_hand_qty} والحد الأدنى ${item.ingredient.min_stock}. شوف توصيات الشراء.`,
        en: `On hand ${item.on_hand_qty}, minimum ${item.ingredient.min_stock}. See purchasing recommendations.`,
      },
      link: '/purchasing',
      created_at: created,
    })
  }

  for (const a of anomalies().filter((x) => x.status === 'open')) {
    list.push({ id: `anomaly-${a.id}`, type: 'anomaly', severity: a.severity, title: a.title, body: a.suggested_action, link: '/insights', created_at: a.detected_at })
  }

  // One alert for every order due today, not one per ingredient.
  const due = purchasing(3).rows.filter((row) => row.order_by_date && row.order_by_date <= state.today && row.recommended_qty > 0)
  if (due.length) {
    const names = (lang: 'ar' | 'en') => due.slice(0, 4).map((r) => r.ingredient.name[lang]).join(lang === 'ar' ? '، ' : ', ')
    const more = due.length > 4 ? due.length - 4 : 0
    const cost = round2(due.reduce((s, r) => s + r.est_cost, 0))
    list.push({
      id: `orders-${state.today}`,
      type: 'forecast_shortfall',
      severity: 'medium',
      title: { ar: `${due.length} مواد لازم تنطلب اليوم`, en: `${due.length} ingredients to order today` },
      body: {
        ar: `${names('ar')}${more ? ` و${more} غيرهم` : ''}. التكلفة التقديرية ₪${cost}.`,
        en: `${names('en')}${more ? ` and ${more} more` : ''}. Estimated cost ₪${cost}.`,
      },
      link: '/purchasing',
      created_at: created,
    })
  }

  const rank = { high: 0, medium: 1, low: 2 }
  const read = readOf(state)
  return list
    .sort((a, b) => rank[a.severity] - rank[b.severity] || b.created_at.localeCompare(a.created_at))
    .map((a) => ({ ...a, read: read.has(a.id) }))
}

export function alerts(status: string | null): AlertList {
  const all = buildAlerts()
  const items = status === 'unread' ? all.filter((a) => !a.read) : all
  return { items, total: items.length, unread: all.filter((a) => !a.read).length }
}

export function markAlert(id: string, body: { read?: unknown }): Alert {
  const alert = buildAlerts().find((a) => a.id === id)
  if (!alert) throw new MockError(404, { error: { code: 'not_found', message: `Alert ${id} not found` } })
  if (typeof body.read !== 'boolean') throw validation('read must be boolean', 'قيمة read مش صحيحة', 'read must be true or false', { field: 'read' })
  const read = readOf(db.state)
  if (body.read) read.add(id)
  else read.delete(id)
  return { ...alert, read: body.read }
}

// ---------- reports ----------
const LENGTH: Record<ReportPeriod, number> = { day: 1, week: 7, month: 30 }

export function report(type: string | null, date: string | null): ReportSummary {
  const periodType = (type ?? 'week') as ReportPeriod
  if (!(periodType in LENGTH)) throw validation('period must be day|week|month', 'الفترة لازم تكون يوم أو أسبوع أو شهر', 'Period must be day, week or month', { field: 'period' })
  const yesterday = addDays(db.state.today, -1)
  const to = date && /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= yesterday ? date : yesterday
  const p: Period = { from: addDays(to, -(LENGTH[periodType] - 1)), to }
  const ov = overview(p)
  const inPeriod = (iso: string | null | undefined) => Boolean(iso && iso.slice(0, 10) >= p.from && iso.slice(0, 10) <= addDays(p.to, 1))
  return {
    period_type: periodType,
    period: p,
    previous_period: ov.previous_period,
    kpis: ov.kpis,
    top_losses: ov.top_waste_ingredients,
    waste_by_reason: breakdown(p, 'reason').rows.map((r) => ({ key: r.key, label: r.label, cost: r.cost, share: r.share })),
    anomalies: anomalies()
      .filter((a) => a.status === 'open' || inPeriod(a.detected_at))
      .map((a) => ({ id: a.id, title: a.title, severity: a.severity, status: a.status })),
    recommendations: db.state.recommendations
      .filter((r) => r.status !== 'rejected')
      .map((r) => ({
        id: r.id,
        title: r.title,
        status: r.status,
        expected_monthly_saving: r.expected_monthly_saving,
        actual_monthly_saving: r.result?.actual_monthly_saving ?? null,
      })),
    generated_at: nowStamp(),
  }
}

// ---------- waste forecast & stock-out risk ----------
export function wasteForecast(daysParam: string | null): WasteForecast {
  const horizon = Math.min(Math.max(Number(daysParam ?? 7) || 7, 1), 14)
  const today = db.state.today
  const start = addDays(today, 1)
  // Mock model: average waste cost of the same weekday over the last 4 weeks.
  const lastFour = wasteIn({ from: addDays(today, -28), to: addDays(today, -1) })
  const byWeekday = Array.from({ length: 7 }, () => 0)
  for (const w of lastFour) byWeekday[weekdayOf(w.logged_at.slice(0, 10))]! += w.cost / 4
  const days = Array.from({ length: horizon }, (_, n) => {
    const date = addDays(start, n)
    const expected = byWeekday[weekdayOf(date)] ?? 0
    return { date, expected_waste_cost: round2(expected), low: round2(expected * 0.8), high: round2(expected * 1.2) }
  })
  const previous = wasteIn({ from: addDays(today, -horizon), to: addDays(today, -1) }).reduce((s, w) => s + w.cost, 0)

  const risks: StockoutRisk[] = []
  for (const ing of ingredients) {
    const need = ingredientNeed(ing.id, start, horizon)
    if (need <= 0) continue
    const daily = need / horizon
    const onHand = usableOnHand(ing.id, start)
    const cover = onHand / daily
    const leadTime = ingredientById.get(ing.id)?.lead_time_days ?? 1
    // At risk only when stock may run out before a new order could arrive.
    if (cover > leadTime + 1) continue
    const used = (usersOf.get(ing.id) ?? [])
      .map((u) => menuItems[u.index])
      .filter((m): m is (typeof menuItems)[number] => Boolean(m))
      .slice(0, 3)
      .map((m) => ({ id: m.id, name: m.name }))
    risks.push({
      ingredient: ingredientRef(ing.id),
      on_hand: ing.unit === 'pcs' ? Math.round(onHand) : round2(onHand),
      daily_need: round2(daily),
      days_of_cover: Math.round(cover * 10) / 10,
      runs_out_on: addDays(start, Math.floor(cover)),
      lead_time_days: leadTime,
      used_by: used,
    })
  }
  return {
    model: 'weekday-average-mock',
    days,
    total_expected: round2(days.reduce((s, d) => s + d.expected_waste_cost, 0)),
    previous_actual: round2(previous),
    stockout_risk: risks.sort((a, b) => a.days_of_cover - b.days_of_cover),
  }
}

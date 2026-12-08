/**
 * Phase 2 mocks: consumption variance, anomalies, recommendations, forecast, purchasing and
 * the what-if simulator. Formulas follow DATA_MODEL.md §2 and §5–§8; mock shortcuts are commented.
 */
import type {
  Anomaly,
  AnomalyStatus,
  Consumption,
  ConsumptionDetail,
  ConsumptionRow,
  DemandForecast,
  DemandForecastRow,
  ForecastAccuracy,
  IngredientForecast,
  LocalizedText,
  Period,
  PurchaseRow,
  PurchasingRecommendations,
  Recommendation,
  RecommendationStatus,
  Severity,
  SimMetrics,
  SimulateRequest,
  SimulateResponse,
  VarianceStatus,
} from '@/api/types'
import { daysIn, expiring, fefo, MockError, validation, wasteIn, WEEKDAYS } from './engine'
import {
  addDays,
  daysBetween,
  db,
  DOW_FACTOR,
  mulberry32,
  round2,
  stamp,
  usageOn,
  usersOf,
  weekdayOf,
  type DaySales,
  type MockState,
} from './fixtures/history'
import { ingredientById, ingredientId, ingredientRef, ingredients, menuItems, weekdayDemand } from './fixtures/seed'

const r3 = (n: number) => Math.round(n * 1000) / 1000
const pct = (n: number) => Math.round(n * 1000) / 1000
const signedPct = (n: number) => `${n >= 0 ? '+' : '−'}${Math.round(Math.abs(n) * 100)}%`

// ---------- 7. Consumption (DATA_MODEL §2) ----------
function varianceStatus(v: number | null): VarianceStatus {
  if (v === null) return 'ok'
  const a = Math.abs(v)
  return a < 0.05 ? 'ok' : a < 0.15 ? 'watch' : 'alert'
}

function row(ingId: number, days: DaySales[], wasteQty: number): ConsumptionRow | null {
  const ing = ingredientById.get(ingId)
  if (!ing) return null
  const expected = days.reduce((s, d) => s + usageOn(d, ingId), 0)
  const unexplained = days.reduce((s, d) => s + (d.unexplained.get(ingId) ?? 0), 0)
  if (expected === 0 && wasteQty === 0) return null
  // Mock: actual = what opening count + purchases − closing count would show.
  const actual = expected + wasteQty + unexplained
  const variance = actual - expected
  const variancePct = expected ? variance / expected : null
  return {
    ingredient: ingredientRef(ingId),
    expected_qty: r3(expected),
    actual_qty: r3(actual),
    recorded_waste_qty: r3(wasteQty),
    variance_qty: r3(variance),
    variance_pct: variancePct === null ? null : pct(variancePct),
    unexplained_qty: r3(unexplained),
    variance_cost: round2(variance * ing.unit_cost),
    unexplained_cost: round2(unexplained * ing.unit_cost),
    status: varianceStatus(variancePct),
    data_quality: 'measured',
  }
}

function wasteQtyByIngredient(p: Period): Map<number, number> {
  const map = new Map<number, number>()
  for (const w of wasteIn(p)) map.set(w.ingredient.id, (map.get(w.ingredient.id) ?? 0) + w.qty)
  return map
}

export function consumption(p: Period): Consumption {
  const days = daysIn(p)
  const waste = wasteQtyByIngredient(p)
  const rows = ingredients
    .map((ing) => row(ing.id, days, waste.get(ing.id) ?? 0))
    .filter((r): r is ConsumptionRow => r !== null)
    .sort((a, b) => b.variance_cost - a.variance_cost)
  return {
    period: p,
    rows,
    totals: {
      variance_cost: round2(rows.reduce((s, r) => s + r.variance_cost, 0)),
      unexplained_cost: round2(rows.reduce((s, r) => s + r.unexplained_cost, 0)),
    },
  }
}

export function consumptionDetail(ingId: number, p: Period): ConsumptionDetail {
  const ing = ingredientById.get(ingId)
  if (!ing) throw new MockError(404, { error: { code: 'not_found', message: `Ingredient ${ingId} not found` } })
  const days = daysIn(p)
  const waste = wasteIn(p).filter((w) => w.ingredient.id === ingId)
  const wasteOn = (date: string) => waste.filter((w) => w.logged_at.startsWith(date)).reduce((s, w) => s + w.qty, 0)
  const summary = row(ingId, days, waste.reduce((s, w) => s + w.qty, 0))
  const daily = days.map((d) => {
    const expected = usageOn(d, ingId)
    const wq = wasteOn(d.date)
    const actual = expected + wq + (d.unexplained.get(ingId) ?? 0)
    return {
      date: d.date,
      weekday: d.dow,
      expected_qty: r3(expected),
      actual_qty: r3(actual),
      waste_qty: r3(wq),
      variance_pct: expected ? pct((actual - expected) / expected) : null,
    }
  })
  const by_weekday = WEEKDAYS.map((label, weekday) => {
    const values = daily.filter((d) => d.weekday === weekday && d.variance_pct !== null).map((d) => d.variance_pct ?? 0)
    return { weekday, label, avg_variance_pct: values.length ? pct(values.reduce((s, v) => s + v, 0) / values.length) : 0 }
  })
  return {
    period: p,
    ingredient: ingredientRef(ingId),
    summary: summary ?? {
      ingredient: ingredientRef(ingId),
      expected_qty: 0, actual_qty: 0, recorded_waste_qty: 0, variance_qty: 0, variance_pct: null,
      unexplained_qty: 0, variance_cost: 0, unexplained_cost: 0, status: 'ok', data_quality: 'measured',
    },
    daily,
    by_weekday,
  }
}

// ---------- 8. Anomalies (DATA_MODEL §7, templates filled with the numbers) ----------
const anomalyCache = new WeakMap<MockState, Anomaly[]>()

function buildAnomalies(state: MockState): Anomaly[] {
  const today = state.today
  const detected = stamp(today, 7)
  const list: Anomaly[] = []

  // S1 — mozzarella on Thursdays (consumption_spike)
  const mozz = ingredientId('mozzarella')
  const s1Period = { from: addDays(today, -42), to: addDays(today, -1) }
  const s1 = consumptionDetail(mozz, s1Period)
  const thu = s1.by_weekday[4]?.avg_variance_pct ?? 0
  const others = s1.by_weekday.filter((w) => w.weekday !== 4)
  const otherAvg = others.reduce((s, w) => s + w.avg_variance_pct, 0) / (others.length || 1)
  const thursdays = s1.daily.filter((d) => d.weekday === 4)
  const thuEveningWaste =
    wasteIn(s1Period)
      .filter((w) => w.ingredient.id === mozz && weekdayOf(w.logged_at.slice(0, 10)) === 4 && Number(w.logged_at.slice(11, 13)) >= 19)
      .reduce((s, w) => s + w.qty, 0) / (thursdays.length || 1)
  list.push({
    id: 1,
    type: 'consumption_spike',
    severity: 'high',
    ingredient: ingredientRef(mozz),
    menu_item: null,
    period: s1Period,
    metric: { name: 'variance_pct_thursday', observed: pct(thu), expected: pct(otherAvg), deviation_pct: pct(thu - otherAvg), unit: '%' },
    title: { ar: 'ارتفاع غير طبيعي في استهلاك الموزاريلا يوم الخميس', en: 'Unusual mozzarella consumption on Thursdays' },
    explanation: {
      ar: `استهلاك الموزاريلا يوم الخميس أعلى من الوصفات بـ ${signedPct(thu)} مقابل ${signedPct(otherAvg)} بباقي الأيام، ومعظم الهدر المسجل بين 7 و11 مساءً. السبب المرجّح: حصص أكبر من الوصفة وقت الضغط.`,
      en: `Thursday mozzarella use runs ${signedPct(thu)} above the recipes vs ${signedPct(otherAvg)} on other days, and most recorded waste is between 19:00 and 23:00. Likely cause: portions above the recipe during the rush.`,
    },
    evidence: [
      { label: { ar: 'الفرق يوم الخميس', en: 'Variance on Thursdays' }, value: signedPct(thu), unit: null },
      { label: { ar: 'الفرق بباقي الأيام', en: 'Variance on other days' }, value: signedPct(otherAvg), unit: null },
      { label: { ar: 'هدر الموزاريلا المسجل مساء الخميس', en: 'Recorded mozzarella waste on Thursday evenings' }, value: r3(thuEveningWaste), unit: 'kg/day' },
      { label: { ar: 'فترة الذروة للهدر', en: 'Peak waste window' }, value: '19:00–23:00', unit: null },
    ],
    suggested_action: {
      ar: 'ثبّت كمية الموزاريلا لكل بيتزا بميزان أو كوب قياس مساء الخميس، وراجع الحصص مع الطاقم.',
      en: 'Use a scale or measuring cup for mozzarella on Thursday evenings and review portions with the team.',
    },
    recommendation_id: state.recommendations.find((r) => r.anomaly_id === 1)?.id ?? null,
    status: 'open',
    detected_at: detected,
  })

  // S3 — fresh ravioli batch at risk (expiry_risk)
  const ravioli = expiring(3).find((e) => e.ingredient.id === ingredientId('ravioli') && e.at_risk_qty > 0)
  if (ravioli) {
    const dish = ravioli.use_in[0]
    list.push({
      id: 2,
      type: 'expiry_risk',
      severity: ravioli.batch.days_to_expiry <= 2 ? 'high' : 'medium',
      ingredient: ravioli.ingredient,
      menu_item: dish ?? null,
      period: { from: today, to: ravioli.batch.expires_at },
      metric: {
        name: 'qty_at_risk',
        observed: ravioli.batch.qty_remaining,
        expected: ravioli.forecast_need_until_expiry,
        deviation_pct: pct(ravioli.at_risk_qty / ravioli.batch.qty_remaining),
        unit: ravioli.ingredient.unit,
      },
      title: { ar: 'دفعة رافيولي طازج رح تنتهي قبل ما تخلص', en: 'Fresh ravioli batch will expire before it is used' },
      explanation: {
        ar: `في ${ravioli.batch.qty_remaining} كغ رافيولي بتنتهي بعد ${ravioli.batch.days_to_expiry} يوم، والطلب المتوقع حوالي ${ravioli.forecast_need_until_expiry} كغ بس. المرجّح إنه يضيع ${ravioli.at_risk_qty} كغ إذا ما تحركنا.`,
        en: `${ravioli.batch.qty_remaining} kg of ravioli expires in ${ravioli.batch.days_to_expiry} days, and expected demand is only about ${ravioli.forecast_need_until_expiry} kg. About ${ravioli.at_risk_qty} kg will likely be lost if nothing changes.`,
      },
      evidence: [
        { label: { ar: 'الكمية الموجودة', en: 'On hand' }, value: ravioli.batch.qty_remaining, unit: 'kg' },
        { label: { ar: 'المتوقع استهلاكه قبل الانتهاء', en: 'Expected use before expiry' }, value: ravioli.forecast_need_until_expiry, unit: 'kg' },
        { label: { ar: 'القيمة المعرضة للخسارة', en: 'Value at risk' }, value: round2(ravioli.at_risk_qty * ravioli.batch.unit_cost), unit: '₪' },
      ],
      suggested_action: ravioli.suggestion,
      recommendation_id: null,
      status: 'open',
      detected_at: detected,
    })
  }

  // S4 — arugula spoilage (waste_spike)
  const arugula = ingredientId('arugula')
  const arugulaCost = (from: string, to: string) =>
    wasteIn({ from, to }).filter((w) => w.ingredient.id === arugula).reduce((s, w) => s + w.cost, 0)
  const recentWeekly = arugulaCost(addDays(today, -14), addDays(today, -1)) / 2
  const priorWeekly = arugulaCost(addDays(today, -70), addDays(today, -15)) / 8
  list.push({
    id: 3,
    type: 'waste_spike',
    severity: 'medium',
    ingredient: ingredientRef(arugula),
    menu_item: null,
    period: { from: addDays(today, -14), to: addDays(today, -1) },
    metric: { name: 'weekly_waste_cost', observed: round2(recentWeekly), expected: round2(priorWeekly), deviation_pct: pct(priorWeekly ? recentWeekly / priorWeekly - 1 : 0), unit: '₪' },
    title: { ar: 'تلف الجرجير زاد كثير آخر أسبوعين', en: 'Arugula spoilage jumped in the last two weeks' },
    explanation: {
      ar: `هدر الجرجير صار حوالي ${Math.round(recentWeekly)} ₪ بالأسبوع مقابل ${Math.round(priorWeekly)} ₪ قبل. السبب المرجّح: كميات طلب أكبر من الاستهلاك أو تخزين بحرارة غير مناسبة، لأنه صلاحيته 3 أيام بس.`,
      en: `Arugula waste is now about ₪${Math.round(recentWeekly)} a week vs ₪${Math.round(priorWeekly)} before. Likely cause: orders larger than use or storage too warm, since it only keeps 3 days.`,
    },
    evidence: [
      { label: { ar: 'هدر أسبوعي آخر أسبوعين', en: 'Weekly waste, last 2 weeks' }, value: round2(recentWeekly), unit: '₪' },
      { label: { ar: 'هدر أسبوعي قبل', en: 'Weekly waste before' }, value: round2(priorWeekly), unit: '₪' },
      { label: { ar: 'مدة الصلاحية', en: 'Shelf life' }, value: ingredientById.get(arugula)?.shelf_life_days ?? 3, unit: 'days' },
    ],
    suggested_action: {
      ar: 'اطلب الجرجير كل يومين بكميات أصغر، وخزّنه ملفوف بورق رطب بأبرد رف بالثلاجة.',
      en: 'Order arugula every two days in smaller amounts and store it wrapped in damp paper on the coldest shelf.',
    },
    recommendation_id: null,
    status: 'open',
    detected_at: detected,
  })

  const order: Record<Severity, number> = { high: 0, medium: 1, low: 2 }
  return list.sort((a, b) => order[a.severity] - order[b.severity] || b.detected_at.localeCompare(a.detected_at))
}

export function anomalies(): Anomaly[] {
  const state = db.state
  let list = anomalyCache.get(state)
  if (!list) {
    list = buildAnomalies(state)
    anomalyCache.set(state, list)
  }
  return list
}

export const openAnomalyCount = () => anomalies().filter((a) => a.status === 'open').length

const ANOMALY_STATUSES: ReadonlySet<AnomalyStatus> = new Set(['open', 'acknowledged', 'resolved'])

export function updateAnomaly(id: number, status: unknown): Anomaly {
  const anomaly = anomalies().find((a) => a.id === id)
  if (!anomaly) throw new MockError(404, { error: { code: 'not_found', message: `Anomaly ${id} not found` } })
  if (!ANOMALY_STATUSES.has(status as AnomalyStatus)) throw validation('Invalid status', 'الحالة مش صحيحة', 'Invalid status', { field: 'status' })
  anomaly.status = status as AnomalyStatus
  return anomaly
}

// ---------- 10. Recommendations ----------
function findRecommendation(id: number): Recommendation {
  const rec = db.state.recommendations.find((r) => r.id === id)
  if (!rec) throw new MockError(404, { error: { code: 'not_found', message: `Recommendation ${id} not found` } })
  return rec
}

const NEXT: Record<string, RecommendationStatus[]> = {
  pending: ['accepted', 'rejected'],
  accepted: ['applied', 'rejected'],
  rejected: ['accepted'],
  applied: [],
}

export function updateRecommendation(id: number, status: unknown): Recommendation {
  const rec = findRecommendation(id)
  const target = status as RecommendationStatus
  if (!['accepted', 'rejected', 'applied'].includes(target)) throw validation('Invalid status', 'الحالة مش صحيحة', 'Invalid status', { field: 'status' })
  if (!NEXT[rec.status]?.includes(target)) {
    throw new MockError(409, {
      error: {
        code: 'conflict',
        message: `Cannot move from ${rec.status} to ${target}`,
        message_localized: { ar: 'ما بنفع تغيّر التوصية لهاي الحالة', en: 'This recommendation cannot move to that status' },
      },
    })
  }
  const now = stamp(db.state.today, new Date().getHours(), new Date().getMinutes())
  rec.status = target
  if (target === 'accepted' || target === 'rejected') rec.decided_at = now
  if (target === 'applied') rec.applied_at = now
  return rec
}

export function measureRecommendation(id: number): Recommendation {
  const rec = findRecommendation(id)
  if (rec.status !== 'applied') {
    throw new MockError(409, {
      error: {
        code: 'conflict',
        message: 'Only applied recommendations can be measured',
        message_localized: { ar: 'بنقيس النتيجة بس بعد ما التوصية تتطبق', en: 'Apply the recommendation before measuring it' },
      },
    })
  }
  if (!rec.result) {
    // Demo mode measures whatever data exists; the mock assumes 88% of the estimate came true.
    const actual = Math.round(rec.expected_monthly_saving * 0.88)
    rec.result = {
      measured_at: stamp(db.state.today, new Date().getHours(), new Date().getMinutes()),
      actual_monthly_saving: actual,
      note: {
        ar: `توفير فعلي ${actual} ₪ بالشهر مقابل ${Math.round(rec.expected_monthly_saving)} ₪ متوقع (قياس تجريبي على بيانات قصيرة).`,
        en: `Actual saving ₪${actual}/month vs ₪${Math.round(rec.expected_monthly_saving)} expected (demo measurement on short data).`,
      },
    }
  }
  return rec
}

// ---------- 9. Forecast (DATA_MODEL §6) ----------
/** Mock model: weekday demand × weekday factor, at the trend's latest level. */
function predict(itemIndex: number, date: string): number {
  const item = menuItems[itemIndex]
  if (!item) return 0
  return weekdayDemand(item) * (DOW_FACTOR[weekdayOf(date)] ?? 1) * 1.0
}

export function demandForecast(start: string, days: number): DemandForecast {
  const rows: DemandForecastRow[] = []
  for (let n = 0; n < days; n++) {
    const date = addDays(start, n)
    menuItems.forEach((item, i) => {
      const predicted = predict(i, date)
      if (predicted <= 0) return
      rows.push({
        date,
        menu_item: { id: item.id, name: item.name },
        predicted_qty: Math.round(predicted * 10) / 10,
        lower: Math.max(0, Math.round(predicted * 0.87 * 10) / 10),
        upper: Math.round(predicted * 1.13 * 10) / 10,
        usual_prep_qty: item.usual_prep_qty,
        prep_suggestion: item.is_prepped ? Math.ceil(predicted) : null,
      })
    })
  }
  return { model: 'xgboost-mock', generated_at: stamp(db.state.today, 6), rows }
}

export function ingredientNeed(ingId: number, start: string, days: number): number {
  let need = 0
  for (let n = 0; n < days; n++) {
    const date = addDays(start, n)
    for (const u of usersOf.get(ingId) ?? []) need += predict(u.index, date) * u.qty
  }
  return need
}

export function usableOnHand(ingId: number, from: string): number {
  return fefo(ingId).filter((b) => b.expires_at >= from).reduce((s, b) => s + b.qty_remaining, 0)
}

export function ingredientForecast(start: string, days: number): IngredientForecast {
  return {
    rows: ingredients
      .map((ing) => {
        const required = ingredientNeed(ing.id, start, days)
        const onHand = usableOnHand(ing.id, start)
        return { ingredient: ingredientRef(ing.id), required_qty: r3(required), on_hand_qty: r3(onHand), shortfall_qty: r3(Math.max(0, required - onHand)) }
      })
      .filter((r) => r.required_qty > 0)
      .sort((a, b) => b.shortfall_qty - a.shortfall_qty),
  }
}

export function forecastAccuracy(days: number): ForecastAccuracy {
  const rng = mulberry32(14_2026)
  const recent = db.state.days.slice(-days)
  const points = recent.map((d) => {
    const actual = d.units.reduce((s, u) => s + u, 0)
    return { date: d.date, actual, predicted: Math.round(actual * (1 + (rng() - 0.5) * 0.8)) }
  })
  const mape = points.reduce((s, p) => s + Math.abs(p.predicted - p.actual) / (p.actual || 1), 0) / (points.length || 1)
  return { model: 'xgboost-mock', mape: pct(mape), baseline_mape: pct(mape * 1.55), points }
}

// ---------- 9. Purchasing (DATA_MODEL §5) ----------
export function purchasing(horizon: number): PurchasingRecommendations {
  const start = addDays(db.state.today, 1)
  const rows: PurchaseRow[] = []
  for (const ing of ingredients) {
    const need = ingredientNeed(ing.id, start, horizon)
    if (need <= 0) continue
    const perDay = need / horizon
    const batches = fefo(ing.id)
      .filter((b) => b.expires_at >= start)
      .map((b) => ({ left: b.qty_remaining, expires: b.expires_at }))
    const usable = batches.reduce((s, b) => s + b.left, 0)

    // Simulate FEFO use day by day: what expires unused, and when stock drops below safety.
    let expiringBeforeUse = 0
    let firstShortDay: number | null = null
    for (let n = 0; n < horizon; n++) {
      const date = addDays(start, n)
      for (const b of batches) {
        if (b.expires < date && b.left > 0) {
          expiringBeforeUse += b.left
          b.left = 0
        }
      }
      let toUse = perDay
      for (const b of batches) {
        const take = Math.min(toUse, b.left)
        b.left -= take
        toUse -= take
      }
      const stock = batches.reduce((s, b) => s + b.left, 0)
      if (firstShortDay === null && stock < ing.safety_stock) firstShortDay = n
    }

    const raw = Math.max(0, need + ing.safety_stock - (usable - expiringBeforeUse))
    if (raw <= 0) continue
    const qty = Math.ceil(raw / ing.pack_size - 1e-9) * ing.pack_size
    const orderBy = firstShortDay === null ? null : addDays(start, firstShortDay - ing.lead_time_days)
    const fmt = (n: number) => (ing.unit === 'pcs' ? String(Math.round(n)) : String(Math.round(n * 10) / 10))
    const unit = { ar: { kg: 'كغ', l: 'لتر', pcs: 'قطعة' }[ing.unit], en: ing.unit }
    rows.push({
      ingredient: ingredientRef(ing.id),
      forecast_need: r3(need),
      on_hand_qty: r3(usable),
      expiring_before_use: r3(expiringBeforeUse),
      safety_stock: ing.safety_stock,
      recommended_qty: r3(qty),
      est_cost: round2(qty * ing.unit_cost),
      order_by_date: orderBy && orderBy < db.state.today ? db.state.today : orderBy,
      reason: {
        ar: `محتاجين ${fmt(need)} ${unit.ar} خلال ${horizon} أيام، والموجود ${fmt(usable)} ${unit.ar}${expiringBeforeUse > 0 ? ` (منها ${fmt(expiringBeforeUse)} رح تنتهي قبل الاستعمال)` : ''}، مع مخزون أمان ${fmt(ing.safety_stock)}.`,
        en: `Need ${fmt(need)} ${unit.en} over ${horizon} days, ${fmt(usable)} ${unit.en} on hand${expiringBeforeUse > 0 ? ` (${fmt(expiringBeforeUse)} expires before use)` : ''}, plus ${fmt(ing.safety_stock)} safety stock.`,
      },
    })
  }
  rows.sort((a, b) => (a.order_by_date ?? '9999').localeCompare(b.order_by_date ?? '9999') || b.est_cost - a.est_cost)
  return { horizon_days: horizon, rows, total_cost: round2(rows.reduce((s, r) => s + r.est_cost, 0)) }
}

// ---------- 11. What-if simulator (DATA_MODEL §8, percentages as fractions per the contract) ----------
const ASSUMPTIONS: LocalizedText[] = [
  { ar: 'كل يوم من آخر 28 يوم اعتبرناه عينة محتملة للطلب بنفس الاحتمال.', en: 'Each of the last 28 days is treated as an equally likely sample of demand.' },
  { ar: 'التحضير المعتاد بيتبع يوم الأسبوع (أكثر يوم الخميس والجمعة والسبت).', en: 'Usual prep follows the weekday (more on Thursday, Friday and Saturday).' },
  { ar: 'الأصناف اللي بتستعمل نفس العجينة أو المكوّن المحضّر بتتقاسم التحضير.', en: 'Items that share a dough or prepared base share its prep.' },
  { ar: 'اللي بيتحضر وما بينباع بينرمى آخر اليوم بتكلفة المكوّن المحضّر بس (مش الوصفة كاملة).', en: 'Prepared stock that does not sell is thrown away at the cost of the prepared base only, not the full recipe.' },
  { ar: 'الطلب اللي أكبر من التحضير بيضيع كمبيعات (ما في تحضير إضافي بنفس اليوم).', en: 'Demand above prep is lost sales (no extra prep during the day).' },
  { ar: 'تغيير الحصة بيغيّر تكلفة الطعام بنفس النسبة وما بيغيّر الطلب.', en: 'Portion changes scale food cost by the same percentage and do not change demand.' },
  { ar: 'هدر انتهاء الصلاحية للمطبخ كله، وكل 10% زيادة بمخزون الأمان بتزيده 5%.', en: 'Expiry waste is the whole kitchen\'s; every +10% safety stock adds 5% to it.' },
]

type SimItem = { index: number; usualPrep: number | null; price: number; foodCost: number; prepCost: number }

/** The prepared base an item is made from (dough, fresh pasta); items sharing it share prep. */
function prepGroup(item: (typeof menuItems)[number]): { key: string; cost: number } {
  const base = item.recipe.find((l) => ingredientById.get(l.ingredient.id)?.category === 'prepared')
  return base ? { key: `ing:${base.ingredient.id}`, cost: base.cost } : { key: `item:${item.id}`, cost: item.food_cost * 0.3 }
}

export function simulate(req: Partial<SimulateRequest>): SimulateResponse {
  const horizon = Number(req.horizon_days ?? 30)
  if (!Number.isFinite(horizon) || horizon < 7 || horizon > 90) {
    throw validation('horizon_days must be 7..90', 'الأفق لازم يكون بين 7 و90 يوم', 'Horizon must be 7 to 90 days', { field: 'horizon_days' })
  }
  const prep = Number(req.prep_change_pct ?? 0)
  const portion = Number(req.portion_change_pct ?? 0)
  const safety = Number(req.safety_stock_change_pct ?? 0)
  if (![prep, portion, safety].every(Number.isFinite) || prep < -0.9 || portion < -0.9) {
    throw validation('Invalid percentage', 'النسب مش صحيحة', 'Invalid percentages')
  }
  const itemId = req.menu_item_id ?? null
  const groups = new Map<string, SimItem[]>()
  menuItems.forEach((m, index) => {
    if (itemId === null ? !m.is_prepped : m.id !== itemId) return
    const g = prepGroup(m)
    const list = groups.get(g.key) ?? []
    list.push({ index, usualPrep: m.is_prepped ? m.usual_prep_qty : null, price: m.price, foodCost: m.food_cost, prepCost: g.cost })
    groups.set(g.key, list)
  })
  if (!groups.size) throw validation('Unknown menu item', 'الصنف مش موجود', 'Unknown menu item', { field: 'menu_item_id' })

  const sample = db.state.days.slice(-28)
  const expiryPerDay =
    wasteIn({ from: sample[0]?.date ?? db.state.today, to: addDays(db.state.today, -1) })
      .filter((w) => w.reason === 'expiration')
      .reduce((s, w) => s + w.cost, 0) / (sample.length || 1)

  const run = (prepChange: number, portionChange: number, safetyChange: number): SimMetrics => {
    let revenue = 0
    let food = 0
    let overWaste = 0
    let lost = 0
    let short = 0
    let cells = 0
    for (const day of sample) {
      const dow = DOW_FACTOR[day.dow] ?? 1
      for (const items of groups.values()) {
        const demand = items.map((it) => day.units[it.index] ?? 0)
        const totalDemand = demand.reduce((s, d) => s + d, 0)
        const totalPrep = items.reduce((s, it, i) => s + (it.usualPrep !== null ? it.usualPrep * dow : (demand[i] ?? 0)), 0) * (1 + prepChange)
        const soldShare = totalDemand ? Math.min(1, totalPrep / totalDemand) : 0
        items.forEach((it, i) => {
          const sold = (demand[i] ?? 0) * soldShare
          revenue += sold * it.price
          food += sold * it.foodCost * (1 + portionChange)
        })
        const leftover = Math.max(0, totalPrep - totalDemand)
        const avgPrepCost = totalDemand
          ? items.reduce((s, it, i) => s + it.prepCost * (demand[i] ?? 0), 0) / totalDemand
          : (items[0]?.prepCost ?? 0)
        overWaste += leftover * avgPrepCost
        lost += Math.max(0, totalDemand - totalPrep)
        if (totalDemand > totalPrep + 0.5) short++
        cells++
      }
    }
    const scale = horizon / (sample.length || 1)
    const expiry = expiryPerDay * horizon * (1 + 0.5 * safetyChange)
    const waste = overWaste * scale + expiry
    return {
      revenue: round2(revenue * scale),
      food_cost: round2(food * scale),
      waste_cost: round2(waste),
      profit: round2(revenue * scale - food * scale - waste),
      stockout_risk: pct(cells ? short / cells : 0),
      lost_sales_units: Math.round(lost * scale),
    }
  }

  const baseline = run(0, 0, 0)
  const scenario = run(prep, portion, safety)
  const delta: SimMetrics = {
    revenue: round2(scenario.revenue - baseline.revenue),
    food_cost: round2(scenario.food_cost - baseline.food_cost),
    waste_cost: round2(scenario.waste_cost - baseline.waste_cost),
    profit: round2(scenario.profit - baseline.profit),
    stockout_risk: pct(scenario.stockout_risk - baseline.stockout_risk),
    lost_sales_units: scenario.lost_sales_units - baseline.lost_sales_units,
  }
  const risk: Severity =
    scenario.stockout_risk > 0.25 || portion < -0.15 ? 'high' : scenario.stockout_risk > 0.1 || portion < -0.08 ? 'medium' : 'low'

  const notes: LocalizedText[] = []
  if (delta.stockout_risk > 0.01) {
    notes.push({
      ar: `خطر نفاد الكمية بيصير ${Math.round(scenario.stockout_risk * 100)}% من الأيام، يعني ممكن تخسر حوالي ${delta.lost_sales_units} طلب بالفترة.`,
      en: `Stock-out risk becomes ${Math.round(scenario.stockout_risk * 100)}% of days; you could miss about ${delta.lost_sales_units} orders in the period.`,
    })
  }
  if (prep > 0) notes.push({ ar: 'تحضير أكثر بيقلل النفاد بس بيزيد الهدر آخر اليوم.', en: 'More prep reduces stock-outs but adds end-of-day waste.' })
  if (portion < 0) notes.push({ ar: 'تصغير الحصة ممكن يأثر على رضا الزبائن. جرّبه على صنف واحد أول.', en: 'Smaller portions can hurt customer satisfaction. Try it on one item first.' })
  if (safety > 0) notes.push({ ar: 'مخزون أمان أعلى بيقلل النفاد بس بيزيد خطر انتهاء الصلاحية.', en: 'More safety stock reduces stock-outs but raises expiry risk.' })
  if (!notes.length) notes.push({ ar: 'ما في خطر واضح بهاي التغييرات.', en: 'No clear risk with these changes.' })

  return {
    horizon_days: horizon,
    baseline,
    scenario,
    delta,
    monthly_saving: round2((delta.profit * 30) / horizon),
    risk_level: risk,
    notes,
    assumptions: ASSUMPTIONS,
  }
}

/** Default `start` for forecast endpoints: tomorrow. */
export function forecastStart(value: string | null): string {
  const start = value ?? addDays(db.state.today, 1)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || daysBetween(db.state.today, start) > 30) {
    throw validation('Invalid start', 'تاريخ البداية مش صحيح', 'Invalid start date', { field: 'start' })
  }
  return start
}

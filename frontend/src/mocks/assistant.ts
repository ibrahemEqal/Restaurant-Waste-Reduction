/**
 * Mocks for Phase 3: the waste text parser, the IoT scale and the AI advisor.
 * The advisor never invents numbers: every figure comes from the same engine
 * functions that serve the analytics endpoints, and each answer lists its sources.
 */
import type {
  AdvisorConversation,
  AdvisorData,
  AdvisorResponse,
  AdvisorSource,
  Ingredient,
  IotAssign,
  IotReading,
  LocalizedText,
  Period,
  WasteEntry,
  WasteParseResult,
  WasteReason,
  WasteStage,
} from '@/api/types'
import { breakdown, createWaste, expiring, MockError, overview, validation } from './engine'
import { addDays, db, nowStamp, round2, type MockState } from './fixtures/history'
import { ingredientById, ingredientRef, ingredients } from './fixtures/seed'
import { consumption, demandForecast } from './intelligence'
import type { ProposedAdvisorSource } from '@/api/proposed'
import { findDoc } from './knowledge'
import { feedbackAnalytics, feedbackInsights } from './feedback'

type Lang = 'ar' | 'en'

// ---------------------------------------------------------------- parser

/** Folds Arabic spelling variants and digits so keyword matching is forgiving. */
function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ً-ْـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/٫/g, '.')
}

/** Extra spellings staff actually type, by ingredient key prefix of the English name. */
const ALIASES: Record<string, string[]> = {
  Mozzarella: ['موزريلا', 'موزاريلا', 'موتزاريلا', 'موزرلا', 'mozz'],
  'Pizza dough ball': ['عجينه بيتزا', 'عجين بيتزا', 'عجينات', 'عجينه', 'عجين', 'dough'],
  Arugula: ['جرجير', 'rocket'],
  'Fresh ravioli': ['رافيولي', 'ravioli'],
  'Tomato sauce': ['صلصه', 'صوص طماطم', 'صوص بندوره'],
  Tomatoes: ['بندوره', 'طماطم'],
  Mushrooms: ['فطر', 'مشروم', 'mushroom'],
  Lettuce: ['خس'],
  Labneh: ['لبنه'],
  Milk: ['حليب'],
}

function findIngredient(text: string): Ingredient | null {
  let best: { ing: Ingredient; len: number } | null = null
  for (const ing of ingredients) {
    const names = [ing.name.ar, ing.name.en, ...(ALIASES[ing.name.en] ?? [])].map(normalize)
    for (const n of names) {
      // Longest match wins, so "عجينة بيتزا" beats "عجينة".
      if (n.length >= 3 && text.includes(n) && (!best || n.length > best.len)) best = { ing, len: n.length }
      const first = n.split(' ')[0] ?? ''
      if (first.length >= 4 && text.includes(first) && (!best || first.length > best.len)) best = { ing, len: first.length }
    }
  }
  return best?.ing ?? null
}

const WORD_QTY: [RegExp, number][] = [
  [/(نص|نصف|half)\s*(كيلو|كغ|kg|kilo)/, 0.5],
  [/(ربع|quarter)\s*(كيلو|كغ|kg|kilo)/, 0.25],
  [/(كيلوين)/, 2],
  [/(نص|نصف|half)/, 0.5],
  [/(ربع|quarter)/, 0.25],
  [/(\bكيلو\b|\bkilo\b)/, 1],
]

function findQty(text: string): { qty: number; grams: boolean } | null {
  const num = text.match(/(\d+(?:\.\d+)?)\s*(غرام|غم|جرام|gram|grams|g\b)?/)
  if (num) {
    const grams = Boolean(num[2])
    return { qty: grams ? Number(num[1]) / 1000 : Number(num[1]), grams }
  }
  for (const [re, qty] of WORD_QTY) if (re.test(text)) return { qty, grams: false }
  if (/(حبه|حبتين|واحده|وحده|one)/.test(text)) return { qty: /حبتين/.test(text) ? 2 : 1, grams: false }
  return null
}

const REASON_WORDS: [WasteReason, RegExp][] = [
  ['spoilage', /(خربان|خربت|خرب|عفن|معفن|فاسد|spoil|rotten|mould|mold)/],
  ['expiration', /(منتهي|انتهت|انتهى|صلاحي|expire)/],
  ['customer_return', /(رجع|رجعها|رجعوه|الزبون|return|complain)/],
  ['portioning_error', /(حصه|حصص|portion)/],
  ['prep_error', /(وقع|وقعت|غلط|احترق|حرق|burn|dropp|mistake)/],
  ['overproduction', /(زايد|زياده|زيادة|فاض|ضل|بقي|leftover|extra|over)/],
]

const STAGE_WORDS: [WasteStage, RegExp][] = [
  ['storage', /(براد|ثلاجه|فريزر|مخزن|تخزين|fridge|storage|freezer)/],
  ['prep', /(تحضير|حضرنا|prep)/],
  ['cooking', /(فرن|طبخ|احترق|cook|oven|burn)/],
  ['service', /(صاله|الزبون|طاوله|service|table|customer)/],
]

export function parseWaste(body: { text?: unknown; lang?: unknown }): WasteParseResult {
  const raw = typeof body.text === 'string' ? body.text.trim() : ''
  if (!raw) throw validation('text is required', 'اكتب شو انرمى', 'Type what was thrown away', { field: 'text' })
  const text = normalize(raw)

  const ing = findIngredient(text)
  const q = findQty(text)
  const reason = REASON_WORDS.find(([, re]) => re.test(text))?.[0] ?? null
  // Spoilage and expiry happen in storage unless the text says otherwise.
  const stage = STAGE_WORDS.find(([, re]) => re.test(text))?.[0] ?? (reason === 'spoilage' || reason === 'expiration' ? 'storage' : null)
  const qty = q ? round2(q.qty) : null

  const draft = {
    ingredient: ing ? ingredientRef(ing.id) : null,
    qty,
    unit: ing?.unit ?? null,
    reason,
    stage,
    note: raw.length > 4 ? raw : null,
    estimated_cost: ing && qty !== null ? round2(qty * ing.unit_cost) : null,
  }
  const missing_fields = (['ingredient', 'qty', 'reason', 'stage'] as const).filter((k) => draft[k] === null)
  return { draft, confidence: round2((4 - missing_fields.length) / 4), missing_fields, parser: 'rules' }
}

// ---------------------------------------------------------------- IoT scale

type IotStore = { readings: IotReading[]; nextId: number }
const iotStores = new WeakMap<MockState, IotStore>()

/** Readings live with the current state, so a demo reset clears them too. */
function iot(): IotStore {
  let store = iotStores.get(db.state)
  if (!store) {
    store = { readings: [], nextId: 1 }
    iotStores.set(db.state, store)
  }
  return store
}

export function iotReadings(status: string | null): IotReading[] {
  return iot()
    .readings.filter((r) => !status || r.status === status)
    .sort((a, b) => b.id - a.id)
}

export function simulateReading(weight?: unknown): IotReading {
  const store = iot()
  const w = Number(weight)
  const weight_kg = Number.isFinite(w) && w > 0 ? round2(w) : Math.round((0.3 + Math.random() * 2.2) * 200) / 200
  const reading: IotReading = { id: store.nextId++, device_id: 'scale-kitchen-01', weight_kg, measured_at: nowStamp(), status: 'pending' }
  store.readings.push(reading)
  return reading
}

function pendingReading(id: number): IotReading {
  const reading = iot().readings.find((r) => r.id === id)
  if (!reading) throw new MockError(404, { error: { code: 'not_found', message: `Reading ${id} not found` } })
  if (reading.status !== 'pending') {
    throw new MockError(409, {
      error: { code: 'conflict', message: 'Reading already handled', message_localized: { ar: 'هاي القراءة انسجلت أو انلغت قبل', en: 'This reading was already handled' } },
    })
  }
  return reading
}

export function assignReading(id: number, body: Partial<IotAssign>): WasteEntry {
  const reading = pendingReading(id)
  const ing = ingredientById.get(Number(body.ingredient_id))
  if (ing?.unit === 'pcs' && !(Number(body.qty_override) > 0)) {
    throw validation('qty_override required for pcs', 'هاي المادة بالحبة: اكتب العدد', 'This ingredient is counted in pieces: enter the count', { field: 'qty_override' })
  }
  const qty = ing?.unit === 'pcs' ? Number(body.qty_override) : Number(body.qty_override) > 0 ? Number(body.qty_override) : reading.weight_kg
  const entry = createWaste({ ingredient_id: body.ingredient_id, qty, reason: body.reason, stage: body.stage, note: body.note, source: 'iot' })
  reading.status = 'assigned'
  return entry
}

export function discardReading(id: number): IotReading {
  const reading = pendingReading(id)
  reading.status = 'discarded'
  return reading
}

// ---------------------------------------------------------------- advisor

const STARTERS: Record<Lang, string[]> = {
  ar: ['ليش خسرنا مصاري أكثر هالأسبوع؟', 'شو لازم أحضّر بكرة؟', 'شو المواد اللي رح تنتهي قريب؟', 'وين في فرق بين الاستهلاك والوصفات؟', 'كيف لازم نخزّن الموزريلا؟'],
  en: ['Why did we lose more money this week?', 'What should I prep tomorrow?', 'What stock expires soon?', 'Where does usage differ from the recipes?', 'How should we store mozzarella?'],
}

type Conversation = AdvisorConversation & { lang: Lang }
const conversations = new WeakMap<MockState, { list: Map<number, Conversation>; nextId: number }>()

function convStore() {
  let store = conversations.get(db.state)
  if (!store) {
    store = { list: new Map(), nextId: 1 }
    conversations.set(db.state, store)
  }
  return store
}

export function advisorSuggestions(lang: string | null): { questions: string[] } {
  return { questions: STARTERS[lang === 'en' ? 'en' : 'ar'] }
}

export function getConversation(id: number): AdvisorConversation {
  const conv = convStore().list.get(id)
  if (!conv) throw new MockError(404, { error: { code: 'not_found', message: `Conversation ${id} not found` } })
  return { id: conv.id, messages: conv.messages }
}

const money = (v: number, lang: Lang) => `${new Intl.NumberFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en', { maximumFractionDigits: 0 }).format(v)} ₪`
const pct = (v: number) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`
const loc = (t: LocalizedText, lang: Lang) => t[lang]

type Answer = Omit<AdvisorResponse, 'conversation_id'>

function lastWeek(): { now: Period; before: Period } {
  const to = addDays(db.state.today, -1)
  return { now: { from: addDays(to, -6), to }, before: { from: addDays(to, -13), to: addDays(to, -7) } }
}

function whyLostMore(lang: Lang): Answer {
  const { now, before } = lastWeek()
  const kpi = overview(now).kpis.waste_cost
  const thisWeek = breakdown(now, 'ingredient').rows
  const prevByKey = new Map(breakdown(before, 'ingredient').rows.map((r) => [r.key, r.cost]))
  const rows = thisWeek.slice(0, 5).map((r) => ({ ingredient: loc(r.label, lang), this_week: round2(r.cost), last_week: round2(prevByKey.get(r.key) ?? 0) }))
  const top = rows[0]
  if (!top) return fallback(lang)
  const unexplained = consumption(now).rows.sort((a, b) => b.unexplained_cost - a.unexplained_cost)[0]
  const delta = kpi.delta_pct ?? 0

  const answer =
    lang === 'ar'
      ? [
          `**الهدر آخر 7 أيام ${money(kpi.value, lang)}** مقابل ${money(kpi.previous ?? 0, lang)} الأسبوع اللي قبله (${pct(delta)}).`,
          '',
          `- أكبر مادة: **${top.ingredient}** بـ ${money(top.this_week, lang)} (كانت ${money(top.last_week, lang)}).`,
          unexplained ? `- وكمان في فرق غير مفسَّر بـ**${loc(unexplained.ingredient.name, lang)}** قيمته ${money(unexplained.unexplained_cost, lang)}: استهلاك أعلى من الوصفات وما في هدر مسجّل يغطيه.` : '',
          '',
          `**السبب المرجّح:** حصص أكبر من الوصفة وقت الضغط، خصوصاً مساء الخميس. هاد مرجّح مش مؤكد: راجع الوزن على أول 10 بيتزا.`,
        ]
      : [
          `**Waste in the last 7 days was ${money(kpi.value, lang)}** vs ${money(kpi.previous ?? 0, lang)} the week before (${pct(delta)}).`,
          '',
          `- Biggest item: **${top.ingredient}** at ${money(top.this_week, lang)} (was ${money(top.last_week, lang)}).`,
          unexplained ? `- There is also unexplained variance in **${loc(unexplained.ingredient.name, lang)}** worth ${money(unexplained.unexplained_cost, lang)}: usage above the recipes with no logged waste to cover it.` : '',
          '',
          `**Likely cause:** bigger portions than the recipe at rush time, especially Thursday evening. This is likely, not certain: check the weight on the first 10 pizzas.`,
        ]
  return {
    answer: answer.filter((l, i, all) => l !== '' || all[i - 1] !== '').join('\n'),
    sources: [
      { kind: 'metric', label: { ar: 'تكلفة الهدر', en: 'Waste cost' }, period: now },
      {
        kind: 'query',
        label: { ar: 'الهدر حسب المادة', en: 'Waste by ingredient' },
        period: now,
        sql: "SELECT i.name_en, SUM(w.cost) AS cost FROM waste_entries w JOIN ingredients i ON i.id = w.ingredient_id WHERE w.logged_at::date BETWEEN :from AND :to GROUP BY 1 ORDER BY cost DESC LIMIT 5",
      },
      { kind: 'metric', label: { ar: 'الاستهلاك مقابل الوصفات', en: 'Consumption vs recipes' }, period: now },
    ],
    data: {
      kind: 'bar',
      title: { ar: 'أكبر 5 مواد بالهدر', en: 'Top 5 wasted ingredients' },
      columns: [
        { key: 'ingredient', label: { ar: 'المادة', en: 'Ingredient' }, unit: null },
        { key: 'this_week', label: { ar: 'هالأسبوع', en: 'This week' }, unit: '₪' },
        { key: 'last_week', label: { ar: 'الأسبوع الماضي', en: 'Last week' }, unit: '₪' },
      ],
      rows,
    },
    suggested_questions: lang === 'ar' ? ['شو لازم أحضّر بكرة؟', 'كم بنوفّر إذا قلّلنا التحضير 15%؟'] : ['What should I prep tomorrow?', 'How much do we save with 15% less prep?'],
  }
}

function prepTomorrow(lang: Lang): Answer {
  const day = addDays(db.state.today, 1)
  const rows = demandForecast(day, 1)
    .rows.filter((r) => r.prep_suggestion !== null)
    .sort((a, b) => b.predicted_qty - a.predicted_qty)
    .slice(0, 8)
  const suggested = rows.reduce((s, r) => s + (r.prep_suggestion ?? 0), 0)
  const usual = rows.reduce((s, r) => s + (r.usual_prep_qty ?? 0), 0)
  const answer =
    lang === 'ar'
      ? `للأصناف المحضّرة بكرة، النموذج بيقترح **${suggested} حصة** بدل ${usual} المعتاد (${pct(usual ? suggested / usual - 1 : 0)}).\n\nالأرقام تقدير بمدى ثقة، فخلي احتياط بسيط للأصناف الأكثر طلباً. التفاصيل بالجدول تحت.`
      : `For prepped items tomorrow, the model suggests **${suggested} portions** instead of the usual ${usual} (${pct(usual ? suggested / usual - 1 : 0)}).\n\nThese are estimates with a range, so keep a small buffer for the best sellers. Details in the table below.`
  return {
    answer,
    sources: [{ kind: 'forecast', label: { ar: 'تنبؤ الطلب', en: 'Demand forecast' }, period: { from: day, to: day } }],
    data: {
      kind: 'table',
      title: { ar: 'التحضير المقترح لبكرة', en: 'Suggested prep for tomorrow' },
      columns: [
        { key: 'item', label: { ar: 'الصنف', en: 'Item' }, unit: null },
        { key: 'predicted', label: { ar: 'المتوقع', en: 'Expected' }, unit: null },
        { key: 'usual', label: { ar: 'المعتاد', en: 'Usual' }, unit: null },
        { key: 'suggested', label: { ar: 'المقترح', en: 'Suggested' }, unit: null },
      ],
      rows: rows.map((r) => ({ item: loc(r.menu_item.name, lang), predicted: Math.round(r.predicted_qty), usual: r.usual_prep_qty ?? 0, suggested: r.prep_suggestion ?? 0 })),
    },
    suggested_questions: lang === 'ar' ? ['شو المواد اللي رح تنتهي قريب؟', 'ليش خسرنا مصاري أكثر هالأسبوع؟'] : ['What stock expires soon?', 'Why did we lose more money this week?'],
  }
}

function expiringSoon(lang: Lang): Answer {
  const items = expiring(3)
  const value = items.reduce((s, e) => s + e.value, 0)
  const first = items[0]
  const answer =
    !first
      ? lang === 'ar'
        ? 'ما في مواد رح تنتهي خلال 3 أيام.'
        : 'Nothing expires in the next 3 days.'
      : lang === 'ar'
        ? `في **${items.length} دفعات** رح تنتهي خلال 3 أيام، قيمتها ${money(value, lang)}.\n\n- الأولوية: **${loc(first.ingredient.name, lang)}**. ${loc(first.suggestion, lang)}`
        : `**${items.length} batches** expire within 3 days, worth ${money(value, lang)}.\n\n- First priority: **${loc(first.ingredient.name, lang)}**. ${loc(first.suggestion, lang)}`
  return {
    answer,
    sources: [{ kind: 'metric', label: { ar: 'دفعات قربت تنتهي', en: 'Expiring batches' }, period: { from: db.state.today, to: addDays(db.state.today, 3) } }],
    data: items.length
      ? {
          kind: 'table',
          title: { ar: 'بينتهي خلال 3 أيام', en: 'Expiring within 3 days' },
          columns: [
            { key: 'ingredient', label: { ar: 'المادة', en: 'Ingredient' }, unit: null },
            { key: 'qty', label: { ar: 'الكمية', en: 'Quantity' }, unit: null },
            { key: 'days', label: { ar: 'باقي (أيام)', en: 'Days left' }, unit: null },
            { key: 'value', label: { ar: 'القيمة', en: 'Value' }, unit: '₪' },
          ],
          rows: items.map((e) => ({ ingredient: loc(e.ingredient.name, lang), qty: `${e.batch.qty_remaining} ${e.ingredient.unit}`, days: e.batch.days_to_expiry, value: round2(e.value) })),
        }
      : null,
    suggested_questions: lang === 'ar' ? ['شو لازم أحضّر بكرة؟'] : ['What should I prep tomorrow?'],
  }
}

function varianceAnswer(lang: Lang): Answer {
  const to = addDays(db.state.today, -1)
  const p = { from: addDays(to, -29), to }
  const rows = consumption(p)
    .rows.filter((r) => r.unexplained_cost > 0)
    .sort((a, b) => b.unexplained_cost - a.unexplained_cost)
    .slice(0, 5)
  const top = rows[0]
  if (!top) return fallback(lang)
  const total = rows.reduce((s, r) => s + r.unexplained_cost, 0)
  const answer =
    lang === 'ar'
      ? `آخر 30 يوم في فرق غير مفسَّر بقيمة **${money(total, lang)}** بأكبر 5 مواد. الأكبر **${loc(top.ingredient.name, lang)}** (${pct(top.variance_pct ?? 0)} عن الوصفات).\n\nالفرق ممكن يكون هدر مش مسجّل، أو حصص أكبر، أو غلط بالجرد، أو وصفة مش دقيقة. هاي أسباب مرجّحة مش مؤكدة.`
      : `In the last 30 days the top 5 ingredients have **${money(total, lang)}** of unexplained variance. The largest is **${loc(top.ingredient.name, lang)}** (${pct(top.variance_pct ?? 0)} vs the recipes).\n\nA gap can be unlogged waste, bigger portions, counting errors or an inaccurate recipe. These are likely causes, not certainties.`
  return {
    answer,
    sources: [
      {
        kind: 'query',
        label: { ar: 'الاستهلاك المتوقع مقابل الفعلي', en: 'Expected vs actual usage' },
        period: p,
        sql: 'SELECT ingredient_id, expected_qty, actual_qty, recorded_waste_qty, unexplained_cost FROM v_consumption WHERE day BETWEEN :from AND :to ORDER BY unexplained_cost DESC LIMIT 5',
      },
    ],
    data: {
      kind: 'bar',
      title: { ar: 'الفرق غير المفسَّر', en: 'Unexplained variance' },
      columns: [
        { key: 'ingredient', label: { ar: 'المادة', en: 'Ingredient' }, unit: null },
        { key: 'unexplained', label: { ar: 'غير مفسَّر', en: 'Unexplained' }, unit: '₪' },
      ],
      rows: rows.map((r) => ({ ingredient: loc(r.ingredient.name, lang), unexplained: round2(r.unexplained_cost) })),
    },
    suggested_questions: lang === 'ar' ? ['ليش خسرنا مصاري أكثر هالأسبوع؟'] : ['Why did we lose more money this week?'],
  }
}

function savingsAnswer(lang: Lang): Answer {
  const recs = db.state.recommendations
  const realized = recs.filter((r) => r.result).reduce((s, r) => s + (r.result?.actual_monthly_saving ?? 0), 0)
  const estimated = recs.filter((r) => r.status !== 'rejected' && !r.result).reduce((s, r) => s + r.expected_monthly_saving, 0)
  const answer =
    lang === 'ar'
      ? `**توفير فعلي مقاس: ${money(realized, lang)} بالشهر.** وفي توفير متوقع ${money(estimated, lang)} بالشهر من توصيات لسا ما انقاست.\n\nالمتوقع تقدير، والفعلي بس من نتائج قسناها (14 يوم قبل و14 يوم بعد).`
      : `**Measured (realized) saving: ${money(realized, lang)} per month.** Another ${money(estimated, lang)} per month is expected from recommendations not yet measured.\n\nExpected is an estimate; realized counts only measured results (14 days before vs 14 days after).`
  return {
    answer,
    sources: [{ kind: 'metric', label: { ar: 'التوصيات ونتائجها', en: 'Recommendations and results' }, period: null }],
    data: null,
    suggested_questions: lang === 'ar' ? ['ليش خسرنا مصاري أكثر هالأسبوع؟', 'شو لازم أحضّر بكرة؟'] : ['Why did we lose more money this week?', 'What should I prep tomorrow?'],
  }
}

/** Answers "how do we…" questions from the knowledge base and cites the page (proposed `document` source). */
function procedureAnswer(lang: Lang, text: string): Answer | null {
  const doc = findDoc(text)
  if (!doc) return null
  const steps = doc.body[lang]
    .split('\n')
    .filter((line) => line.startsWith('- '))
    .slice(0, 4)
  const source: ProposedAdvisorSource = { kind: 'document', label: doc.title, period: null, doc_id: doc.id }
  return {
    answer:
      lang === 'ar'
        ? `حسب إجراء المطعم **${doc.title.ar}**:\n\n${steps.join('\n')}\n\nالإجراء الكامل بقاعدة المعرفة.`
        : `From the restaurant's procedure **${doc.title.en}**:\n\n${steps.join('\n')}\n\nThe full procedure is in the knowledge base.`,
    // `document` is a proposed source kind (STATUS → Requests for BE); the contract type does not list it yet.
    sources: [source as unknown as AdvisorSource],
    data: null,
    suggested_questions: lang === 'ar' ? ['شو المواد اللي رح تنتهي قريب؟', 'شو لازم أحضّر بكرة؟'] : ['What stock expires soon?', 'What should I prep tomorrow?'],
  }
}

const PROCEDURE = /(خزن|تخزين|نخزن|احفظ|نحفظ|اجراء|استلام|نستلم|تبرع|سلامه|store|storage|keep|sop|procedure|fefo|receiv|donat|safety|how should|how do)/

function fallback(lang: Lang): Answer {
  return {
    answer:
      lang === 'ar'
        ? 'بقدر أجاوب عن الهدر والتكلفة، والاستهلاك مقابل الوصفات، والتحضير المقترح، والمواد اللي رح تنتهي، والتوفير. جرّب واحد من الأسئلة تحت.'
        : 'I can answer about waste and cost, usage vs recipes, suggested prep, expiring stock and savings. Try one of the questions below.',
    sources: [],
    data: null,
    suggested_questions: STARTERS[lang],
  }
}

/** Customer ratings: numbers from feedback analytics, advice from the insights (FE-9.4). */
function feedbackAnswer(lang: Lang): Answer {
  const p = { from: addDays(db.state.today, -30), to: addDays(db.state.today, -1) }
  const a = feedbackAnalytics(p)
  const top = feedbackInsights(p).insights.filter((i) => i.kind !== 'keep').slice(0, 2)
  const worst = a.dishes.slice(0, 5)
  const n = (v: number | null) => (v === null ? '—' : v.toFixed(1))
  const lines = top.map((i) => `- **${i.title[lang]}** (${lang === 'ar' ? `${i.evidence.comment_count} تعليق` : `${i.evidence.comment_count} comments`}): ${i.advice[lang]}`)
  const answer =
    lang === 'ar'
      ? `**معدل التقييم آخر 30 يوم: ${n(a.summary.avg_rating)} من 5** (${a.summary.count} تقييم، قبلها ${n(a.summary.previous_avg_rating)}).\n\nأهم اللي لازم ينصلح:\n${lines.join('\n')}\n\nالأسباب "مرجّحة" من التعليقات، مش مؤكدة.`
      : `**Average rating, last 30 days: ${n(a.summary.avg_rating)} of 5** (${a.summary.count} ratings, ${n(a.summary.previous_avg_rating)} before).\n\nWhat to fix first:\n${lines.join('\n')}\n\nCauses are "likely", read from the comments, not certain.`
  return {
    answer,
    sources: [{ kind: 'metric', label: { ar: 'تقييمات الزباين', en: 'Customer ratings' }, period: p, sql: 'SELECT menu_item_id, AVG(rating), COUNT(*) FROM feedback WHERE created_at BETWEEN :from AND :to GROUP BY 1' }],
    data: {
      kind: 'table',
      title: { ar: 'الأصناف الأقل تقييماً', en: 'Lowest rated dishes' },
      columns: [
        { key: 'dish', label: { ar: 'الصنف', en: 'Dish' }, unit: null },
        { key: 'rating', label: { ar: 'المعدل', en: 'Average' }, unit: null },
        { key: 'count', label: { ar: 'عدد التقييمات', en: 'Ratings' }, unit: null },
      ],
      rows: worst.map((d) => ({ dish: d.menu_item.name[lang], rating: d.avg_rating, count: d.count })),
    },
    suggested_questions: lang === 'ar' ? ['شو لازم أحضّر بكرة؟', 'ليش خسرنا مصاري أكثر هالأسبوع؟'] : ['What should I prep tomorrow?', 'Why did we lose more money this week?'],
  }
}

const INTENTS: [RegExp, (lang: Lang) => Answer][] = [
  [/(تقييم|تقيم|زباين|زبائن|ريفيو|رأي|feedback|rating|review|customer)/, feedbackAnswer],
  [/(حضر|تحضير|بكره|بكرا|prep|tomorrow|forecast|تنبؤ)/, prepTomorrow],
  [/(ينتهي|تنتهي|منتهي|صلاحي|expir)/, expiringSoon],
  [/(فرق|وصفات|استهلاك|غير مفسر|variance|recipe|usage|unexplained)/, varianceAnswer],
  [/(وفر|توفير|saving|save|نتيج)/, savingsAnswer],
  [/(خسر|هدر|مصاري|ليش|كلف|waste|lose|lost|money|cost|why)/, whyLostMore],
]

export function advisorChat(body: { message?: unknown; lang?: unknown; conversation_id?: unknown }): AdvisorResponse {
  const message = typeof body.message === 'string' ? body.message.trim() : ''
  if (!message) throw validation('message is required', 'اكتب سؤالك', 'Type your question', { field: 'message' })
  const lang: Lang = body.lang === 'en' ? 'en' : 'ar'
  const text = normalize(message)
  const answer = (PROCEDURE.test(text) ? procedureAnswer(lang, text) : null) ?? (INTENTS.find(([re]) => re.test(text))?.[1] ?? fallback)(lang)

  const store = convStore()
  const id = Number(body.conversation_id)
  let conv = store.list.get(id)
  if (!conv) {
    conv = { id: store.nextId++, lang, messages: [] }
    store.list.set(conv.id, conv)
  }
  const data: AdvisorData = answer.data
  conv.messages.push({ role: 'user', content: message, created_at: nowStamp() })
  conv.messages.push({ role: 'assistant', content: answer.answer, sources: answer.sources, data, created_at: nowStamp() })
  return { conversation_id: conv.id, ...answer }
}


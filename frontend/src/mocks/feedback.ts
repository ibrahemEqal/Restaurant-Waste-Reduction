/**
 * Mocks for the Phase 9 customer feedback endpoints FE proposed to BE (src/api/proposed.ts).
 * 90 days of synthetic ratings, with planted stories:
 *   F1 portion: the busiest pasta gets "portion too big" comments.
 *   F2 temperature: the busiest pizza arrives cold in the last 14 days, so its rating drops.
 *   F3 star: the busiest manakish is loved.
 *   F4 wait: weekend evenings bring "waited too long" comments on any dish.
 * Sentiment and topics come from a keyword classifier here; live, the model sets them.
 */
import type { Feedback, FeedbackAnalytics, FeedbackCreate, FeedbackDish, FeedbackInsight, FeedbackInsights, FeedbackSource, FeedbackTopic, Sentiment } from '@/api/proposed'
import type { LocalizedText, MenuItem, Paginated, Period } from '@/api/types'
import { inPeriod, validation, wasteIn } from './engine'
import { addDays, daysBetween, db, FOOD_CATEGORIES, mulberry32, nowStamp, round2, stamp, weekdayOf, type MockState } from './fixtures/history'
import { menuItems, weekdayDemand } from './fixtures/seed'

export const TOPICS: FeedbackTopic[] = ['taste', 'portion', 'temperature', 'price', 'wait', 'service', 'cleanliness']

// ---------------------------------------------------------------- comment bank

type Line = { text: string; topics: FeedbackTopic[]; sentiment: Sentiment }
const L = (text: string, topics: FeedbackTopic[], sentiment: Sentiment): Line => ({ text, topics, sentiment })

const PRAISE: Line[] = [
  L('طيب كتير، رح نرجع', ['taste'], 'positive'),
  L('الطعم ممتاز والأكل طازة', ['taste'], 'positive'),
  L('الخدمة لطيفة وسريعة', ['service'], 'positive'),
  L('سعره منيح على الكمية', ['price'], 'positive'),
  L('المكان نظيف ومرتب', ['cleanliness'], 'positive'),
  L('Delicious, will come back', ['taste'], 'positive'),
  L('Great value for the price', ['price'], 'positive'),
]
const MEH: Line[] = [
  L('منيح بس مش أكثر', ['taste'], 'neutral'),
  L('الطعم عادي، كنت متوقع أطيب', ['taste'], 'neutral'),
  L('شوي غالي', ['price'], 'negative'),
  L('A bit salty', ['taste'], 'negative'),
]
const PORTION: Line[] = [
  L('الحصة كبيرة كتير وما قدرت أخلصها', ['portion'], 'negative'),
  L('كمية كبيرة، ضل نصها بالصحن', ['portion'], 'negative'),
  L('ياريت في نص حصة، كبيرة علي', ['portion'], 'negative'),
  L('Portion is too big, left half of it', ['portion'], 'negative'),
]
const COLD: Line[] = [
  L('البيتزا وصلت باردة', ['temperature'], 'negative'),
  L('مش سخنة كفاية لما وصلت', ['temperature'], 'negative'),
  L('الجبنة كانت باردة ومتماسكة', ['temperature', 'taste'], 'negative'),
  L('Arrived cold', ['temperature'], 'negative'),
]
const STAR: Line[] = [
  L('أطيب منقوشة بالبلد', ['taste'], 'positive'),
  L('العجينة خفيفة والزعتر طازة، ممتازة', ['taste'], 'positive'),
  L('Best manakish in town', ['taste'], 'positive'),
]
const WAIT: Line[] = [
  L('استنينا كتير على الطلب', ['wait'], 'negative'),
  L('الطلب تأخر أكثر من نص ساعة', ['wait'], 'negative'),
  L('زحمة والانتظار طويل يوم الجمعة', ['wait'], 'negative'),
  L('Waited too long for our order', ['wait'], 'negative'),
]

// ---------------------------------------------------------------- generation

type Store = { items: Feedback[]; nextId: number }
const stores = new WeakMap<MockState, Store>()

const foodItems = () => menuItems.filter((m) => m.is_active && FOOD_CATEGORIES.has(m.category))
const busiest = (category: MenuItem['category']) =>
  foodItems()
    .filter((m) => m.category === category)
    .sort((a, b) => weekdayDemand(b) - weekdayDemand(a))[0]

const sentimentOf = (rating: number): Sentiment => (rating >= 4 ? 'positive' : rating === 3 ? 'neutral' : 'negative')
const pick = <T,>(rng: () => number, list: T[]): T => list[Math.floor(rng() * list.length)] as T
const clampRating = (r: number) => Math.min(5, Math.max(1, Math.round(r)))

function generate(state: MockState): Feedback[] {
  const rng = mulberry32(9_2026)
  const portionDish = busiest('pasta')
  const coldDish = busiest('pizza')
  const starDish = busiest('manakish')
  const coldFrom = addDays(state.today, -14)
  const out: Feedback[] = []
  const index = new Map(menuItems.map((m, i) => [m.id, i]))
  const foods = foodItems()

  for (const day of state.days) {
    for (const item of foods) {
      const sold = day.units[index.get(item.id) ?? -1] ?? 0
      // About 1 rating for every 12 plates.
      let n = 0
      for (let k = 0; k < sold; k++) if (rng() < 0.08) n++
      for (let k = 0; k < n; k++) {
        const hour = 11 + Math.floor(rng() * 11)
        const weekendEvening = (day.dow === 4 || day.dow === 5) && hour >= 19
        // Dish quality: most dishes sit around 4.2 stars.
        let rating = 4.2 + (rng() - 0.5) * 2
        let line: Line | null = rng() < 0.55 ? (rating >= 4 ? pick(rng, PRAISE) : pick(rng, MEH)) : null

        if (item.id === portionDish?.id && rng() < 0.4) {
          rating = 3 + (rng() < 0.3 ? -1 : 0)
          line = pick(rng, PORTION)
        } else if (item.id === coldDish?.id && day.date >= coldFrom && rng() < 0.65) {
          rating = 2 + (rng() < 0.4 ? 1 : 0)
          line = pick(rng, COLD)
        } else if (item.id === starDish?.id) {
          rating = rng() < 0.85 ? 5 : 4
          line = rng() < 0.6 ? pick(rng, STAR) : line
        } else if (weekendEvening && rng() < 0.3) {
          rating = 3 + (rng() < 0.5 ? -1 : 0)
          line = pick(rng, WAIT)
        }
        const r = clampRating(rating)
        if (line && line.sentiment === 'positive' && r < 4) line = null
        out.push({
          id: 0,
          menu_item: { id: item.id, name: item.name },
          rating: r,
          comment: line?.text ?? null,
          sentiment: line?.sentiment ?? sentimentOf(r),
          topics: line?.topics ?? [],
          source: rng() < 0.7 ? 'qr' : 'app',
          created_at: stamp(day.date, hour, Math.floor(rng() * 60)),
        })
      }
    }
  }
  out.sort((a, b) => a.created_at.localeCompare(b.created_at))
  out.forEach((f, i) => (f.id = i + 1))
  return out
}

function store(): Store {
  let s = stores.get(db.state)
  if (!s) {
    const items = generate(db.state)
    s = { items, nextId: items.length + 1 }
    stores.set(db.state, s)
  }
  return s
}

const day = (f: Feedback) => f.created_at.slice(0, 10)
const inP = (p: Period) => store().items.filter((f) => inPeriod(day(f), p))
const avg = (list: Feedback[]) => (list.length ? round2(list.reduce((s, f) => s + f.rating, 0) / list.length) : null)
const pct = (n: number, d: number) => (d ? round2(n / d) : 0)

function previousOf(p: Period): Period {
  const len = daysBetween(p.from, p.to) + 1
  return { from: addDays(p.from, -len), to: addDays(p.from, -1) }
}

// ---------------------------------------------------------------- classifier (mock)

const KEYWORDS: [FeedbackTopic, RegExp][] = [
  ['temperature', /(بارد|برد|سخن|cold|warm|hot)/i],
  ['portion', /(حصة|حصه|كمية|كميه|كبير|صغير|portion|big|small|size)/i],
  ['price', /(غالي|سعر|رخيص|price|expensive|cheap|value)/i],
  ['wait', /(استني|انتظار|تأخر|تاخر|بطيء|wait|slow|late)/i],
  ['service', /(خدمة|خدمه|موظف|ويتر|service|staff|waiter|rude)/i],
  ['cleanliness', /(نظيف|نظافة|وسخ|clean|dirty)/i],
  ['taste', /(طعم|طيب|زاكي|مالح|ماسخ|taste|tasty|delicious|salty|bland)/i],
]
const NEGATIVE = /(بارد|غالي|تأخر|وسخ|مالح|ماسخ|سيء|مش منيح|كبيرة كتير|cold|expensive|slow|dirty|salty|bland|bad|too big|rude)/i

function classify(comment: string | null, rating: number): { sentiment: Sentiment; topics: FeedbackTopic[] } {
  const base = sentimentOf(rating)
  if (!comment) return { sentiment: base, topics: [] }
  const topics = KEYWORDS.filter(([, re]) => re.test(comment)).map(([t]) => t)
  const sentiment: Sentiment = NEGATIVE.test(comment) && rating <= 4 ? 'negative' : base
  return { sentiment, topics }
}

// ---------------------------------------------------------------- endpoints

export function createFeedback(body: Partial<FeedbackCreate>): Feedback {
  const item = foodItems().find((m) => m.id === Number(body.menu_item_id))
  if (!item) throw validation('menu_item_id not found', 'اختار صنف من المنيو.', 'Pick a dish from the menu.', { field: 'menu_item_id' })
  const rating = Number(body.rating)
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw validation('rating must be 1–5', 'اختار من نجمة لـ5 نجوم.', 'Pick 1 to 5 stars.', { field: 'rating' })
  const comment = typeof body.comment === 'string' && body.comment.trim() ? body.comment.trim() : null
  if (comment && comment.length > 500) throw validation('comment too long', 'التعليق أطول من 500 حرف.', 'The comment is longer than 500 characters.', { field: 'comment' })
  const source: FeedbackSource = body.source === 'qr' || body.source === 'import' ? body.source : 'app'
  const s = store()
  const fb: Feedback = { id: s.nextId++, menu_item: { id: item.id, name: item.name }, rating, comment, ...classify(comment, rating), source, created_at: nowStamp() }
  s.items.push(fb)
  return fb
}

export function listFeedback(params: URLSearchParams): Paginated<Feedback> {
  const p: Period = { from: params.get('from') ?? addDays(db.state.today, -30), to: params.get('to') ?? db.state.today }
  const item = params.get('menu_item_id')
  const sentiment = params.get('sentiment')
  const topic = params.get('topic')
  const limit = Math.min(100, Math.max(1, Number(params.get('limit') ?? 20) || 20))
  const offset = Math.max(0, Number(params.get('offset') ?? 0) || 0)
  const rows = inP(p)
    .filter((f) => (item ? f.menu_item.id === Number(item) : true))
    .filter((f) => (sentiment ? f.sentiment === sentiment : true))
    .filter((f) => (topic ? f.topics.includes(topic as FeedbackTopic) : true))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
  return { items: rows.slice(offset, offset + limit), total: rows.length }
}

const MIN_RATINGS = 5

function dishStats(now: Feedback[], before: Feedback[]): FeedbackDish[] {
  const byDish = new Map<number, Feedback[]>()
  for (const f of now) byDish.set(f.menu_item.id, [...(byDish.get(f.menu_item.id) ?? []), f])
  const rows: FeedbackDish[] = []
  for (const [id, list] of byDish) {
    if (list.length < MIN_RATINGS) continue
    const item = menuItems.find((m) => m.id === id)
    if (!item) continue
    const negatives = list.filter((f) => f.sentiment === 'negative')
    const topicCount = new Map<FeedbackTopic, number>()
    for (const f of negatives) for (const t of f.topics) topicCount.set(t, (topicCount.get(t) ?? 0) + 1)
    rows.push({
      menu_item: { id, name: item.name },
      category: item.category,
      avg_rating: avg(list) ?? 0,
      previous_avg_rating: avg(before.filter((f) => f.menu_item.id === id)),
      count: list.length,
      negative_pct: pct(negatives.length, list.length),
      top_complaints: [...topicCount.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t).slice(0, 3),
    })
  }
  return rows.sort((a, b) => a.avg_rating - b.avg_rating)
}

export function feedbackAnalytics(p: Period): FeedbackAnalytics {
  const prev = previousOf(p)
  const now = inP(p)
  const before = inP(prev)
  const trend: FeedbackAnalytics['trend'] = []
  for (let start = p.from; start <= p.to; start = addDays(start, 7)) {
    const end = addDays(start, 6) < p.to ? addDays(start, 6) : p.to
    const week = now.filter((f) => day(f) >= start && day(f) <= end)
    trend.push({ week_start: start, avg_rating: avg(week), count: week.length })
  }
  return {
    period: p,
    previous_period: prev,
    summary: {
      avg_rating: avg(now),
      previous_avg_rating: avg(before),
      count: now.length,
      previous_count: before.length,
      positive_pct: pct(now.filter((f) => f.sentiment === 'positive').length, now.length),
      negative_pct: pct(now.filter((f) => f.sentiment === 'negative').length, now.length),
    },
    distribution: [5, 4, 3, 2, 1].map((rating) => ({ rating, count: now.filter((f) => f.rating === rating).length })),
    trend,
    topics: TOPICS.map((topic) => {
      const list = now.filter((f) => f.topics.includes(topic))
      return { topic, count: list.length, negative_count: list.filter((f) => f.sentiment === 'negative').length }
    })
      .filter((t) => t.count > 0)
      .sort((a, b) => b.negative_count - a.negative_count || b.count - a.count),
    dishes: dishStats(now, before),
  }
}

// ---------------------------------------------------------------- insights (mock: rules + templates)

const ADVICE: Record<FeedbackTopic, { title: (d: LocalizedText) => LocalizedText; advice: LocalizedText }> = {
  portion: {
    title: (d) => ({ ar: `${d.ar}: الحصة كبيرة على الزباين`, en: `${d.en}: customers find the portion too big` }),
    advice: {
      ar: 'زباين كثير بيقولوا الحصة كبيرة وما بيخلصوها. جرّب تصغيرها 10–15% أو تقديم نص حصة بسعر أقل، وراقب رجوع الصحون والتقييم أسبوعين.',
      en: 'Many customers say the portion is too big and leave food. Try a 10–15% smaller portion or a half portion at a lower price, then watch plate returns and ratings for two weeks.',
    },
  },
  temperature: {
    title: (d) => ({ ar: `${d.ar}: بيوصل بارد`, en: `${d.en}: arrives cold` }),
    advice: {
      ar: 'التعليقات بتحكي إنه الصحن بيوصل بارد، وزادت مؤخراً. افحص الوقت بين الفرن والتقديم بأوقات الضغط، وحرارة الفرن، وتسخين الصحون.',
      en: 'Comments say the dish arrives cold, more so lately. Check the time from oven to table at peak hours, the oven temperature and warming the plates.',
    },
  },
  price: {
    title: (d) => ({ ar: `${d.ar}: السعر عالي بنظر الزباين`, en: `${d.en}: customers find it pricey` }),
    advice: { ar: 'في تعليقات عن السعر. قارن تكلفة الحصة والهامش بصفحة المنيو قبل ما تغيّر السعر.', en: 'Some comments mention price. Check the plate cost and margin on the menu page before changing the price.' },
  },
  taste: {
    title: (d) => ({ ar: `${d.ar}: ملاحظات على الطعم`, en: `${d.en}: comments on taste` }),
    advice: { ar: 'راجع الوصفة والتتبيلة مع الشيف، وتأكد إنه الكل ملتزم بنفس الكميات.', en: 'Review the recipe and seasoning with the chef and check everyone follows the same quantities.' },
  },
  service: {
    title: (d) => ({ ar: `${d.ar}: ملاحظات على الخدمة`, en: `${d.en}: comments on service` }),
    advice: { ar: 'راجع الخدمة بالوردية اللي اجت فيها التعليقات، بدون لوم شخص معيّن.', en: 'Review service in the shifts the comments came from, without blaming one person.' },
  },
  cleanliness: {
    title: (d) => ({ ar: `${d.ar}: ملاحظات على النظافة`, en: `${d.en}: comments on cleanliness` }),
    advice: { ar: 'راجع قائمة التنظيف اليومية بقاعدة المعرفة.', en: 'Review the daily cleaning checklist in the knowledge base.' },
  },
  wait: {
    title: (d) => ({ ar: `${d.ar}: الانتظار طويل`, en: `${d.en}: long waits` }),
    advice: { ar: 'جهّز تحضير مسبق أكثر لهالصنف قبل الذروة.', en: 'Prep more of this dish ahead of the peak.' },
  },
}

/** Up to 3 recent comments, each text once. */
function quotesOf(list: Feedback[]) {
  const seen = new Set<string>()
  return [...list]
    .filter((f) => f.comment)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .filter((f) => !seen.has(f.comment ?? '') && Boolean(seen.add(f.comment ?? '')))
    .slice(0, 3)
    .map((f) => ({ id: f.id, text: f.comment ?? '', rating: f.rating }))
}

/** Service-stage returns of the dish's ingredients. Shared with other dishes that use them, so the UI says so. */
function returnsOf(menuItemId: number, p: Period): { cost: number; entries: number } | null {
  const item = menuItems.find((m) => m.id === menuItemId)
  if (!item) return null
  const ids = new Set(item.recipe.map((r) => r.ingredient.id))
  const rows = wasteIn(p).filter((w) => w.reason === 'customer_return' && ids.has(w.ingredient.id))
  return rows.length ? { cost: round2(rows.reduce((s, w) => s + w.cost, 0)), entries: rows.length } : null
}

const PRIORITY = { high: 0, medium: 1, low: 2 } as const
const KIND = { fix: 0, watch: 1, keep: 2 } as const

export function feedbackInsights(p: Period): FeedbackInsights {
  const a = feedbackAnalytics(p)
  const now = inP(p)
  const insights: FeedbackInsight[] = []

  for (const d of a.dishes) {
    const topic = d.top_complaints.find((t) => t !== 'wait')
    if (!topic) continue
    const hits = now.filter((f) => f.menu_item.id === d.menu_item.id && f.sentiment === 'negative' && f.topics.includes(topic))
    if (hits.length < 4 || hits.length / d.count < 0.15) continue
    const drop = d.previous_avg_rating !== null ? d.previous_avg_rating - d.avg_rating : 0
    const text = ADVICE[topic]
    insights.push({
      id: `fix-${d.menu_item.id}-${topic}`,
      kind: 'fix',
      priority: drop >= 0.3 || hits.length / d.count >= 0.3 ? 'high' : 'medium',
      menu_item: d.menu_item,
      topic,
      title: text.title(d.menu_item.name),
      advice: text.advice,
      evidence: { comment_count: hits.length, avg_rating: avg(hits), quotes: quotesOf(hits) },
      linked_waste: topic === 'portion' ? returnsOf(d.menu_item.id, p) : null,
    })
  }

  const waits = now.filter((f) => f.topics.includes('wait') && f.sentiment === 'negative')
  if (waits.length >= 5) {
    const weekend = waits.filter((f) => [4, 5].includes(weekdayOf(day(f))) && Number(f.created_at.slice(11, 13)) >= 19).length
    insights.push({
      id: 'watch-wait',
      kind: 'watch',
      priority: waits.length >= 12 ? 'high' : 'medium',
      menu_item: null,
      topic: 'wait',
      title: { ar: 'الانتظار طويل بمسا الويكند', en: 'Long waits on weekend evenings' },
      advice: {
        ar: `${weekend} من ${waits.length} شكوى انتظار اجت مسا الخميس والجمعة. زيد شخص بالمطبخ بهالوقت أو جهّز تحضير مسبق أكثر قبل 7 المسا.`,
        en: `${weekend} of ${waits.length} wait complaints came on Thursday and Friday evenings. Add one person in the kitchen then, or prep more before 7 pm.`,
      },
      evidence: { comment_count: waits.length, avg_rating: avg(waits), quotes: quotesOf(waits) },
      linked_waste: null,
    })
  }

  const star = [...a.dishes].filter((d) => d.count >= 8 && d.avg_rating >= 4.5).sort((x, y) => y.avg_rating - x.avg_rating)[0]
  if (star) {
    const praise = now.filter((f) => f.menu_item.id === star.menu_item.id && f.sentiment === 'positive')
    insights.push({
      id: `keep-${star.menu_item.id}`,
      kind: 'keep',
      priority: 'low',
      menu_item: star.menu_item,
      topic: 'taste',
      title: { ar: `${star.menu_item.name.ar}: الأعلى تقييماً`, en: `${star.menu_item.name.en}: top rated` },
      advice: {
        ar: 'حافظ على الوصفة زي ما هي. اعرضه بأول المنيو واقترحه مع عروض اليوم.',
        en: 'Keep the recipe as it is. Put it first on the menu and suggest it with today’s specials.',
      },
      evidence: { comment_count: praise.length, avg_rating: star.avg_rating, quotes: quotesOf(praise) },
      linked_waste: null,
    })
  }

  insights.sort((x, y) => PRIORITY[x.priority] - PRIORITY[y.priority] || KIND[x.kind] - KIND[y.kind])
  return { period: p, generated_at: nowStamp(), model: 'mock-rules', insights }
}

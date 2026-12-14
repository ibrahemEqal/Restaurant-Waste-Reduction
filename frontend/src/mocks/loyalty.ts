/**
 * Mocks for the Phase 10 loyalty endpoints FE proposed to BE (src/api/proposed.ts).
 * Members are fictional (first name + initial, random 059 numbers). There is no SMS/OTP:
 * signing in with a phone number is a demo shortcut and the UI says so.
 */
import type {
  CustomerCard,
  LoyaltyAnalytics,
  LoyaltyMember,
  LoyaltyMemberDetail,
  LoyaltyReason,
  LoyaltyReward,
  LoyaltyRules,
  LoyaltySession,
  LoyaltyTier,
  LoyaltyTransaction,
  LoyaltyTxResult,
} from '@/api/proposed'
import type { LocalizedText, Paginated, Period } from '@/api/types'
import { daysIn, MockError, validation } from './engine'
import { addDays, db, mulberry32, nowStamp, round2, stamp, type MockState } from './fixtures/history'

// ---------------------------------------------------------------- store

type Member = Omit<LoyaltyMember, 'tier' | 'points' | 'points_12m' | 'visits' | 'total_spent' | 'last_visit_at'> & { phone: string }
type Store = {
  members: Member[]
  tx: LoyaltyTransaction[]
  rewards: LoyaltyReward[]
  rules: LoyaltyRules
  nextMember: number
  nextTx: number
  nextReward: number
}
const stores = new WeakMap<MockState, Store>()

const DEFAULT_RULES: LoyaltyRules = {
  points_per_ils: 1,
  special_multiplier: 2,
  feedback_points: 10,
  signup_points: 20,
  expiry_months: 12,
  point_value_ils: 0.04,
  tiers: [
    { tier: 'bronze', min_points_12m: 0, perk: { ar: 'نقطة على كل شيكل ومكافآت البرونزي', en: 'A point per shekel and bronze rewards' } },
    { tier: 'silver', min_points_12m: 500, perk: { ar: 'مكافآت فضية وأولوية بعروض اليوم', en: 'Silver rewards and first pick of today’s specials' } },
    { tier: 'gold', min_points_12m: 1500, perk: { ar: 'مكافآت ذهبية ومشروب ترحيب بكل زيارة', en: 'Gold rewards and a welcome drink every visit' } },
  ],
}

const R = (id: number, ar: string, en: string, points: number, cost: number, tier: LoyaltyTier): LoyaltyReward => ({ id, name: { ar, en }, points_cost: points, cost_ils: cost, min_tier: tier, is_active: true })
const seedRewards = (): LoyaltyReward[] => [
  R(1, 'مشروب ساخن مجاني', 'Free hot drink', 100, 4, 'bronze'),
  R(2, 'فوكاتشا مجانية', 'Free focaccia', 200, 7, 'bronze'),
  R(3, 'بيتزا مارجاريتا مجانية', 'Free Margherita pizza', 400, 12, 'silver'),
  R(4, 'خصم 30 ₪ على الفاتورة', '₪30 off the bill', 600, 30, 'silver'),
  R(5, 'وجبة لشخصين', 'Meal for two', 1200, 45, 'gold'),
]

const FIRST = ['أحمد', 'سارة', 'محمد', 'لين', 'يوسف', 'مريم', 'خالد', 'نور', 'عمر', 'رنا', 'علي', 'دانة', 'سامي', 'هبة', 'كريم', 'جود', 'طارق', 'ريم', 'زيد', 'تالا']
const INITIAL = ['ع.', 'م.', 'ح.', 'س.', 'ك.', 'ش.', 'ن.', 'ب.', 'د.', 'ر.']
const MEMBERS = 160
export const DEMO_PHONE = '0590000001'

const maskPhone = (phone: string) => `${phone.slice(0, 3)}•••••${phone.slice(-2)}`
const cardCode = (id: number, rng: () => number) => `JTH-${String(1000 + id * 37).slice(-4)}-${String(Math.floor(rng() * 90) + 10)}`

function generate(state: MockState): Store {
  const rng = mulberry32(10_2026)
  const rules = structuredClone(DEFAULT_RULES)
  const rewards = seedRewards()
  const members: Member[] = []
  const tx: LoyaltyTransaction[] = []
  const today = state.today
  const start = state.days[0]?.date ?? addDays(today, -90)
  const push = (member_id: number, points: number, reason: LoyaltyReason, date: string, hour: number, amount: number | null = null, reward: LoyaltyReward | null = null) =>
    tx.push({ id: tx.length + 1, member_id, points, reason, amount, reward: reward ? { id: reward.id, name: reward.name } : null, created_at: stamp(date, hour, Math.floor(rng() * 60)) })

  for (let id = 1; id <= MEMBERS; id++) {
    const joinedOffset = Math.floor(rng() * 300)
    const joined = addDays(today, -joinedOffset)
    const random = `059${String(Math.floor(rng() * 9_000_000) + 1_000_000)}`
    // Member 1 has a fixed demo number so the customer app can offer "try a demo member".
    const phone = id === 1 ? DEMO_PHONE : random
    members.push({
      id,
      name: `${FIRST[Math.floor(rng() * FIRST.length)]} ${INITIAL[Math.floor(rng() * INITIAL.length)]}`,
      phone,
      phone_masked: maskPhone(phone),
      card_code: cardCode(id, rng),
      joined_at: stamp(joined, 12),
    })
    push(id, rules.signup_points, 'signup', joined, 12)

    // Regulars come weekly or more; others now and then.
    const perWeek = id === 1 ? 2 : rng() < 0.25 ? 1 + rng() * 1.5 : 0.1 + rng() * 0.6
    let balance = rules.signup_points
    const from = joined > start ? joined : start
    for (let d = from; d < today; d = addDays(d, 1)) {
      if (rng() > perWeek / 7) continue
      const hour = 12 + Math.floor(rng() * 10)
      const amount = Math.round(35 + rng() * 120)
      push(id, Math.floor(amount * rules.points_per_ils), 'purchase', d, hour, amount)
      balance += Math.floor(amount * rules.points_per_ils)
      if (rng() < 0.12) {
        const special = Math.round(25 + rng() * 15)
        const bonus = Math.floor(special * rules.points_per_ils * (rules.special_multiplier - 1))
        push(id, bonus, 'special', d, hour)
        balance += bonus
      }
      if (rng() < 0.15) {
        push(id, rules.feedback_points, 'feedback', d, Math.min(23, hour + 1))
        balance += rules.feedback_points
      }
      const affordable = rewards.filter((r) => r.points_cost <= balance && r.min_tier === 'bronze')
      if (affordable.length && rng() < 0.3) {
        const reward = affordable[Math.floor(rng() * affordable.length)] as LoyaltyReward
        push(id, -reward.points_cost, 'reward', d, hour, null, reward)
        balance -= reward.points_cost
      }
    }
  }
  tx.sort((a, b) => a.created_at.localeCompare(b.created_at))
  tx.forEach((t, i) => (t.id = i + 1))
  return { members, tx, rewards, rules, nextMember: MEMBERS + 1, nextTx: tx.length + 1, nextReward: rewards.length + 1 }
}

function store(): Store {
  let s = stores.get(db.state)
  if (!s) {
    s = generate(db.state)
    stores.set(db.state, s)
  }
  return s
}

// ---------------------------------------------------------------- views

const TIER_ORDER: Record<LoyaltyTier, number> = { bronze: 0, silver: 1, gold: 2 }

function tierFor(points12m: number, rules: LoyaltyRules): LoyaltyTier {
  return [...rules.tiers].sort((a, b) => b.min_points_12m - a.min_points_12m).find((t) => points12m >= t.min_points_12m)?.tier ?? 'bronze'
}

function view(m: Member): LoyaltyMember {
  const s = store()
  const mine = s.tx.filter((t) => t.member_id === m.id)
  const yearAgo = addDays(db.state.today, -365)
  const purchases = mine.filter((t) => t.reason === 'purchase')
  const points12m = mine.filter((t) => t.points > 0 && t.created_at.slice(0, 10) >= yearAgo).reduce((sum, t) => sum + t.points, 0)
  const { phone: _phone, ...rest } = m
  return {
    ...rest,
    tier: tierFor(points12m, s.rules),
    points: mine.reduce((sum, t) => sum + t.points, 0),
    points_12m: points12m,
    visits: purchases.length,
    total_spent: round2(purchases.reduce((sum, t) => sum + (t.amount ?? 0), 0)),
    last_visit_at: purchases.at(-1)?.created_at ?? null,
  }
}

const notFound = () => new MockError(404, { error: { code: 'not_found', message: 'member not found', message_localized: { ar: 'العضو مش موجود.', en: 'Member not found.' } } })
const conflict = (message: string, ar: string, en: string) => new MockError(409, { error: { code: 'conflict', message, message_localized: { ar, en } } })
const unauthorized = () => new MockError(401, { error: { code: 'unauthorized', message: 'customer token missing or invalid', message_localized: { ar: 'سجّل دخولك من جديد.', en: 'Please sign in again.' } } })

const findMember = (id: number) => {
  const m = store().members.find((x) => x.id === id)
  if (!m) throw notFound()
  return m
}

const digits = (v: unknown) => (typeof v === 'string' ? v.replace(/\D/g, '') : '')
const validPhone = (p: string) => /^05\d{8}$/.test(p)

// ---------------------------------------------------------------- customer

export function customerFromToken(header: string | null): Member | null {
  const id = Number(header?.match(/^cust-(\d+)$/)?.[1])
  return store().members.find((m) => m.id === id) ?? null
}

export function joinLoyalty(body: { name?: unknown; phone?: unknown; consent?: unknown }): LoyaltySession {
  const s = store()
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const phone = digits(body.phone)
  if (!name || name.length > 60) throw validation('name is required', 'اكتب اسمك.', 'Enter your name.', { field: 'name' })
  if (!validPhone(phone)) throw validation('phone must be 05XXXXXXXX', 'رقم الموبايل لازم يكون 10 أرقام ويبدأ بـ05.', 'The mobile number must be 10 digits starting with 05.', { field: 'phone' })
  if (body.consent !== true) throw validation('consent is required', 'لازم توافق على شروط الخصوصية.', 'You need to agree to the privacy terms.', { field: 'consent' })
  if (s.members.some((m) => m.phone === phone)) throw conflict('phone already a member', 'هالرقم مسجّل من قبل. ادخل برقمك.', 'This number is already a member. Sign in with it.')
  const rng = mulberry32(s.nextMember * 7919)
  const member: Member = { id: s.nextMember++, name, phone, phone_masked: maskPhone(phone), card_code: cardCode(s.nextMember + 500, rng), joined_at: nowStamp() }
  s.members.push(member)
  s.tx.push({ id: s.nextTx++, member_id: member.id, points: s.rules.signup_points, reason: 'signup', amount: null, reward: null, created_at: nowStamp() })
  return { token: `cust-${member.id}`, member: view(member) }
}

/** Demo only: no OTP in this version (PRD §7). */
export function loginLoyalty(body: { phone?: unknown }): LoyaltySession {
  const phone = digits(body.phone)
  const member = store().members.find((m) => m.phone === phone)
  if (!member) throw new MockError(404, { error: { code: 'not_found', message: 'no member with this phone', message_localized: { ar: 'ما في عضو بهالرقم. سجّل كعضو جديد.', en: 'No member with this number. Join as a new member.' } } })
  return { token: `cust-${member.id}`, member: view(member) }
}

export function customerCard(header: string | null): CustomerCard {
  const m = customerFromToken(header)
  if (!m) throw unauthorized()
  const s = store()
  const member = view(m)
  const next = [...s.rules.tiers].sort((a, b) => a.min_points_12m - b.min_points_12m).find((t) => t.min_points_12m > member.points_12m)
  return {
    member,
    next_tier: next ? { tier: next.tier, points_needed: next.min_points_12m - member.points_12m } : null,
    rules: { special_multiplier: s.rules.special_multiplier, feedback_points: s.rules.feedback_points, points_per_ils: s.rules.points_per_ils, expiry_months: s.rules.expiry_months },
    rewards: s.rewards
      .filter((r) => r.is_active)
      .sort((a, b) => a.points_cost - b.points_cost)
      .map((r) => ({ ...r, can_redeem: member.points >= r.points_cost && TIER_ORDER[member.tier] >= TIER_ORDER[r.min_tier] })),
    history: s.tx.filter((t) => t.member_id === m.id).slice(-15).reverse(),
  }
}

/** Feedback from a signed-in customer earns points once a day (F31 → F32). */
export function awardFeedback(header: string | null): number {
  const m = customerFromToken(header)
  if (!m) return 0
  const s = store()
  const today = db.state.today
  if (s.tx.some((t) => t.member_id === m.id && t.reason === 'feedback' && t.created_at.slice(0, 10) === today)) return 0
  s.tx.push({ id: s.nextTx++, member_id: m.id, points: s.rules.feedback_points, reason: 'feedback', amount: null, reward: null, created_at: nowStamp() })
  return s.rules.feedback_points
}

// ---------------------------------------------------------------- staff

export function listMembers(params: URLSearchParams): Paginated<LoyaltyMember> {
  const q = (params.get('q') ?? '').trim().toLowerCase()
  const qDigits = digits(q)
  const tier = params.get('tier')
  const limit = Math.min(100, Math.max(1, Number(params.get('limit') ?? 20) || 20))
  const offset = Math.max(0, Number(params.get('offset') ?? 0) || 0)
  const rows = store()
    .members.filter((m) => !q || m.name.toLowerCase().includes(q) || m.card_code.toLowerCase().includes(q) || (qDigits.length >= 3 && m.phone.includes(qDigits)))
    .map(view)
    .filter((m) => !tier || m.tier === tier)
    .sort((a, b) => (b.last_visit_at ?? '').localeCompare(a.last_visit_at ?? ''))
  return { items: rows.slice(offset, offset + limit), total: rows.length }
}

export function memberDetail(id: number): LoyaltyMemberDetail {
  const m = findMember(id)
  return { member: view(m), transactions: store().tx.filter((t) => t.member_id === id).slice(-50).reverse() }
}

export function createTransaction(body: Record<string, unknown>): LoyaltyTxResult {
  const s = store()
  const m = findMember(Number(body.member_id))
  const made: LoyaltyTransaction[] = []
  const add = (points: number, reason: LoyaltyReason, amount: number | null, reward: LoyaltyReward | null) => {
    const t: LoyaltyTransaction = { id: s.nextTx++, member_id: m.id, points, reason, amount, reward: reward ? { id: reward.id, name: reward.name } : null, created_at: nowStamp() }
    s.tx.push(t)
    made.push(t)
  }
  if (body.kind === 'earn') {
    const amount = Number(body.amount)
    const special = Number(body.special_amount ?? 0)
    if (!Number.isFinite(amount) || amount <= 0 || amount > 5000) throw validation('amount must be 0–5000', 'مبلغ الفاتورة لازم يكون بين 0 و5000 ₪.', 'The bill must be between ₪0 and ₪5,000.', { field: 'amount' })
    if (!Number.isFinite(special) || special < 0 || special > amount) throw validation('special_amount must be ≤ amount', 'مبلغ العروض لازم يكون أقل من الفاتورة أو مساوي.', 'The specials amount can’t be more than the bill.', { field: 'special_amount' })
    add(Math.floor(amount * s.rules.points_per_ils), 'purchase', round2(amount), null)
    const bonus = Math.floor(special * s.rules.points_per_ils * (s.rules.special_multiplier - 1))
    if (bonus > 0) add(bonus, 'special', null, null)
  } else if (body.kind === 'redeem') {
    const reward = s.rewards.find((r) => r.id === Number(body.reward_id) && r.is_active)
    if (!reward) throw validation('reward not found', 'المكافأة مش موجودة.', 'Reward not found.', { field: 'reward_id' })
    const member = view(m)
    if (TIER_ORDER[member.tier] < TIER_ORDER[reward.min_tier]) throw conflict('tier too low', 'المكافأة لمستوى أعلى من مستوى العضو.', 'This reward needs a higher tier.')
    if (member.points < reward.points_cost) throw conflict('not enough points', 'النقاط مش كافية.', 'Not enough points.')
    add(-reward.points_cost, 'reward', null, reward)
  } else {
    throw validation('kind must be earn or redeem', 'نوع العملية مش معروف.', 'Unknown transaction kind.', { field: 'kind' })
  }
  return { member: view(m), transactions: made }
}

export const getRules = (): LoyaltyRules => store().rules

export function putRules(body: Partial<LoyaltyRules>): LoyaltyRules {
  const s = store()
  const n = (v: unknown, min: number, max: number, field: string) => {
    const x = Number(v)
    if (!Number.isFinite(x) || x < min || x > max) throw validation(`${field} out of range`, `القيمة "${field}" لازم تكون بين ${min} و${max}.`, `"${field}" must be between ${min} and ${max}.`, { field })
    return x
  }
  const tiers = Array.isArray(body.tiers) ? body.tiers : s.rules.tiers
  const silver = tiers.find((t) => t.tier === 'silver')?.min_points_12m ?? 0
  const gold = tiers.find((t) => t.tier === 'gold')?.min_points_12m ?? 0
  if (!(gold > silver && silver > 0)) throw validation('tiers must increase', 'حد الذهبي لازم يكون أعلى من الفضي، والفضي أكبر من صفر.', 'Gold must need more points than silver, and silver more than zero.', { field: 'tiers' })
  s.rules = {
    points_per_ils: n(body.points_per_ils ?? s.rules.points_per_ils, 0.1, 10, 'points_per_ils'),
    special_multiplier: n(body.special_multiplier ?? s.rules.special_multiplier, 1, 5, 'special_multiplier'),
    feedback_points: Math.round(n(body.feedback_points ?? s.rules.feedback_points, 0, 100, 'feedback_points')),
    signup_points: Math.round(n(body.signup_points ?? s.rules.signup_points, 0, 500, 'signup_points')),
    expiry_months: Math.round(n(body.expiry_months ?? s.rules.expiry_months, 1, 36, 'expiry_months')),
    point_value_ils: n(body.point_value_ils ?? s.rules.point_value_ils, 0, 1, 'point_value_ils'),
    tiers: s.rules.tiers.map((t) => ({ ...t, min_points_12m: t.tier === 'bronze' ? 0 : t.tier === 'silver' ? Math.round(silver) : Math.round(gold) })),
  }
  return s.rules
}

export const listRewards = (): LoyaltyReward[] => [...store().rewards].sort((a, b) => a.points_cost - b.points_cost)

function rewardFields(body: Record<string, unknown>, base?: LoyaltyReward) {
  const name = (body.name ?? base?.name) as LocalizedText | undefined
  if (!name?.ar?.trim() || !name?.en?.trim()) throw validation('name ar/en required', 'اكتب اسم المكافأة بالعربي والإنجليزي.', 'Enter the reward name in Arabic and English.', { field: 'name' })
  const points = Math.round(Number(body.points_cost ?? base?.points_cost))
  if (!Number.isFinite(points) || points < 10 || points > 10000) throw validation('points_cost 10–10000', 'النقاط لازم تكون بين 10 و10000.', 'Points must be between 10 and 10,000.', { field: 'points_cost' })
  const cost = Number(body.cost_ils ?? base?.cost_ils)
  if (!Number.isFinite(cost) || cost < 0 || cost > 1000) throw validation('cost_ils 0–1000', 'التكلفة لازم تكون بين 0 و1000 ₪.', 'Cost must be between ₪0 and ₪1,000.', { field: 'cost_ils' })
  const tier = (body.min_tier ?? base?.min_tier ?? 'bronze') as LoyaltyTier
  if (!(tier in TIER_ORDER)) throw validation('bad tier', 'المستوى مش معروف.', 'Unknown tier.', { field: 'min_tier' })
  return { name: { ar: name.ar.trim(), en: name.en.trim() }, points_cost: points, cost_ils: round2(cost), min_tier: tier }
}

export function createReward(body: Record<string, unknown>): LoyaltyReward {
  const s = store()
  const reward: LoyaltyReward = { id: s.nextReward++, ...rewardFields(body), is_active: true }
  s.rewards.push(reward)
  return reward
}

export function patchReward(id: number, body: Record<string, unknown>): LoyaltyReward {
  const s = store()
  const i = s.rewards.findIndex((r) => r.id === id)
  const base = s.rewards[i]
  if (!base) throw new MockError(404, { error: { code: 'not_found', message: 'reward not found', message_localized: { ar: 'المكافأة مش موجودة.', en: 'Reward not found.' } } })
  const next: LoyaltyReward = { ...base, ...rewardFields(body, base), is_active: typeof body.is_active === 'boolean' ? body.is_active : base.is_active }
  s.rewards[i] = next
  return next
}

// ---------------------------------------------------------------- analytics

export function loyaltyAnalytics(p: Period): LoyaltyAnalytics {
  const s = store()
  const inP = (t: LoyaltyTransaction) => t.created_at.slice(0, 10) >= p.from && t.created_at.slice(0, 10) <= p.to
  const tx = s.tx.filter(inP)
  const purchases = tx.filter((t) => t.reason === 'purchase')
  const visitsBy = new Map<number, number>()
  for (const t of purchases) visitsBy.set(t.member_id, (visitsBy.get(t.member_id) ?? 0) + 1)
  const active = visitsBy.size
  const memberSales = purchases.reduce((sum, t) => sum + (t.amount ?? 0), 0)
  const allSales = daysIn(p).reduce((sum, d) => sum + d.revenue, 0)
  const members = s.members.map(view)
  const liability = members.reduce((sum, m) => sum + Math.max(0, m.points), 0)
  const rewardCount = new Map<number, { reward: { id: number; name: LocalizedText }; count: number }>()
  for (const t of tx) if (t.reward) rewardCount.set(t.reward.id, { reward: t.reward, count: (rewardCount.get(t.reward.id)?.count ?? 0) + 1 })
  const weekly: LoyaltyAnalytics['weekly'] = []
  for (let start = p.from; start <= p.to; start = addDays(start, 7)) {
    const end = addDays(start, 6) < p.to ? addDays(start, 6) : p.to
    const week = tx.filter((t) => t.created_at.slice(0, 10) >= start && t.created_at.slice(0, 10) <= end)
    weekly.push({
      week_start: start,
      visits: week.filter((t) => t.reason === 'purchase').length,
      points_issued: week.filter((t) => t.points > 0).reduce((sum, t) => sum + t.points, 0),
      points_redeemed: -week.filter((t) => t.points < 0).reduce((sum, t) => sum + t.points, 0),
    })
  }
  return {
    period: p,
    members_total: s.members.length,
    new_members: s.members.filter((m) => m.joined_at.slice(0, 10) >= p.from && m.joined_at.slice(0, 10) <= p.to).length,
    active_members: active,
    repeat_rate: active ? round2([...visitsBy.values()].filter((v) => v >= 2).length / active) : 0,
    member_sales: round2(memberSales),
    member_sales_share: allSales ? round2(memberSales / allSales) : 0,
    points_issued: tx.filter((t) => t.points > 0).reduce((sum, t) => sum + t.points, 0),
    points_redeemed: -tx.filter((t) => t.points < 0).reduce((sum, t) => sum + t.points, 0),
    bonus_specials: tx.filter((t) => t.reason === 'special').reduce((sum, t) => sum + t.points, 0),
    bonus_feedback: tx.filter((t) => t.reason === 'feedback').reduce((sum, t) => sum + t.points, 0),
    liability_points: liability,
    liability_ils: round2(liability * s.rules.point_value_ils),
    by_tier: (['bronze', 'silver', 'gold'] as const).map((tier) => ({ tier, members: members.filter((m) => m.tier === tier).length })),
    top_rewards: [...rewardCount.values()].sort((a, b) => b.count - a.count).slice(0, 5),
    weekly,
  }
}

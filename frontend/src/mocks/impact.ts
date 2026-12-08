/**
 * Mocks for Phase 6 impact endpoints FE proposed to BE (src/api/proposed.ts):
 * the environmental footprint of waste and food rescue (donation) offers.
 * Partner names are fictional. Emission factors are published averages, shown as estimates.
 */
import type { Impact, ImpactRow, RescueOffer, RescueOfferList, RescuePartner, RescueStatus, SafetyCheck } from '@/api/proposed'
import type { LocalizedText, Period } from '@/api/types'
import { fefo, MockError, validation, wasteIn } from './engine'
import { addDays, db, nowStamp, round2, stamp, type MockState } from './fixtures/history'
import { ingredientById, ingredientId, ingredientKeyById, ingredientRef } from './fixtures/seed'
import { usableOnHand } from './intelligence'

// ---------------------------------------------------------------- emission factors

export const FACTOR_SOURCE = 'Poore & Nemecek (2018), Science — global mean GHG per kg of food, via Our World in Data'

type Group = { name: LocalizedText; factor: number }
const G = {
  cheese: { name: { ar: 'جبنة', en: 'Cheese' }, factor: 23.9 },
  milk: { name: { ar: 'حليب ومشتقاته (تقريبي)', en: 'Milk & dairy (approx.)' }, factor: 3.2 },
  eggs: { name: { ar: 'بيض', en: 'Eggs' }, factor: 4.7 },
  poultry: { name: { ar: 'لحم دجاج (مفترض)', en: 'Poultry meat (assumed)' }, factor: 9.9 },
  tomatoes: { name: { ar: 'بندورة', en: 'Tomatoes' }, factor: 2.1 },
  vegetables: { name: { ar: 'خضار أخرى', en: 'Other vegetables' }, factor: 0.5 },
  wheat: { name: { ar: 'قمح (عجين ومعكرونة)', en: 'Wheat (dough & pasta)' }, factor: 1.6 },
  oil: { name: { ar: 'زيت زيتون', en: 'Olive oil' }, factor: 5.4 },
  citrus: { name: { ar: 'حمضيات', en: 'Citrus' }, factor: 0.4 },
  fruit: { name: { ar: 'فواكه أخرى', en: 'Other fruit' }, factor: 1.1 },
  nuts: { name: { ar: 'مكسرات', en: 'Nuts' }, factor: 0.4 },
  chocolate: { name: { ar: 'شوكولاتة', en: 'Chocolate' }, factor: 46.7 },
  coffee: { name: { ar: 'قهوة', en: 'Coffee' }, factor: 28.5 },
  sugar: { name: { ar: 'سكر', en: 'Cane sugar' }, factor: 3.2 },
} satisfies Record<string, Group>

const GROUP_OF: Record<string, Group> = {
  mozzarella: G.cheese, arabic_cheese: G.cheese, feta: G.cheese, parmesan: G.cheese,
  labneh: G.milk, cooking_cream: G.milk, milk: G.milk, ice_cream: G.milk,
  eggs: G.eggs, salami: G.poultry,
  tomatoes: G.tomatoes, tomato_sauce: G.tomatoes,
  mushrooms: G.vegetables, vegetables: G.vegetables, cucumbers: G.vegetables, lettuce: G.vegetables, arugula: G.vegetables, green_zaatar: G.vegetables, mint: G.vegetables,
  pizza_dough: G.wheat, bread_dough: G.wheat, linguine: G.wheat, penne: G.wheat, ravioli: G.wheat, freekeh: G.wheat,
  olive_oil: G.oil, pesto: G.oil,
  lemons: G.citrus, fresh_fruit: G.fruit, olives: G.fruit, nuts_dried: G.nuts,
  chocolate: G.chocolate, coffee_beans: G.coffee, turkish_coffee: G.coffee, instant_coffee: G.coffee, syrups: G.sugar,
}
const NO_FACTOR: LocalizedText = { ar: 'بدون معامل', en: 'No factor' }

/** kg per piece for counted ingredients; liquids count as 1 kg per litre. */
const KG_PER_PIECE: Record<string, number> = { pizza_dough: 0.25, eggs: 0.06, water_small: 0.5, water_large: 1.5, soft_drink: 0.33, soda: 0.33 }

export function toKg(ingId: number, qty: number): number {
  const ing = ingredientById.get(ingId)
  if (!ing) return 0
  if (ing.unit !== 'pcs') return qty
  return qty * (KG_PER_PIECE[ingredientKeyById.get(ingId) ?? ''] ?? 0)
}

function co2e(ingId: number, kg: number): number | null {
  const group = GROUP_OF[ingredientKeyById.get(ingId) ?? '']
  return group ? kg * group.factor : null
}

function rescuedIn(p: Period) {
  return rescueStore().offers.filter((o) => o.status === 'picked_up' && o.picked_up_at && o.picked_up_at.slice(0, 10) >= p.from && o.picked_up_at.slice(0, 10) <= p.to)
}

function footprint(p: Period) {
  const rows = new Map<number, ImpactRow>()
  for (const w of wasteIn(p)) {
    const key = ingredientKeyById.get(w.ingredient.id) ?? ''
    const group = GROUP_OF[key]
    const row = rows.get(w.ingredient.id) ?? {
      ingredient: w.ingredient,
      food_group: group?.name ?? NO_FACTOR,
      waste_qty: 0,
      waste_kg: 0,
      factor: group?.factor ?? null,
      co2e_kg: group ? 0 : null,
    }
    const kg = toKg(w.ingredient.id, w.qty)
    row.waste_qty += w.qty
    row.waste_kg += kg
    if (row.co2e_kg !== null) row.co2e_kg += co2e(w.ingredient.id, kg) ?? 0
    rows.set(w.ingredient.id, row)
  }
  const list = [...rows.values()].map((r) => ({
    ...r,
    waste_qty: r.ingredient.unit === 'pcs' ? Math.round(r.waste_qty) : round2(r.waste_qty),
    waste_kg: round2(r.waste_kg),
    co2e_kg: r.co2e_kg === null ? null : round2(r.co2e_kg),
  }))
  return {
    rows: list.sort((a, b) => (b.co2e_kg ?? -1) - (a.co2e_kg ?? -1)),
    kg: list.reduce((s, r) => s + r.waste_kg, 0),
    co2e: list.reduce((s, r) => s + (r.co2e_kg ?? 0), 0),
  }
}

export function impact(p: Period): Impact {
  const days = Math.round((Date.parse(p.to) - Date.parse(p.from)) / 86_400_000) + 1
  const previous: Period = { from: addDays(p.from, -days), to: addDays(p.from, -1) }
  const now = footprint(p)
  const before = footprint(previous)
  const rescued = rescuedIn(p)
  return {
    period: p,
    previous_period: previous,
    waste_kg: round2(now.kg),
    co2e_kg: round2(now.co2e),
    previous_waste_kg: round2(before.kg),
    previous_co2e_kg: round2(before.co2e),
    rescued_kg: round2(rescued.reduce((s, o) => s + o.est_kg, 0)),
    rescued_co2e_kg: round2(rescued.reduce((s, o) => s + (co2e(o.ingredient.id, o.est_kg) ?? 0), 0)),
    rows: now.rows,
    factor_source: FACTOR_SOURCE,
  }
}

// ---------------------------------------------------------------- food rescue

const PARTNERS: RescuePartner[] = [
  { id: 1, name: { ar: 'مطبخ الحي المجتمعي', en: 'Neighbourhood Community Kitchen' }, kind: 'community_kitchen', area: { ar: 'وسط البلد', en: 'Downtown' }, pickup_hours: '18:00–21:00' },
  { id: 2, name: { ar: 'جمعية سلة الخير', en: 'Basket of Good Charity' }, kind: 'charity', area: { ar: 'الحي الشرقي', en: 'East side' }, pickup_hours: '20:00–22:00' },
  { id: 3, name: { ar: 'بيت الأمان', en: 'Safe House Shelter' }, kind: 'shelter', area: { ar: 'الحي الغربي', en: 'West side' }, pickup_hours: '17:00–20:00' },
]
const partnerRef = (id: number) => {
  const p = PARTNERS.find((x) => x.id === id)
  return p ? { id: p.id, name: p.name } : null
}

export function rescuePartners(): RescuePartner[] {
  return PARTNERS
}

const SAFETY: SafetyCheck[] = ['kept_cold', 'within_date', 'sealed_labelled', 'never_served']

type Store = { offers: RescueOffer[]; nextId: number }
const stores = new WeakMap<MockState, Store>()

function makeOffer(id: number, key: string, qty: number, day: string, status: RescueStatus, partner: number | null, note: string | null): RescueOffer {
  const ingId = ingredientId(key)
  const ing = ingredientById.get(ingId)
  return {
    id,
    ingredient: ingredientRef(ingId),
    qty,
    est_kg: round2(toKg(ingId, qty)),
    value: round2(qty * (ing?.unit_cost ?? 0)),
    status,
    partner: partner ? partnerRef(partner) : null,
    pickup_by: stamp(day, 21),
    note,
    created_at: stamp(day, 15),
    picked_up_at: status === 'picked_up' ? stamp(day, 20, 15) : null,
  }
}

/** Past donations so the impact page has history: one about every 9 days. */
function seedOffers(today: string): RescueOffer[] {
  const plan: [number, string, number, number][] = [
    [-57, 'bread_dough', 3, 1],
    [-48, 'pizza_dough', 14, 2],
    [-39, 'vegetables', 2.5, 1],
    [-30, 'fresh_fruit', 3, 3],
    [-21, 'labneh', 1.5, 2],
    [-12, 'pizza_dough', 12, 1],
    [-5, 'bread_dough', 2.5, 3],
  ]
  const offers = plan.map(([offset, key, qty, partner], i) => makeOffer(i + 1, key, qty, addDays(today, offset), 'picked_up', partner, null))
  offers.push(makeOffer(offers.length + 1, 'vegetables', 1.5, addDays(today, -16), 'expired', null, null))
  // Today: part of the fresh-ravioli batch the forecast will not use (S3) is offered tonight.
  offers.push(makeOffer(offers.length + 1, 'ravioli', 1, today, 'open', null, null))
  return offers
}

function rescueStore(): Store {
  let store = stores.get(db.state)
  if (!store) {
    const offers = seedOffers(db.state.today)
    store = { offers, nextId: offers.length + 1 }
    stores.set(db.state, store)
  }
  return store
}

export function rescueOffers(status: string | null): RescueOfferList {
  const all = rescueStore().offers
  const items = (status && status !== 'all' ? all.filter((o) => o.status === status) : all).slice().sort((a, b) => b.created_at.localeCompare(a.created_at))
  const done = all.filter((o) => o.status === 'picked_up')
  return {
    items,
    summary: {
      picked_up: done.length,
      rescued_kg: round2(done.reduce((s, o) => s + o.est_kg, 0)),
      rescued_value: round2(done.reduce((s, o) => s + o.value, 0)),
    },
  }
}

export function createRescueOffer(body: Record<string, unknown>): RescueOffer {
  const ingId = Number(body.ingredient_id)
  const ing = ingredientById.get(ingId)
  if (!ing) throw validation('ingredient_id is unknown', 'اختار مادة', 'Choose an ingredient', { field: 'ingredient_id' })
  const qty = Number(body.qty)
  if (!Number.isFinite(qty) || qty <= 0) throw validation('qty must be > 0', 'الكمية لازم تكون أكبر من صفر', 'Quantity must be greater than zero', { field: 'qty' })
  const onHand = usableOnHand(ingId, db.state.today)
  if (qty > onHand + 1e-6)
    throw validation('qty exceeds usable stock', `المتوفر الصالح ${round2(onHand)} بس`, `Only ${round2(onHand)} usable in stock`, { field: 'qty', on_hand: round2(onHand) })
  const pickupBy = typeof body.pickup_by === 'string' ? body.pickup_by : ''
  if (!/^\d{4}-\d{2}-\d{2}T/.test(pickupBy)) throw validation('pickup_by is required', 'حدد آخر وقت للاستلام', 'Set the latest pickup time', { field: 'pickup_by' })
  const checks = (body.safety_checks ?? {}) as Record<string, unknown>
  const missing = SAFETY.filter((c) => checks[c] !== true)
  if (missing.length)
    throw validation('every safety check must be true', 'لازم تتأكد من كل شروط سلامة الغذاء قبل التبرع', 'Confirm every food-safety check before donating', { field: 'safety_checks', missing })
  const partnerId = body.partner_id === undefined || body.partner_id === null || body.partner_id === '' ? null : Number(body.partner_id)
  if (partnerId !== null && !partnerRef(partnerId)) throw validation('partner_id is unknown', 'الجهة مش موجودة', 'Unknown partner', { field: 'partner_id' })

  const store = rescueStore()
  const offer: RescueOffer = {
    id: store.nextId++,
    ingredient: ingredientRef(ingId),
    qty: ing.unit === 'pcs' ? Math.round(qty) : round2(qty),
    est_kg: round2(toKg(ingId, qty)),
    value: round2(qty * ing.unit_cost),
    status: partnerId ? 'reserved' : 'open',
    partner: partnerId ? partnerRef(partnerId) : null,
    pickup_by: pickupBy,
    note: typeof body.note === 'string' && body.note.trim() ? body.note.trim() : null,
    created_at: nowStamp(),
    picked_up_at: null,
  }
  store.offers.push(offer)
  return offer
}

const NEXT: Record<RescueStatus, RescueStatus[]> = {
  open: ['reserved', 'expired'],
  reserved: ['picked_up', 'open', 'expired'],
  picked_up: [],
  expired: [],
}

export function patchRescueOffer(id: number, body: { status?: unknown; partner_id?: unknown }): RescueOffer {
  const offer = rescueStore().offers.find((o) => o.id === id)
  if (!offer) throw new MockError(404, { error: { code: 'not_found', message: `Rescue offer ${id} not found` } })
  const status = body.status as RescueStatus
  if (!(status in NEXT)) throw validation('status is invalid', 'الحالة مش صحيحة', 'Invalid status', { field: 'status' })
  if (!NEXT[offer.status].includes(status))
    throw new MockError(409, {
      error: {
        code: 'conflict',
        message: `Cannot move offer from ${offer.status} to ${status}`,
        message_localized: { ar: 'ما بنفع تغيّر الحالة هيك', en: 'This status change is not allowed' },
      },
    })
  if (status === 'reserved') {
    const partner = partnerRef(Number(body.partner_id))
    if (!partner) throw validation('partner_id is required to reserve', 'اختار الجهة اللي رح تستلم', 'Choose the partner who will collect', { field: 'partner_id' })
    offer.partner = partner
  }
  if (status === 'open') offer.partner = null
  if (status === 'picked_up') {
    // The donated food leaves stock, oldest usable batch first.
    let left = offer.qty
    for (const b of fefo(offer.ingredient.id).filter((x) => x.expires_at >= db.state.today)) {
      const take = Math.min(left, b.qty_remaining)
      b.qty_remaining = round2(b.qty_remaining - take)
      left = round2(left - take)
      if (left <= 0) break
    }
    offer.picked_up_at = nowStamp()
  }
  offer.status = status
  return offer
}

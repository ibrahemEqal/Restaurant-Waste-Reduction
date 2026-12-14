/**
 * Mock writes for the catalog and stock (contract §2–§4), menu insights (§7) and CSV import (§13).
 * Mock simplifications are noted where they differ from DATA_MODEL.md.
 */
import type {
  Batch,
  ClearSeedResult,
  ImportKind,
  ImportResult,
  Ingredient,
  IngredientCategory,
  LocalizedText,
  MenuCategory,
  MenuInsight,
  MenuInsights,
  MenuItem,
  MenuItemCreate,
  Period,
  PurchaseCreate,
  SalesCreate,
  SalesGroupBy,
  SalesSummary,
  StockCount,
  StockCountCreate,
  Unit,
  WasteReason,
  WasteStage,
} from '@/api/types'
import { importTemplate } from '@/lib/importTemplates'
import { breakdown, createWaste, daysIn, fefo, MockError, REASONS, STAGES, validation } from './engine'
import { addDays, daysBetween, db, nowStamp, round2, type MockState } from './fixtures/history'
import { ingredientById, ingredientRef, ingredients, menuCategories, menuItems } from './fixtures/seed'

const UNITS: ReadonlySet<Unit> = new Set(['kg', 'l', 'pcs'])
const ING_CATEGORIES: ReadonlySet<IngredientCategory> = new Set(['protein', 'dairy', 'produce', 'dry', 'sauce', 'beverage', 'prepared', 'hookah'])

const isText = (v: unknown): v is LocalizedText =>
  typeof v === 'object' && v !== null && typeof (v as LocalizedText).ar === 'string' && typeof (v as LocalizedText).en === 'string'

const num = (v: unknown) => (v === '' || v === null || v === undefined ? NaN : Number(v))

function positive(v: unknown, field: string, allowZero = false): number {
  const n = num(v)
  if (!Number.isFinite(n) || n < 0 || (!allowZero && n === 0)) {
    throw validation(`${field} must be ${allowZero ? '>= 0' : '> 0'}`, `قيمة "${field}" مش صحيحة`, `"${field}" is not a valid number`, { field })
  }
  return n
}

// ---------- ingredients ----------
export function createIngredient(body: Partial<Ingredient>): Ingredient {
  if (!isText(body.name) || !body.name.ar.trim() || !body.name.en.trim()) {
    throw validation('name.ar and name.en are required', 'اكتب الاسم بالعربي والإنجليزي', 'Enter the name in Arabic and English', { field: 'name' })
  }
  if (!body.unit || !UNITS.has(body.unit)) throw validation('Invalid unit', 'اختار الوحدة', 'Choose a unit', { field: 'unit' })
  if (!body.category || !ING_CATEGORIES.has(body.category)) throw validation('Invalid category', 'اختار الفئة', 'Choose a category', { field: 'category' })
  const clash = ingredients.find((i) => i.name.ar === body.name!.ar.trim() || i.name.en.toLowerCase() === body.name!.en.trim().toLowerCase())
  if (clash) throw new MockError(409, { error: { code: 'conflict', message: 'Ingredient exists', message_localized: { ar: 'في مادة بنفس الاسم', en: 'An ingredient with this name exists' } } })

  const ing: Ingredient = {
    id: Math.max(0, ...ingredients.map((i) => i.id)) + 1,
    name: { ar: body.name.ar.trim(), en: body.name.en.trim() },
    unit: body.unit,
    category: body.category,
    unit_cost: positive(body.unit_cost, 'unit_cost'),
    shelf_life_days: Math.round(positive(body.shelf_life_days, 'shelf_life_days')),
    min_stock: positive(body.min_stock ?? 0, 'min_stock', true),
    safety_stock: positive(body.safety_stock ?? 0, 'safety_stock', true),
    lead_time_days: Math.round(positive(body.lead_time_days ?? 1, 'lead_time_days', true)),
    pack_size: positive(body.pack_size ?? 1, 'pack_size'),
  }
  ingredients.push(ing)
  ingredientById.set(ing.id, ing)
  return ing
}

// ---------- purchases & counts ----------
export function createPurchase(body: Partial<PurchaseCreate>): Batch {
  const ing = ingredientById.get(Number(body.ingredient_id))
  if (!ing) throw validation('Unknown ingredient', 'اختار مادة من القائمة', 'Choose an ingredient from the list', { field: 'ingredient_id' })
  const qty = positive(body.qty, 'qty')
  const unitCost = positive(body.unit_cost, 'unit_cost')
  const state = db.state
  const receivedAt = body.received_at ?? nowStamp()
  const expiresAt = body.expires_at || addDays(receivedAt.slice(0, 10), ing.shelf_life_days)
  if (expiresAt < receivedAt.slice(0, 10)) {
    throw validation('expires_at before received_at', 'تاريخ الانتهاء قبل تاريخ الاستلام', 'Expiry is before the receiving date', { field: 'expires_at' })
  }
  const batch = {
    id: state.nextBatchId++,
    ingredient_id: ing.id,
    qty_received: qty,
    qty_remaining: qty,
    unit_cost: unitCost,
    received_at: receivedAt,
    expires_at: expiresAt,
  }
  state.batches.push(batch)
  supplierOf(state).set(batch.id, body.supplier_name?.trim() || null)
  const days = daysBetween(state.today, expiresAt)
  return { ...batch, days_to_expiry: days, status: days < 0 ? 'expired' : days <= 3 ? 'expiring' : 'ok' }
}

const suppliers = new WeakMap<MockState, Map<number, string | null>>()
function supplierOf(state: MockState) {
  const map = suppliers.get(state) ?? new Map<number, string | null>()
  suppliers.set(state, map)
  return map
}

const counts = new WeakMap<MockState, StockCount[]>()
function countsOf(state: MockState) {
  const list = counts.get(state) ?? []
  counts.set(state, list)
  return list
}

/** A count sets usable stock to what was counted: shrinkage leaves FEFO, a surplus goes to the latest batch. */
export function createCount(body: Partial<StockCountCreate>): StockCount {
  const ing = ingredientById.get(Number(body.ingredient_id))
  if (!ing) throw validation('Unknown ingredient', 'اختار مادة من القائمة', 'Choose an ingredient from the list', { field: 'ingredient_id' })
  const counted = positive(body.counted_qty, 'counted_qty', true)
  const state = db.state
  const usable = fefo(ing.id).filter((b) => b.expires_at >= state.today)
  const onHand = usable.reduce((s, b) => s + b.qty_remaining, 0)
  let diff = counted - onHand
  if (diff < 0) {
    for (const b of usable) {
      const take = Math.min(-diff, b.qty_remaining)
      b.qty_remaining = round2(b.qty_remaining - take)
      diff += take
      if (diff >= 0) break
    }
  } else if (diff > 0) {
    const last = usable.at(-1)
    if (last) last.qty_remaining = round2(last.qty_remaining + diff)
    else {
      state.batches.push({
        id: state.nextBatchId++,
        ingredient_id: ing.id,
        qty_received: round2(diff),
        qty_remaining: round2(diff),
        unit_cost: ing.unit_cost,
        received_at: nowStamp(),
        expires_at: addDays(state.today, ing.shelf_life_days),
      })
    }
  }
  const list = countsOf(state)
  const count: StockCount = { id: list.length + 1, ingredient_id: ing.id, counted_qty: counted, counted_at: body.counted_at ?? nowStamp() }
  list.push(count)
  return count
}

// ---------- menu ----------
function recipeLines(lines: unknown): MenuItem['recipe'] {
  if (!Array.isArray(lines) || !lines.length) {
    throw validation('recipe needs at least one line', 'الوصفة لازم يكون فيها مادة وحدة على الأقل', 'The recipe needs at least one ingredient', { field: 'recipe' })
  }
  const seen = new Set<number>()
  return lines.map((raw: { ingredient_id?: unknown; qty?: unknown }) => {
    const ing = ingredientById.get(Number(raw.ingredient_id))
    if (!ing) throw validation('Unknown ingredient in recipe', 'في مادة بالوصفة مش معروفة', 'A recipe ingredient is unknown', { field: 'recipe' })
    if (seen.has(ing.id)) throw validation('Duplicate ingredient', 'نفس المادة مكررة بالوصفة', 'An ingredient appears twice in the recipe', { field: 'recipe' })
    seen.add(ing.id)
    const qty = positive(raw.qty, 'qty')
    return { ingredient: ingredientRef(ing.id), qty, cost: round2(qty * ing.unit_cost) }
  })
}

function withCosts(item: MenuItem): MenuItem {
  const food_cost = round2(item.recipe.reduce((s, l) => s + l.cost, 0))
  return { ...item, food_cost, food_cost_pct: item.price ? Math.round((food_cost / item.price) * 1000) / 1000 : 0 }
}

function findItem(id: number): { item: MenuItem; index: number } {
  const index = menuItems.findIndex((m) => m.id === id)
  const item = menuItems[index]
  if (!item) throw new MockError(404, { error: { code: 'not_found', message: `Menu item ${id} not found` } })
  return { item, index }
}

const CATEGORY_KEYS = () => new Set(menuCategories().map((c) => c.key))

export function createMenuItem(body: Partial<MenuItemCreate>): MenuItem {
  if (!isText(body.name) || !body.name.ar.trim() || !body.name.en.trim()) {
    throw validation('name.ar and name.en are required', 'اكتب الاسم بالعربي والإنجليزي', 'Enter the name in Arabic and English', { field: 'name' })
  }
  if (!body.category || !CATEGORY_KEYS().has(body.category)) throw validation('Invalid category', 'اختار القسم', 'Choose a category', { field: 'category' })
  if (menuItems.some((m) => m.name.ar === body.name!.ar.trim() || m.name.en.toLowerCase() === body.name!.en.trim().toLowerCase())) {
    throw new MockError(409, { error: { code: 'conflict', message: 'Menu item exists', message_localized: { ar: 'في صنف بنفس الاسم', en: 'A dish with this name exists' } } })
  }
  const item = withCosts({
    id: Math.max(0, ...menuItems.map((m) => m.id)) + 1,
    name: { ar: body.name.ar.trim(), en: body.name.en.trim() },
    category: body.category,
    price: positive(body.price, 'price'),
    is_active: body.is_active ?? true,
    is_prepped: Boolean(body.is_prepped),
    usual_prep_qty: body.is_prepped && body.usual_prep_qty ? Math.round(positive(body.usual_prep_qty, 'usual_prep_qty')) : null,
    recipe: recipeLines(body.recipe),
    food_cost: 0,
    food_cost_pct: 0,
  })
  menuItems.push(item)
  return item
}

export function patchMenuItem(id: number, body: Partial<MenuItem>): MenuItem {
  const { item, index } = findItem(id)
  const next: MenuItem = { ...item }
  if (body.name !== undefined) {
    if (!isText(body.name) || !body.name.ar.trim() || !body.name.en.trim()) throw validation('Invalid name', 'اكتب الاسم بالعربي والإنجليزي', 'Enter the name in Arabic and English', { field: 'name' })
    next.name = body.name
  }
  if (body.price !== undefined) next.price = positive(body.price, 'price')
  if (body.is_active !== undefined) next.is_active = Boolean(body.is_active)
  if (body.category !== undefined) {
    if (!CATEGORY_KEYS().has(body.category)) throw validation('Invalid category', 'اختار القسم', 'Choose a category', { field: 'category' })
    next.category = body.category
  }
  menuItems[index] = withCosts(next)
  return menuItems[index]!
}

/** Mock simplification: a recipe change updates food cost from now on; past consumption keeps the recipe it was computed with. */
export function putRecipe(id: number, body: { lines?: unknown }): MenuItem {
  const { item, index } = findItem(id)
  menuItems[index] = withCosts({ ...item, recipe: recipeLines(body.lines) })
  return menuItems[index]!
}

// ---------- sales ----------
type SaleLine = { sold_at: string; menu_item_id: number; qty: number; unit_price: number }
const sales = new WeakMap<MockState, SaleLine[]>()
export function salesOf(state: MockState) {
  const list = sales.get(state) ?? []
  sales.set(state, list)
  return list
}

export function createSales(body: Partial<SalesCreate>): { created: number } {
  if (!Array.isArray(body.lines) || !body.lines.length) {
    throw validation('lines required', 'أضف صنف واحد على الأقل', 'Add at least one item', { field: 'lines' })
  }
  const soldAt = body.sold_at ?? nowStamp()
  const lines = body.lines.map((l) => {
    const { item } = findItem(Number(l.menu_item_id))
    const qty = Math.round(positive(l.qty, 'qty'))
    return { item, qty, unit_price: l.unit_price === undefined ? item.price : positive(l.unit_price, 'unit_price', true) }
  })
  const state = db.state
  for (const { item, qty, unit_price } of lines) {
    salesOf(state).push({ sold_at: soldAt, menu_item_id: item.id, qty, unit_price })
    // Sold dishes take their recipe from stock, FEFO.
    for (const line of item.recipe) {
      let left = line.qty * qty
      for (const b of fefo(line.ingredient.id).filter((x) => x.expires_at >= state.today)) {
        const take = Math.min(left, b.qty_remaining)
        b.qty_remaining = round2(b.qty_remaining - take)
        left -= take
        if (left <= 0) break
      }
    }
  }
  return { created: lines.length }
}

// Share of a day's sales per hour (Juthoor opens 08:00–24:00). Mock simplification: history keeps daily totals only.
const HOUR_PROFILE: Record<number, number> = {
  8: 0.03, 9: 0.04, 10: 0.04, 11: 0.05, 12: 0.07, 13: 0.09, 14: 0.08, 15: 0.05,
  16: 0.04, 17: 0.05, 18: 0.07, 19: 0.09, 20: 0.1, 21: 0.09, 22: 0.07, 23: 0.04,
}

export function salesSummary(p: Period, groupBy: SalesGroupBy): SalesSummary {
  const rows = new Map<string, { key: string; label: LocalizedText; qty: number; revenue: number; order: number }>()
  const add = (key: string, label: LocalizedText, qty: number, revenue: number, order: number) => {
    const r = rows.get(key) ?? { key, label, qty: 0, revenue: 0, order }
    r.qty += qty
    r.revenue += revenue
    rows.set(key, r)
  }
  for (const d of daysIn(p)) {
    if (groupBy === 'day') add(d.date, { ar: d.date, en: d.date }, d.units.reduce((s, u) => s + u, 0), d.revenue, 0)
    else if (groupBy === 'menu_item') {
      d.units.forEach((u, i) => {
        const item = menuItems[i]
        if (item && u) add(String(item.id), item.name, u, u * item.price, i)
      })
    } else {
      const units = d.units.reduce((s, u) => s + u, 0)
      for (const [hour, share] of Object.entries(HOUR_PROFILE)) {
        const label = `${hour.padStart(2, '0')}:00`
        add(hour, { ar: label, en: label }, units * share, d.revenue * share, Number(hour))
      }
    }
  }
  for (const s of salesOf(db.state).filter((x) => x.sold_at.slice(0, 10) >= p.from && x.sold_at.slice(0, 10) <= p.to)) {
    const item = menuItems.find((m) => m.id === s.menu_item_id)
    if (!item) continue
    const date = s.sold_at.slice(0, 10)
    const hour = String(Number(s.sold_at.slice(11, 13)))
    if (groupBy === 'day') add(date, { ar: date, en: date }, s.qty, s.qty * s.unit_price, 0)
    else if (groupBy === 'menu_item') add(String(item.id), item.name, s.qty, s.qty * s.unit_price, menuItems.indexOf(item))
    else add(hour, { ar: `${hour.padStart(2, '0')}:00`, en: `${hour.padStart(2, '0')}:00` }, s.qty, s.qty * s.unit_price, Number(hour))
  }
  const list = [...rows.values()]
    .sort((a, b) => (groupBy === 'menu_item' ? b.revenue - a.revenue : groupBy === 'day' ? a.key.localeCompare(b.key) : a.order - b.order))
    .map((r) => ({ key: r.key, label: r.label, qty: Math.round(r.qty), revenue: round2(r.revenue) }))
  return {
    period: p,
    group_by: groupBy,
    rows: list,
    totals: { qty: list.reduce((s, r) => s + r.qty, 0), revenue: round2(list.reduce((s, r) => s + r.revenue, 0)) },
  }
}

// ---------- menu insights (Kasavana–Smith, per menu category) ----------
const NOTES: Record<MenuInsight['quadrant'], (name: LocalizedText) => LocalizedText> = {
  star: (n) => ({ ar: `${n.ar} مطلوب وربحه عالي: حافظ على الوصفة والسعر وخلّيه ظاهر بالمنيو.`, en: `${n.en} sells well and earns well: keep the recipe and price, keep it prominent.` }),
  plowhorse: (n) => ({ ar: `${n.ar} مطلوب بس ربحه قليل: جرّب ترفع السعر شوي أو تراجع كمية المواد الغالية بالوصفة.`, en: `${n.en} sells well but earns little: try a small price rise or review its costly ingredients.` }),
  puzzle: (n) => ({ ar: `${n.ar} ربحه عالي بس قليل الطلب: جرّب تبرزه أو تقترحه كطبق اليوم.`, en: `${n.en} earns well but sells little: promote it or feature it as a special.` }),
  dog: (n) => ({ ar: `${n.ar} قليل الطلب وربحه قليل: فكّر تعدّل وصفته أو تشيله من المنيو.`, en: `${n.en} sells little and earns little: rework it or consider removing it.` }),
}

export function menuInsights(p: Period): MenuInsights {
  const days = daysIn(p)
  const waste = new Map(breakdown(p, 'menu_item').rows.map((r) => [Number(r.key), r.cost]))
  const base = menuItems
    .map((item, i) => {
      const units = days.reduce((s, d) => s + (d.units[i] ?? 0), 0)
      const revenue = units * item.price
      const wasteCost = waste.get(item.id) ?? 0
      return { item, units, revenue, wasteCost, margin: revenue - units * item.food_cost - wasteCost }
    })
    .filter((r) => r.item.is_active && r.units > 0)

  const items: MenuInsight[] = []
  const categories = new Set<MenuCategory>(base.map((r) => r.item.category))
  for (const category of categories) {
    const group = base.filter((r) => r.item.category === category)
    const totalUnits = group.reduce((s, r) => s + r.units, 0)
    const avgMarginPerUnit = totalUnits ? group.reduce((s, r) => s + r.margin, 0) / totalUnits : 0
    // Popular when its share reaches 70% of an equal share (the classic menu-engineering rule).
    const popularShare = 0.7 / group.length
    for (const r of group) {
      const popular = totalUnits ? r.units / totalUnits >= popularShare : false
      const profitable = r.units ? r.margin / r.units >= avgMarginPerUnit : false
      const quadrant: MenuInsight['quadrant'] = popular ? (profitable ? 'star' : 'plowhorse') : profitable ? 'puzzle' : 'dog'
      items.push({
        menu_item: { id: r.item.id, name: r.item.name },
        units_sold: Math.round(r.units),
        revenue: round2(r.revenue),
        food_cost_pct: r.item.food_cost_pct,
        waste_cost: round2(r.wasteCost),
        contribution_margin: round2(r.margin),
        quadrant,
        note: NOTES[quadrant](r.item.name),
      })
    }
  }
  return { period: p, items: items.sort((a, b) => b.contribution_margin - a.contribution_margin) }
}

// ---------- CSV import ----------
export function templateHeader(kind: ImportKind): string[] {
  return parseCsv(importTemplate(kind))[0] ?? []
}

/** Minimal RFC 4180 parser: quotes, escaped quotes, CRLF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const src = text.replace(/^﻿/, '')
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += ch
  }
  if (cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

const IMPORT_KINDS: ReadonlySet<ImportKind> = new Set(['sales', 'purchases', 'waste', 'stock_counts', 'menu_items', 'recipes', 'ingredients'])

export function isImportKind(v: string): v is ImportKind {
  return IMPORT_KINDS.has(v as ImportKind)
}

const findIngredient = (ref: string) => {
  const r = ref.trim().toLowerCase()
  return ingredients.find((i) => String(i.id) === r || i.name.ar === ref.trim() || i.name.en.toLowerCase() === r)
}
const findMenuItem = (ref: string) => {
  const r = ref.trim().toLowerCase()
  return menuItems.find((m) => String(m.id) === r || m.name.ar === ref.trim() || m.name.en.toLowerCase() === r)
}

type RowError = ImportResult['errors'][number]
const rowError = (row: number, column: string | null, ar: string, en: string): RowError => ({ row, column, message: { ar, en } })

const importedStates = new WeakSet<MockState>()
export const hasImported = () => importedStates.has(db.state)

/** Validates every row first, then applies all (or only the valid ones with `partial`). */
export function importCsv(kind: ImportKind, text: string, partial: boolean): ImportResult {
  const expected = templateHeader(kind)
  const [header, ...rows] = parseCsv(text)
  const result = (inserted: number, skipped: number, errors: RowError[], committed: boolean): ImportResult => ({ kind, inserted, skipped, errors, committed })
  if (!header) return result(0, 0, [rowError(1, null, 'الملف فاضي', 'The file is empty')], false)
  const cols = header.map((h) => h.trim())
  const missing = expected.filter((c) => !cols.includes(c))
  if (missing.length) {
    return result(0, rows.length, [rowError(1, missing.join(', '), `أعمدة ناقصة: ${missing.join('، ')}`, `Missing columns: ${missing.join(', ')}`)], false)
  }

  const errors: RowError[] = []
  const actions: (() => void)[] = []
  const valid: boolean[] = []
  rows.forEach((cells, i) => {
    const rowNo = i + 2 // header is row 1
    const get = (c: string) => (cells[cols.indexOf(c)] ?? '').trim()
    const before = errors.length
    const need = (c: string, ok: boolean, ar: string, en: string) => {
      if (!ok) errors.push(rowError(rowNo, c, ar, en))
      return ok
    }
    const numberOf = (c: string, allowZero = false) => {
      const n = num(get(c))
      need(c, Number.isFinite(n) && (allowZero ? n >= 0 : n > 0), `"${c}" لازم يكون رقم ${allowZero ? '' : 'أكبر من صفر'}`.trim(), `"${c}" must be a ${allowZero ? '' : 'positive '}number`)
      return n
    }
    const ingredientCol = (c = 'ingredient') => {
      const ing = findIngredient(get(c))
      need(c, Boolean(ing), `المادة "${get(c)}" مش موجودة`, `Ingredient "${get(c)}" not found`)
      return ing
    }

    if (kind === 'waste') {
      const ing = ingredientCol()
      const qty = numberOf('qty')
      const reason = get('reason') as WasteReason
      const stage = get('stage') as WasteStage
      need('reason', reason in REASONS, `السبب "${reason}" مش معروف`, `Unknown reason "${reason}"`)
      need('stage', stage in STAGES, `المرحلة "${stage}" مش معروفة`, `Unknown stage "${stage}"`)
      actions.push(() => createWaste({ ingredient_id: ing?.id, qty, reason, stage, source: 'import', note: get('note') || undefined, logged_at: get('logged_at') || undefined }))
    } else if (kind === 'purchases') {
      const ing = ingredientCol()
      const qty = numberOf('qty')
      const unitCost = numberOf('unit_cost')
      actions.push(() => createPurchase({ ingredient_id: ing?.id, qty, unit_cost: unitCost, received_at: get('received_at') || undefined, expires_at: get('expires_at') || undefined, supplier_name: get('supplier_name') || undefined }))
    } else if (kind === 'stock_counts') {
      const ing = ingredientCol()
      const counted = numberOf('counted_qty', true)
      actions.push(() => createCount({ ingredient_id: ing?.id, counted_qty: counted, counted_at: get('counted_at') || undefined }))
    } else if (kind === 'sales') {
      const item = findMenuItem(get('menu_item'))
      need('menu_item', Boolean(item), `الصنف "${get('menu_item')}" مش موجود`, `Menu item "${get('menu_item')}" not found`)
      const qty = numberOf('qty')
      const price = get('unit_price') ? numberOf('unit_price', true) : undefined
      actions.push(() => createSales({ sold_at: get('sold_at') || undefined, lines: [{ menu_item_id: item!.id, qty, unit_price: price }] }))
    } else if (kind === 'ingredients') {
      actions.push(() =>
        createIngredient({
          name: { ar: get('name_ar'), en: get('name_en') },
          unit: get('unit') as Unit,
          category: get('category') as IngredientCategory,
          unit_cost: num(get('unit_cost')),
          shelf_life_days: num(get('shelf_life_days')),
          min_stock: num(get('min_stock') || '0'),
          safety_stock: num(get('safety_stock') || '0'),
          lead_time_days: num(get('lead_time_days') || '1'),
          pack_size: num(get('pack_size') || '1'),
        }),
      )
    } else if (kind === 'menu_items') {
      need('name_en', Boolean(get('name_ar') && get('name_en')), 'الاسم بالعربي والإنجليزي مطلوب', 'Arabic and English names are required')
      const price = numberOf('price')
      // A menu item needs a recipe: import its lines in recipes.csv after this file.
      actions.push(() => {
        const exists = findMenuItem(get('name_en'))
        if (exists) patchMenuItem(exists.id, { price, is_active: get('is_active') !== 'false' })
        else
          menuItems.push(
            withCosts({
              id: Math.max(0, ...menuItems.map((m) => m.id)) + 1,
              name: { ar: get('name_ar'), en: get('name_en') },
              category: get('category') as MenuCategory,
              price,
              is_active: get('is_active') !== 'false',
              is_prepped: get('is_prepped') === 'true',
              usual_prep_qty: null,
              recipe: [],
              food_cost: 0,
              food_cost_pct: 0,
            }),
          )
      })
      need('category', CATEGORY_KEYS().has(get('category') as MenuCategory), `القسم "${get('category')}" مش معروف`, `Unknown category "${get('category')}"`)
    } else {
      const item = findMenuItem(get('menu_item'))
      need('menu_item', Boolean(item), `الصنف "${get('menu_item')}" مش موجود`, `Menu item "${get('menu_item')}" not found`)
      const ing = ingredientCol()
      const qty = numberOf('qty')
      actions.push(() => {
        if (!item || !ing) return
        const { index } = findItem(item.id)
        const current = menuItems[index]!
        const lines = current.recipe.filter((l) => l.ingredient.id !== ing.id).map((l) => ({ ingredient_id: l.ingredient.id, qty: l.qty }))
        menuItems[index] = withCosts({ ...current, recipe: recipeLines([...lines, { ingredient_id: ing.id, qty }]) })
      })
    }
    valid.push(errors.length === before)
  })

  if (errors.length && !partial) return result(0, rows.length, errors, false)
  importedStates.add(db.state)
  let inserted = 0
  actions.forEach((apply, i) => {
    if (!valid[i]) return
    try {
      apply()
      inserted++
    } catch (err) {
      if (!(err instanceof MockError)) throw err
      valid[i] = false
      errors.push({ row: i + 2, column: null, message: err.body.error.message_localized ?? { ar: err.message, en: err.message } })
    }
  })
  return result(inserted, rows.length - inserted, errors, true)
}

/** Deletes every `data_source = seed` row (DATA_MODEL §10). Mock: history, seed waste, batches and recommendations. */
export function clearSeed(): ClearSeedResult {
  const state = db.state
  const seedWaste = state.waste.filter((w) => w.source === 'seed')
  const deleted = {
    sales: state.days.reduce((n, d) => n + d.units.filter((u) => u > 0).length, 0),
    waste_entries: seedWaste.length,
    inventory_batches: state.batches.length,
    stock_counts: state.days.length,
  }
  state.days = []
  state.waste = state.waste.filter((w) => w.source !== 'seed')
  state.batches = []
  state.recommendations = []
  return { deleted }
}

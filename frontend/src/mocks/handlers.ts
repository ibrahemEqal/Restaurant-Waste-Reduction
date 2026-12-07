import { delay, http, HttpResponse } from 'msw'
import type { ApiError, Health, MenuCategory, Settings, StockStatus, WasteCreate } from '@/api/types'
import {
  breakdown,
  createWaste,
  deleteWaste,
  expiring,
  inventory,
  MockError,
  overview,
  parseBreakdownBy,
  periodFrom,
  trend,
  wasteList,
} from './engine'
import { addDays, db, HISTORY_DAYS, resetState } from './fixtures/history'
import { ingredients, menuCategories, menuItems, restaurant } from './fixtures/seed'

/** Matches the API on any origin, e.g. `*\/api/v1/health`. */
const route = (path: string) => `*/api/v1${path}`

const query = (request: Request) => new URL(request.url).searchParams

function notFound(message: string) {
  const body: ApiError = { error: { code: 'not_found', message } }
  return HttpResponse.json(body, { status: 404 })
}

/** Runs a mock computation and turns a MockError into the contract's ApiError response. */
async function respond<T>(compute: () => T, status = 200, ms = 250) {
  await delay(ms)
  try {
    return HttpResponse.json(compute() as object, { status })
  } catch (err) {
    if (err instanceof MockError) return HttpResponse.json(err.body, { status: err.status })
    throw err
  }
}

export const handlers = [
  // ---------- 1. Meta ----------
  http.get(route('/health'), async () => {
    await delay(150)
    return HttpResponse.json<Health>({ status: 'ok', version: '1.1.0-mock', db: 'ok', llm: 'ok' })
  }),

  http.get(route('/settings'), async () => {
    await delay(150)
    const today = db.state.today
    return HttpResponse.json<Settings>({
      restaurant: { id: 1, name: restaurant.name },
      currency: 'ILS',
      timezone: 'Asia/Hebron',
      today,
      data_range: { from: addDays(today, -HISTORY_DAYS), to: addDays(today, -1) },
      data_sources: { seed: true, import: false, app: true },
    })
  }),

  http.post(route('/demo/reset'), async () => {
    await delay(400)
    resetState()
    return HttpResponse.json({ status: 'ok', seeded_at: new Date().toISOString() })
  }),

  // ---------- 2. Ingredients & inventory ----------
  http.get(route('/ingredients'), async () => {
    await delay(200)
    return HttpResponse.json({ items: ingredients, total: ingredients.length })
  }),

  http.get(route('/inventory'), ({ request }) =>
    respond(() => {
      const items = inventory((query(request).get('status') as StockStatus | null) ?? undefined)
      return { items, total: items.length }
    }),
  ),

  http.get(route('/inventory/expiring'), ({ request }) =>
    respond(() => {
      const items = expiring(Number(query(request).get('days') ?? 3) || 3)
      return { items, total: items.length }
    }),
  ),

  // ---------- 3. Menu ----------
  http.get(route('/menu-categories'), async () => {
    await delay(150)
    return HttpResponse.json({ items: menuCategories })
  }),

  http.get(route('/menu-items'), async ({ request }) => {
    await delay(200)
    const category = query(request).get('category') as MenuCategory | null
    const items = category ? menuItems.filter((m) => m.category === category) : menuItems
    return HttpResponse.json({ items, total: items.length })
  }),

  http.get(route('/menu-items/:id'), ({ params }) => {
    const item = menuItems.find((m) => m.id === Number(params.id))
    return item ? HttpResponse.json(item) : notFound(`Menu item ${String(params.id)} not found`)
  }),

  // ---------- 5. Waste ----------
  http.get(route('/waste'), ({ request }) => respond(() => wasteList(query(request)))),

  http.post(route('/waste'), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Partial<WasteCreate>
    return respond(() => createWaste(body), 201, 350)
  }),

  http.delete(route('/waste/:id'), async ({ params }) => {
    await delay(250)
    return deleteWaste(Number(params.id)) ? new HttpResponse(null, { status: 204 }) : notFound(`Waste entry ${String(params.id)} not found`)
  }),

  // ---------- 7. Analytics ----------
  http.get(route('/analytics/overview'), ({ request }) => respond(() => overview(periodFrom(query(request))), 200, 350)),

  http.get(route('/analytics/waste-breakdown'), ({ request }) =>
    respond(() => breakdown(periodFrom(query(request)), parseBreakdownBy(query(request).get('by')))),
  ),

  http.get(route('/analytics/waste-trend'), ({ request }) =>
    respond(() => trend(periodFrom(query(request)), query(request).get('interval') === 'week' ? 'week' : 'day')),
  ),

  // ---------- Not mocked yet ----------
  // Keep last: every other contract endpoint answers with a contract-shaped error
  // until its fixture lands, so pages show their error state.
  http.all(route('/*'), ({ request }) => {
    const body: ApiError = {
      error: {
        code: 'not_found',
        message: `Mock not implemented yet: ${request.method} ${new URL(request.url).pathname}`,
        message_localized: { ar: 'هاي البيانات لسا مش جاهزة بالنسخة التجريبية', en: 'This data is not mocked yet' },
      },
    }
    return HttpResponse.json(body, { status: 501 })
  }),
]

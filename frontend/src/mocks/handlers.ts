import { delay, http, HttpResponse } from 'msw'
import type { ApiError, Health, MenuCategory, Settings } from '@/api/types'
import { ingredients, menuCategories, menuItems, restaurant } from './fixtures/seed'

/** Matches the API on any origin, e.g. `*\/api/v1/health`. */
const route = (path: string) => `*/api/v1${path}`

const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

function daysAgo(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return isoDate(d)
}

function notFound(message: string) {
  const body: ApiError = { error: { code: 'not_found', message } }
  return HttpResponse.json(body, { status: 404 })
}

export const handlers = [
  // ---------- 1. Meta ----------
  http.get(route('/health'), async () => {
    await delay(150)
    return HttpResponse.json<Health>({ status: 'ok', version: '1.1.0-mock', db: 'ok', llm: 'ok' })
  }),

  http.get(route('/settings'), async () => {
    await delay(150)
    return HttpResponse.json<Settings>({
      restaurant: { id: 1, name: restaurant.name },
      currency: 'ILS',
      timezone: 'Asia/Hebron',
      today: daysAgo(0),
      data_range: { from: daysAgo(90), to: daysAgo(1) },
      data_sources: { seed: true, import: false, app: true },
    })
  }),

  http.post(route('/demo/reset'), async () => {
    await delay(400)
    return HttpResponse.json({ status: 'ok', seeded_at: new Date().toISOString() })
  }),

  // ---------- 2. Ingredients ----------
  http.get(route('/ingredients'), async () => {
    await delay(200)
    return HttpResponse.json({ items: ingredients, total: ingredients.length })
  }),

  // ---------- 3. Menu ----------
  http.get(route('/menu-categories'), async () => {
    await delay(150)
    return HttpResponse.json({ items: menuCategories })
  }),

  http.get(route('/menu-items'), async ({ request }) => {
    await delay(200)
    const category = new URL(request.url).searchParams.get('category') as MenuCategory | null
    const items = category ? menuItems.filter((m) => m.category === category) : menuItems
    return HttpResponse.json({ items, total: items.length })
  }),

  http.get(route('/menu-items/:id'), async ({ params }) => {
    const item = menuItems.find((m) => m.id === Number(params.id))
    return item ? HttpResponse.json(item) : notFound(`Menu item ${String(params.id)} not found`)
  }),

  // ---------- Not mocked yet ----------
  // Keep last: every other contract endpoint answers with a contract-shaped error
  // until its fixture lands (FE-1.5), so pages show their error state.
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

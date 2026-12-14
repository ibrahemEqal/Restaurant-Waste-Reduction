import { delay, http, HttpResponse } from 'msw'
import type { ApiError, Health, Ingredient, IotAssign, MenuCategory, MenuItem, MenuItemCreate, PurchaseCreate, SalesCreate, SalesGroupBy, Settings, SimulateRequest, StockCountCreate, StockStatus, WasteCreate } from '@/api/types'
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
import { advisorChat, advisorSuggestions, assignReading, discardReading, getConversation, iotReadings, parseWaste, simulateReading } from './assistant'
import {
  anomalies,
  consumption,
  consumptionDetail,
  demandForecast,
  forecastAccuracy,
  forecastStart,
  ingredientForecast,
  measureRecommendation,
  openAnomalyCount,
  purchasing,
  simulate,
  updateAnomaly,
  updateRecommendation,
} from './intelligence'
import { ingredients, menuCategories, menuItems, restaurant } from './fixtures/seed'
import { clearSeed, hasImported, createCount, createIngredient, createMenuItem, createPurchase, createSales, importCsv, isImportKind, menuInsights, patchMenuItem, putRecipe, salesSummary } from './catalog'
import { alerts, markAlert, report, wasteForecast } from './operations'
import { benchmarks, budgetAnalytics, getBudget, putBudget, supplierAnalytics, suppliers } from './business'
import { createRescueOffer, impact, patchRescueOffer, rescueOffers, rescuePartners } from './impact'
import { knowledgeDoc, knowledgeList } from './knowledge'
import { branchComparison, branches, createUser, listUsers, login, patchUser, userFromAuth } from './organization'
import { estimatePortion } from './portions'
import { createFeedback, feedbackAnalytics, feedbackInsights, listFeedback } from './feedback'
import {
  awardFeedback,
  createReward,
  createTransaction,
  customerCard,
  getRules,
  joinLoyalty,
  listMembers,
  listRewards,
  loginLoyalty,
  loyaltyAnalytics,
  memberDetail,
  patchReward,
  putRules,
} from './loyalty'
import { atRiskStock, createSpecial, dishIdeas, listSpecials, patchSpecial } from './atRisk'

/** Matches the API on any origin, e.g. `*\/api/v1/health`. */
const route = (path: string) => `*/api/v1${path}`

const query = (request: Request) => new URL(request.url).searchParams

function notFoundError(message: string) {
  return new MockError(404, { error: { code: 'not_found', message } })
}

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
      data_sources: { seed: db.state.days.length > 0, import: hasImported(), app: true },
    })
  }),

  http.post(route('/demo/reset'), async () => {
    await delay(400)
    resetState()
    return HttpResponse.json({ status: 'ok', seeded_at: new Date().toISOString() })
  }),

  http.post(route('/data/clear-seed'), () => respond(() => clearSeed(), 200, 500)),

  // ---------- 2. Ingredients & inventory ----------
  http.get(route('/ingredients'), async () => {
    await delay(200)
    return HttpResponse.json({ items: ingredients, total: ingredients.length })
  }),

  http.post(route('/ingredients'), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Partial<Ingredient>
    return respond(() => createIngredient(body), 201, 300)
  }),

  http.post(route('/inventory/purchases'), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Partial<PurchaseCreate>
    return respond(() => createPurchase(body), 201, 300)
  }),

  http.post(route('/inventory/counts'), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Partial<StockCountCreate>
    return respond(() => createCount(body), 201, 300)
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
    return HttpResponse.json({ items: menuCategories() })
  }),

  http.get(route('/menu-items'), async ({ request }) => {
    await delay(200)
    const category = query(request).get('category') as MenuCategory | null
    const active = query(request).get('is_active')
    const items = menuItems.filter((m) => (!category || m.category === category) && (active === null || String(m.is_active) === active))
    return HttpResponse.json({ items, total: items.length })
  }),

  http.get(route('/menu-items/:id'), ({ params }) => {
    const item = menuItems.find((m) => m.id === Number(params.id))
    return item ? HttpResponse.json(item) : notFound(`Menu item ${String(params.id)} not found`)
  }),

  http.post(route('/menu-items'), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Partial<MenuItemCreate>
    return respond(() => createMenuItem(body), 201, 350)
  }),

  http.patch(route('/menu-items/:id'), async ({ request, params }) => {
    const body = (await request.json().catch(() => ({}))) as Partial<MenuItem>
    return respond(() => patchMenuItem(Number(params.id), body))
  }),

  http.put(route('/menu-items/:id/recipe'), async ({ request, params }) => {
    const body = (await request.json().catch(() => ({}))) as { lines?: unknown }
    return respond(() => putRecipe(Number(params.id), body))
  }),

  // ---------- 4. Sales ----------
  http.get(route('/sales/summary'), ({ request }) =>
    respond(() => {
      const by = query(request).get('group_by') ?? 'day'
      const groupBy: SalesGroupBy = by === 'menu_item' || by === 'hour' ? by : 'day'
      return salesSummary(periodFrom(query(request)), groupBy)
    }),
  ),

  http.post(route('/sales'), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Partial<SalesCreate>
    return respond(() => createSales(body), 201, 300)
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

  http.post(route('/waste/parse'), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as { text?: unknown; lang?: unknown }
    return respond(() => parseWaste(body), 200, 600)
  }),

  // ---------- 6. IoT scale ----------
  http.get(route('/iot/readings'), ({ request }) =>
    respond(() => {
      const items = iotReadings(query(request).get('status'))
      return { items, total: items.length }
    }, 200, 120),
  ),

  http.post(route('/iot/readings/:id/assign'), async ({ request, params }) => {
    const body = (await request.json().catch(() => ({}))) as Partial<IotAssign>
    return respond(() => assignReading(Number(params.id), body), 201, 300)
  }),

  http.post(route('/iot/readings/:id/discard'), ({ params }) => respond(() => discardReading(Number(params.id)), 200, 200)),

  http.post(route('/iot/simulate'), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as { weight_kg?: unknown }
    return respond(() => simulateReading(body.weight_kg), 201, 300)
  }),

  // ---------- 7. Analytics ----------
  http.get(route('/analytics/overview'), ({ request }) =>
    respond(() => ({ ...overview(periodFrom(query(request))), open_anomalies: openAnomalyCount() }), 200, 350),
  ),

  http.get(route('/analytics/waste-breakdown'), ({ request }) =>
    respond(() => breakdown(periodFrom(query(request)), parseBreakdownBy(query(request).get('by')))),
  ),

  http.get(route('/analytics/waste-trend'), ({ request }) =>
    respond(() => trend(periodFrom(query(request)), query(request).get('interval') === 'week' ? 'week' : 'day')),
  ),

  http.get(route('/analytics/consumption'), ({ request }) => respond(() => consumption(periodFrom(query(request))), 200, 400)),

  http.get(route('/analytics/consumption/:id'), ({ request, params }) =>
    respond(() => consumptionDetail(Number(params.id), periodFrom(query(request)))),
  ),

  http.get(route('/analytics/menu-insights'), ({ request }) => respond(() => menuInsights(periodFrom(query(request))), 200, 400)),

  // ---------- 8. Anomalies ----------
  http.get(route('/anomalies'), ({ request }) =>
    respond(() => {
      const q = query(request)
      const items = anomalies().filter((a) => (!q.get('status') || a.status === q.get('status')) && (!q.get('severity') || a.severity === q.get('severity')))
      return { items, total: items.length }
    }),
  ),

  http.get(route('/anomalies/:id'), ({ params }) => {
    const item = anomalies().find((a) => a.id === Number(params.id))
    return item ? HttpResponse.json(item) : notFound(`Anomaly ${String(params.id)} not found`)
  }),

  http.patch(route('/anomalies/:id'), async ({ request, params }) => {
    const body = (await request.json().catch(() => ({}))) as { status?: unknown }
    return respond(() => updateAnomaly(Number(params.id), body.status))
  }),

  http.post(route('/anomalies/run'), () => respond(() => ({ created: 0, updated: anomalies().length }), 200, 800)),

  // ---------- 9. Forecast & purchasing ----------
  http.get(route('/forecast/demand'), ({ request }) =>
    respond(() => demandForecast(forecastStart(query(request).get('start')), Math.min(Number(query(request).get('days') ?? 7) || 7, 14)), 200, 400),
  ),

  http.get(route('/forecast/ingredients'), ({ request }) =>
    respond(() => ingredientForecast(forecastStart(query(request).get('start')), Math.min(Number(query(request).get('days') ?? 7) || 7, 14))),
  ),

  http.get(route('/forecast/accuracy'), ({ request }) =>
    respond(() => forecastAccuracy(Math.min(Number(query(request).get('days') ?? 14) || 14, 60))),
  ),

  http.get(route('/recommendations/purchasing'), ({ request }) =>
    respond(() => purchasing(Math.min(Math.max(Number(query(request).get('days') ?? 3) || 3, 1), 14)), 200, 400),
  ),

  // ---------- 10. Recommendations ----------
  http.get(route('/recommendations'), ({ request }) =>
    respond(() => {
      const status = query(request).get('status')
      const items = db.state.recommendations.filter((r) => !status || r.status === status)
      return { items, total: items.length }
    }),
  ),

  http.patch(route('/recommendations/:id'), async ({ request, params }) => {
    const body = (await request.json().catch(() => ({}))) as { status?: unknown }
    return respond(() => updateRecommendation(Number(params.id), body.status))
  }),

  http.post(route('/recommendations/:id/measure'), ({ params }) => respond(() => measureRecommendation(Number(params.id)), 200, 700)),

  // ---------- 11. Simulator ----------
  http.post(route('/simulate'), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Partial<SimulateRequest>
    return respond(() => simulate(body), 200, 500)
  }),

  // ---------- 12. Advisor ----------
  http.post(route('/advisor/chat'), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as { message?: unknown; lang?: unknown; conversation_id?: unknown }
    return respond(() => advisorChat(body), 200, 1200)
  }),

  http.get(route('/advisor/conversations/:id'), ({ params }) => respond(() => getConversation(Number(params.id)))),

  http.get(route('/advisor/suggestions'), ({ request }) => respond(() => advisorSuggestions(query(request).get('lang')), 200, 150)),

  // ---------- 13. Import ----------
  http.post(route('/import/:kind'), async ({ request, params }) => {
    const kind = String(params.kind)
    const form = await request.formData().catch(() => null)
    const file = form?.get('file')
    const text = file instanceof File ? await file.text() : ''
    return respond(
      () => {
        if (!isImportKind(kind)) throw notFoundError(`Unknown import kind ${kind}`)
        return importCsv(kind, text, query(request).get('partial') === 'true')
      },
      200,
      700,
    )
  }),

  // ---------- Proposed (STATUS → Requests for BE; src/api/proposed.ts) ----------
  http.get(route('/alerts'), ({ request }) => respond(() => alerts(query(request).get('status')), 200, 200)),

  http.patch(route('/alerts/:id'), async ({ request, params }) => {
    const body = (await request.json().catch(() => ({}))) as { read?: unknown }
    return respond(() => markAlert(String(params.id), body), 200, 150)
  }),

  http.get(route('/reports/summary'), ({ request }) =>
    respond(() => report(query(request).get('period'), query(request).get('date')), 200, 450),
  ),

  http.get(route('/forecast/waste'), ({ request }) => respond(() => wasteForecast(query(request).get('days')), 200, 350)),

  // Phase 6: suppliers, impact, rescue, budget, knowledge base, benchmarks.
  http.get(route('/suppliers'), () => respond(() => suppliers(), 200, 150)),

  http.get(route('/analytics/suppliers'), ({ request }) => respond(() => supplierAnalytics(periodFrom(query(request))), 200, 400)),

  http.get(route('/analytics/impact'), ({ request }) => respond(() => impact(periodFrom(query(request))), 200, 350)),

  http.get(route('/recommendations/use-it-up'), ({ request }) =>
    respond(() => atRiskStock(Math.min(7, Math.max(1, Number(query(request).get('days') ?? 3) || 3))), 200, 300),
  ),

  http.post(route('/recommendations/use-it-up/ideas'), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as { ingredient_ids?: unknown }
    return respond(() => dishIdeas(body), 200, 1400)
  }),

  http.get(route('/specials'), ({ request }) => respond(() => listSpecials(query(request).get('status')), 200, 150)),

  http.post(route('/specials'), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    return respond(() => createSpecial(body), 201, 250)
  }),

  http.patch(route('/specials/:id'), async ({ request, params }) => {
    const body = (await request.json().catch(() => ({}))) as { status?: unknown }
    return respond(() => patchSpecial(Number(params.id), body), 200, 250)
  }),

  http.get(route('/feedback'), ({ request }) => respond(() => listFeedback(query(request)), 200, 200)),

  http.post(route('/feedback'), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const customer = request.headers.get('X-Customer-Token')
    return respond(
      () => {
        const fb = createFeedback(body)
        // A signed-in loyalty customer earns points for rating (once a day).
        awardFeedback(customer)
        return fb
      },
      201,
      300,
    )
  }),

  http.post(route('/loyalty/join'), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    return respond(() => joinLoyalty(body), 201, 400)
  }),

  http.post(route('/loyalty/login'), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    return respond(() => loginLoyalty(body), 200, 400)
  }),

  http.get(route('/loyalty/me'), ({ request }) => respond(() => customerCard(request.headers.get('X-Customer-Token')), 200, 200)),

  http.get(route('/loyalty/members'), ({ request }) => respond(() => listMembers(query(request)), 200, 200)),

  http.get(route('/loyalty/members/:id'), ({ params }) => respond(() => memberDetail(Number(params.id)), 200, 200)),

  http.post(route('/loyalty/transactions'), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    return respond(() => createTransaction(body), 201, 300)
  }),

  http.get(route('/loyalty/rules'), () => respond(() => getRules(), 200, 150)),

  http.put(route('/loyalty/rules'), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    return respond(() => putRules(body), 200, 250)
  }),

  http.get(route('/loyalty/rewards'), () => respond(() => listRewards(), 200, 150)),

  http.post(route('/loyalty/rewards'), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    return respond(() => createReward(body), 201, 250)
  }),

  http.patch(route('/loyalty/rewards/:id'), async ({ request, params }) => {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    return respond(() => patchReward(Number(params.id), body), 200, 250)
  }),

  http.get(route('/analytics/loyalty'), ({ request }) => respond(() => loyaltyAnalytics(periodFrom(query(request))), 200, 300)),

  http.get(route('/analytics/feedback'), ({ request }) => respond(() => feedbackAnalytics(periodFrom(query(request))), 200, 300)),

  http.get(route('/feedback/insights'), ({ request }) => respond(() => feedbackInsights(periodFrom(query(request))), 200, 900)),

  http.get(route('/rescue/partners'), () => respond(() => rescuePartners(), 200, 150)),

  http.get(route('/rescue/offers'), ({ request }) => respond(() => rescueOffers(query(request).get('status')), 200, 200)),

  http.post(route('/rescue/offers'), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    return respond(() => createRescueOffer(body), 201, 300)
  }),

  http.patch(route('/rescue/offers/:id'), async ({ request, params }) => {
    const body = (await request.json().catch(() => ({}))) as { status?: unknown; partner_id?: unknown }
    return respond(() => patchRescueOffer(Number(params.id), body), 200, 200)
  }),

  http.get(route('/budget'), ({ request }) => respond(() => getBudget(query(request).get('month')), 200, 150)),

  http.put(route('/budget'), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as { amount?: unknown }
    return respond(() => putBudget(query(request).get('month'), body), 200, 250)
  }),

  http.get(route('/analytics/budget'), ({ request }) => respond(() => budgetAnalytics(query(request).get('month')), 200, 350)),

  http.get(route('/knowledge'), ({ request }) => respond(() => ({ items: knowledgeList(query(request).get('q')) }), 200, 150)),

  http.get(route('/knowledge/:id'), ({ params }) => respond(() => knowledgeDoc(String(params.id)), 200, 150)),

  http.get(route('/analytics/benchmarks'), ({ request }) => respond(() => benchmarks(periodFrom(query(request))), 200, 300)),

  // Phase 7: branches, sign-in and users, portion check.
  http.get(route('/branches'), () => respond(() => branches(), 200, 150)),

  http.get(route('/analytics/branches'), ({ request }) => respond(() => branchComparison(periodFrom(query(request))), 200, 400)),

  http.post(route('/auth/login'), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as { email?: unknown; password?: unknown }
    return respond(() => login(body), 200, 400)
  }),

  http.get(route('/me'), ({ request }) => respond(() => userFromAuth(request.headers.get('Authorization')), 200, 150)),

  http.get(route('/users'), ({ request }) => respond(() => listUsers(request.headers.get('Authorization')), 200, 200)),

  http.post(route('/users'), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    return respond(() => createUser(request.headers.get('Authorization'), body), 201, 300)
  }),

  http.patch(route('/users/:id'), async ({ request, params }) => {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    return respond(() => patchUser(request.headers.get('Authorization'), Number(params.id), body), 200, 200)
  }),

  http.post(route('/portions/estimate'), async ({ request }) => {
    const form = await request.formData().catch(() => null)
    const image = form?.get('image')
    const menuItemId = Number(form?.get('menu_item_id'))
    return respond(() => estimatePortion(menuItemId, image instanceof File ? image : null), 200, 1200)
  }),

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

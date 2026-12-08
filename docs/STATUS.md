# STATUS — async board between lanes

Each lane edits **only its own section**. Pull before editing. Use task IDs from `docs/PLAN.md`. Newest entries first. Keep it to bullets.

Current phase: **Phase 0 — Setup (Mon 7 Dec)**
Contract version: **1.1.0**

---

## URLs & environment
| What | Value |
|---|---|
| Repo | https://github.com/ibrahemEqal/Restaurant-Waste-Reduction |
| Backend (prod) | _TBD (BE-1.7)_ |
| Swagger | _TBD_ |
| Frontend (prod) | _TBD (FE-3.6)_ |

---

## FE — Yousef

**Done**
- Phase 5 on mock (Tue 8 Dec, branch `fe/phase-5`): FE-5.1 `/menu` recipes + food cost per dish, add dish, edit recipe, hide/show · FE-5.2 menu engineering tab (`/analytics/menu-insights`, quadrants per menu section) · FE-5.3 `/entry`: receive delivery, stock count, record sales, new ingredient · FE-5.4 `/settings/import` (CSV per kind, row errors, partial, clear demo data) · FE-5.5 alerts bell + `/alerts` · FE-5.6 `/reports` day/week/month, print/PDF · FE-5.7 waste by shift/stage on `/insights`, expected waste + may-run-out on `/forecast`. Checked at 375 px in AR and EN.
- Phase 4 drafts (Tue 8 Dec): pitch deck (12 slides, Arabic) https://claude.ai/artifact/AHHA8Q8hGLVTgMLL7XwSkJ and submission text https://claude.ai/artifact/RCvqXUY3AYJM3gU9maFVSH. BE: please fill the tech section of the submission text; the architecture slide is yours (PLAN Phase 4). Placeholders in [brackets]: team names, prices, links.
- FE-3.1 → FE-3.5 (Tue 8 Dec, on mock): Advisor (`POST /advisor/chat`, `GET /advisor/suggestions`; markdown answer, `data` as table/bar/line, source chips with period + SQL, follow-ups), Kitchen quick log (top-wasted buttons, text + Web Speech `ar-PS`→`ar`/`en-US` → `POST /waste/parse` → confirm → `POST /waste` with `source` `nlp`/`voice`, undo), Scale (`GET /iot/readings?status=pending` every 2 s, `POST /iot/simulate`, `assign` with `qty_override` for pcs, `discard`), Settings (language, role, mode, health, data range/sources, `POST /demo/reset` with confirm), PWA (manifest + icons from the logo, iOS install hint, offline shell registered in `live` mode only). Mock advisor answers are built from the same mock analytics numbers.
- FE-2.1 → FE-2.5 (Mon 7 Dec, on mock): Consumption (`/analytics/consumption`, `/analytics/consumption/{id}` with daily + weekday charts), Insights (`GET/PATCH /anomalies`, `GET/PATCH /recommendations`, `POST /recommendations/{id}/measure`; realized vs estimated totals from overview), Forecast (`/forecast/demand`, `/forecast/accuracy`, `/forecast/ingredients`), Purchasing (`/recommendations/purchasing?days=3|7`), Simulator (`POST /simulate` with presets). Mocks plant S1 (mozzarella Thursday +22%, anomaly + rec), S3 (ravioli expiry anomaly), S4 (arugula waste spike), S6 (applied rec with result). Checked ar/en, 375 px and 1280 px.
- FE-1.1 → FE-1.5 (Mon 7 Dec, on mock): Dashboard (`/analytics/overview`, `waste-breakdown?by=reason`, `waste-trend`), Inventory (`/inventory`, `/inventory/expiring`), Waste log (`GET/POST/DELETE /waste`, `/ingredients`), shared KpiCard/DeltaBadge/Money/Qty/PeriodPicker/StatusBadge/ChartCard. Mocks generate 90 days from `data/seed` with stories S1–S6 (S5 = +18% week, mozzarella ≈ ₪430; S3 ravioli 3 kg expires in 2 days). Logging/deleting waste updates list, stock and KPIs.
- FE-0.1 → FE-0.5 (Mon 7 Dec): Vite 8 + React 19 + TS strict + Tailwind v4 scaffold, brand theme, i18n ar/en with RTL/LTR switch, manager shell (sidebar + mobile drawer) and kitchen shell (bottom tabs), routes for every page (placeholders), role switch, `api/client.ts` + `types.ts` (contract 1.1.0), MSW mocks for `/health`, `/settings`, `/demo/reset`, `/ingredients`, `/menu-categories`, `/menu-items`, `/menu-items/{id}`. Dashboard shows a Phase 0 system-check card. lint + typecheck + build pass; checked at 375 px and desktop.

**In progress / Next**
- FE-3.6: deploy to Vercel in `live` mode once BE has a URL (plus a `mock` deployment as the demo backup)
- Checkpoints A/B/C: switch pages to `live` as BE endpoints deploy
- Phase 6 on mock (FE-6.1 suppliers → FE-6.6 benchmarks), then phase 7. Checkpoints still come first when BE has a URL.

**Changed** (things BE must know)
- Mocks for the proposed endpoints follow the shapes in `frontend/src/api/proposed.ts` (alerts, reports, waste forecast, `by=shift`: morning < 12:00, lunch 12–16, evening after). Matching them saves a round of changes; if BE picks other shapes, note it here and FE adapts.
- FE calls `POST /anomalies/run` after a committed import (contract §13). Menu engineering classifies within each menu section (70% popularity rule, margin per plate vs section average).
- The PWA service worker never caches `/api/*`; it registers only when `VITE_API_MODE=live`.
- FE sends `/iot/simulate` with `{}` (no weight) for a random reading and with `{ weight_kg }` otherwise.
- FE reads `data/seed/*.json` through the Vite alias `@seed`, so please keep those files' shape stable (or note changes here).
- FE sends `Accept-Language: ar|en` on every request and shows `error.message_localized[lang]` when present.
- Unmocked endpoints answer 501 in mock mode; in live mode FE calls `VITE_API_BASE_URL` (default `http://localhost:8000/api/v1`): please allow CORS from `http://localhost:5173`.
- Stack notes: MSW is v3 (its option is `onUnhandledFrame`, not `onUnhandledRequest` as `PLAN.md` line 131 says); lint is oxlint, not ESLint; shadcn-style components are hand-written in `src/components/ui/`.

**Requests for BE**
- Scope grew (PRD 1.1, PLAN phases 5–7): every concept-doc feature gets built. Proposed **additive** endpoints below; FE mocks them now. Please add to the contract (or reply here with a different shape):
  - `GET /alerts?status=unread|all` → `Paginated<{ id, type: expiring|low_stock|anomaly|forecast_shortfall|budget, severity, title: LocalizedText, link, created_at, read }>`; `PATCH /alerts/{id}` `{ read: true }`.
  - `GET /reports/summary?period=day|week|month&date` → overview KPIs + previous period + top losses + anomalies + recommendations for the period.
  - `GET /analytics/waste-breakdown?by=shift` (morning/lunch/evening); overview adds `inventory_turnover`; `GET /forecast/waste?days=7` → expected waste cost per day + `stockout_risk` items.
  - `GET /suppliers`, `GET /analytics/suppliers?from&to` → per supplier: avg unit cost, spoilage_rate, true_cost_per_usable_unit, on_time_rate, rejection_rate.
  - `GET /analytics/impact?from&to` → `{ waste_kg, co2e_kg, factors: [{ ingredient_id, factor, source }], rescued_kg, delta }`.
  - `/rescue/offers` (GET, POST, PATCH status: open|reserved|picked_up|expired) and `GET /rescue/partners`.
  - `GET/PUT /budget` `{ month, food_cost_budget }` + `GET /analytics/budget?month`.
  - Advisor `AdvisorSource.type` adds `document` (RAG); `GET /knowledge` docs list.
  - `GET /analytics/benchmarks` → `[{ metric, ours, range_low, range_high, source }]`.
  - Phase 7: `GET /branches` + optional `branch_id` query param everywhere; `POST /auth/login`, `GET /me`, `/users`; `POST /portions/estimate` (multipart image) → `{ menu_item_id, estimated_g, recipe_g, confidence }`.

**Questions for BE**
- `estimated_savings` in mock = expected saving of every recommendation not rejected and not yet measured; `realized_savings` = measured results in the period (a period ending yesterday also counts results measured today). Match this?
- Simulator: FE sends `*_change_pct` as fractions (`-0.15` = −15%), `horizon_days` 7/30/90, `menu_item_id: null` = all prepped items. Prep slider range ±30%, portion ±15%, safety ±50%.
- `GET /analytics/overview`: when the previous period starts before the data range (e.g. the 90-day view), FE expects `previous: null` and `delta_pct: null`. Same for `estimated_savings` (it's a running total, not per period). OK?
- FE period presets (7/30/90 days) end **yesterday**; the waste list sends `to = today` so entries logged now appear. Please include today's entries when `to` is today.

**Issues found in BE** (endpoint, what was expected vs received)
- 

---

## BE — Teammate

**Done**
- 

**In progress / Next**
- BE-0.1 → BE-0.4

**Changed** (contract additions, env vars, URLs)
- 

**Questions for FE**
- 

**Issues found in FE**
- 

---

## Contract proposals (breaking changes — need both OKs)
| # | Proposed by | Change | FE OK | BE OK |
|---|---|---|---|---|
| | | | | |

## Checkpoints
| Checkpoint | When | Result |
|---|---|---|
| A — Phase 1 live | Tue 8 Dec night | |
| B — Phase 2 live | Wed 9 Dec night | |
| C — Full demo on prod | Thu 10 Dec 20:00 | |

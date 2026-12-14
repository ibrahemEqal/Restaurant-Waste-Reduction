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
- Phase 10 on mock (Mon 14 Dec, branch `fe/phase-10`): FE-10.1 customer app `/c` (outside the staff shell: join with name + phone + consent, sign in by phone, card with code and tier, progress to next tier and reward, rewards, today's specials ×2, rate a dish for points, history) · FE-10.2 cashier `/loyalty/cashier` (find by code/phone/name, add bill + specials part with a points preview, redeem) · FE-10.3 `/loyalty` (members, active, repeat rate, member sales share, points given/redeemed, outstanding points in ₪ as an estimate, points from specials and ratings, weekly chart, tiers, top rewards) + `/loyalty/members` (search, tier filter, member detail) · FE-10.4 `/loyalty/rewards` (catalog with cost to us, add/edit/pause, rules form). Checked at 375 px in AR and EN. **Cut:** no SMS/OTP (phone sign-in is a labelled demo shortcut), no QR camera scan (cashier types the code), no points expiry job in the mock.
- Phase 9 on mock (Mon 14 Dec, branch `fe/phase-9`): FE-9.1 `/feedback` (average rating vs previous period, count, positive/negative %, weekly trend, star distribution, topics, rating per dish lowest first, comments with dish/sentiment/topic filters) · FE-9.2 AI advice cards (fix / watch / keep, comment count, average of those comments, quotes, period; plate returns of the dish's ingredients when the topic is portion) · FE-9.3 customer rating page `/rate` (no sign-in, `?src=qr`, `?dish=`) · FE-9.4 advisor answers rating questions with numbers, period and source. Checked at 375 px in AR and EN. **Cut:** CSV import of feedback (needs `feedback` in the contract's `ImportKind`; later).
- Phase 8 on mock (Mon 14 Dec, branch `fe/phase-8`): FE-8.1 `/use-it-up` (stock the forecast won't use before expiry, qty + ₪, dishes that use it with extra plates needed vs usual per day) · FE-8.2 "make it today's special" with optional discount, today's specials on the page and on the kitchen expiring tab · FE-8.3 AI dish ideas from at-risk stock (cost and price from the recipe, ~30% food cost), "add to menu as hidden draft" · FE-8.4 end a special → measured result. Checked at 375 px in AR and EN.
- Plan for phases 8–10 added to `PLAN.md` and PRD F30–F32 (use it up, feedback AI, loyalty card).
- Phase 7 on mock (Tue 8 Dec, branch `fe/phase-7`): FE-7.1 branch switcher in the header + `/branches` ranked by waste % (demo branches B and C are labelled demo) · FE-7.2 `/login` (mock demo accounts owner/manager/kitchen), user menu + sign out, role comes from the account, `/users` (owner only: invite, change role, disable) · FE-7.3 `/portions` experimental photo portion check (dish + photo → estimated vs recipe grams, confidence, extra cost per plate) · FE-7.4 ESP32 + HX711 firmware in `iot/waste_scale/` (not compiled yet: no Arduino toolchain on this machine) · FE-7.5 landing page `/welcome`. Checked at 375 px in AR and EN.
- Phase 6 on mock (Tue 8 Dec, branch `fe/phase-6`): FE-6.1 `/suppliers` (true cost per usable unit = price ÷ (1 − spoilage), scorecards; planted story: Valley Dairy mozzarella ₪36 with 12% spoilage vs Green Hills ₪38 with 3%) · FE-6.2 `/impact` (waste kg, CO₂e estimate per food group, rescued kg) · FE-6.3 `/rescue` (offer with 4 food-safety checks, reserve → collected takes stock out FEFO, partners) · FE-6.4 `/budget` (month budget, spend to date, projected month end, by category) · FE-6.5 `/knowledge` (8 bilingual SOP drafts) + advisor cites them as `document` sources linking to the page · FE-6.6 `/benchmarks`. Supplier and partner names are fictional. Checked at 375 px in AR and EN.
- Phase 5 on mock (Tue 8 Dec, branch `fe/phase-5`): FE-5.1 `/menu` recipes + food cost per dish, add dish, edit recipe, hide/show · FE-5.2 menu engineering tab (`/analytics/menu-insights`, quadrants per menu section) · FE-5.3 `/entry`: receive delivery, stock count, record sales, new ingredient · FE-5.4 `/settings/import` (CSV per kind, row errors, partial, clear demo data) · FE-5.5 alerts bell + `/alerts` · FE-5.6 `/reports` day/week/month, print/PDF · FE-5.7 waste by shift/stage on `/insights`, expected waste + may-run-out on `/forecast`. Checked at 375 px in AR and EN.
- Phase 4 drafts (Tue 8 Dec): pitch deck (12 slides, Arabic) https://claude.ai/artifact/AHHA8Q8hGLVTgMLL7XwSkJ and submission text https://claude.ai/artifact/RCvqXUY3AYJM3gU9maFVSH. BE: please fill the tech section of the submission text; the architecture slide is yours (PLAN Phase 4). Placeholders in [brackets]: team names, prices, links.
- FE-3.1 → FE-3.5 (Tue 8 Dec, on mock): Advisor (`POST /advisor/chat`, `GET /advisor/suggestions`; markdown answer, `data` as table/bar/line, source chips with period + SQL, follow-ups), Kitchen quick log (top-wasted buttons, text + Web Speech `ar-PS`→`ar`/`en-US` → `POST /waste/parse` → confirm → `POST /waste` with `source` `nlp`/`voice`, undo), Scale (`GET /iot/readings?status=pending` every 2 s, `POST /iot/simulate`, `assign` with `qty_override` for pcs, `discard`), Settings (language, role, mode, health, data range/sources, `POST /demo/reset` with confirm), PWA (manifest + icons from the logo, iOS install hint, offline shell registered in `live` mode only). Mock advisor answers are built from the same mock analytics numbers.
- FE-2.1 → FE-2.5 (Mon 7 Dec, on mock): Consumption (`/analytics/consumption`, `/analytics/consumption/{id}` with daily + weekday charts), Insights (`GET/PATCH /anomalies`, `GET/PATCH /recommendations`, `POST /recommendations/{id}/measure`; realized vs estimated totals from overview), Forecast (`/forecast/demand`, `/forecast/accuracy`, `/forecast/ingredients`), Purchasing (`/recommendations/purchasing?days=3|7`), Simulator (`POST /simulate` with presets). Mocks plant S1 (mozzarella Thursday +22%, anomaly + rec), S3 (ravioli expiry anomaly), S4 (arugula waste spike), S6 (applied rec with result). Checked ar/en, 375 px and 1280 px.
- FE-1.1 → FE-1.5 (Mon 7 Dec, on mock): Dashboard (`/analytics/overview`, `waste-breakdown?by=reason`, `waste-trend`), Inventory (`/inventory`, `/inventory/expiring`), Waste log (`GET/POST/DELETE /waste`, `/ingredients`), shared KpiCard/DeltaBadge/Money/Qty/PeriodPicker/StatusBadge/ChartCard. Mocks generate 90 days from `data/seed` with stories S1–S6 (S5 = +18% week, mozzarella ≈ ₪430; S3 ravioli 3 kg expires in 2 days). Logging/deleting waste updates list, stock and KPIs.
- FE-0.1 → FE-0.5 (Mon 7 Dec): Vite 8 + React 19 + TS strict + Tailwind v4 scaffold, brand theme, i18n ar/en with RTL/LTR switch, manager shell (sidebar + mobile drawer) and kitchen shell (bottom tabs), routes for every page (placeholders), role switch, `api/client.ts` + `types.ts` (contract 1.1.0), MSW mocks for `/health`, `/settings`, `/demo/reset`, `/ingredients`, `/menu-categories`, `/menu-items`, `/menu-items/{id}`. Dashboard shows a Phase 0 system-check card. lint + typecheck + build pass; checked at 375 px and desktop.

**In progress / Next**
- Phases 8–10 done on mock. Next: wire to BE endpoints as they land; PRs #9 → #10 → phase 10 PR merge in order.
- FE-3.6: deploy to Vercel in `live` mode once BE has a URL (plus a `mock` deployment as the demo backup)
- Checkpoints A/B/C: switch pages to `live` as BE endpoints deploy

**Changed** (things BE must know)
- Mocks for the proposed endpoints follow the shapes in `frontend/src/api/proposed.ts` (alerts, reports, waste forecast, `by=shift`: morning < 12:00, lunch 12–16, evening after). Matching them saves a round of changes; if BE picks other shapes, note it here and FE adapts.
- Phase 6 mock shapes are in `proposed.ts` too: `SupplierAnalytics`, `Impact`, `RescueOffer*`, `BudgetAnalytics`, `KnowledgeDoc`, `ProposedAdvisorSource`, `Benchmarks`. Budget spend = food cost of what was used (recipes + waste + unexplained), same basis as `actual_food_cost`; `month` is `YYYY-MM`. `POST /rescue/offers` answers 422 unless all four `safety_checks` are true and `qty` ≤ usable stock; `PATCH` to `picked_up` takes the qty out of stock FEFO; bad status moves answer 409.
- Emission factors in the impact mock: Poore & Nemecek (2018) global means via Our World in Data (cheese 23.9, milk 3.2, eggs 4.7, poultry 9.9, tomatoes 2.1, other veg 0.5, wheat 1.6, olive oil 5.4, citrus 0.4, other fruit 1.1, nuts 0.4, chocolate 46.7, coffee 28.5, cane sugar 3.2 kg CO₂e/kg). Salami counted as poultry (assumed; please confirm). BE: please check these against the source before the demo.
- Benchmark ranges in the mock are placeholders labelled "demo reference range — not cited yet" (`cited: false`). BE: replace with a published source or keep the label.
- Knowledge-base SOPs are demo drafts with conservative food-safety values (0–4 °C, 2 hours out of the fridge, reheat to 75 °C); the page says to review them with whoever owns food safety.
- FE calls `POST /anomalies/run` after a committed import (contract §13). Menu engineering classifies within each menu section (70% popularity rule, margin per plate vs section average).
- The PWA service worker never caches `/api/*`; it registers only when `VITE_API_MODE=live`.
- FE sends `/iot/simulate` with `{}` (no weight) for a random reading and with `{ weight_kg }` otherwise.
- FE reads `data/seed/*.json` through the Vite alias `@seed`, so please keep those files' shape stable (or note changes here).
- FE sends `Accept-Language: ar|en` on every request and shows `error.message_localized[lang]` when present.
- Unmocked endpoints answer 501 in mock mode; in live mode FE calls `VITE_API_BASE_URL` (default `http://localhost:8000/api/v1`): please allow CORS from `http://localhost:5173`.
- Phase 7 shapes are in `proposed.ts`: `Branch { id, name, city, is_demo }`, `BranchComparison { period, ranked_by: 'waste_pct', rows }`, `User { id, name, email, role: owner|manager|kitchen, branch_ids|null (null = all), status: active|invited|disabled, last_login_at }`, `LoginResponse { token, expires_at, user }`, `PortionEstimate { menu_item, estimated_g, recipe_g, diff_pct, status: ok|over|under, confidence, extra_cost_per_plate, model, experimental: true }`.
- FE now sends `Authorization: Bearer <token>` when signed in, and `branch_id` as a query param on every call when a branch is picked, except branchless paths (`/health`, `/settings`, `/demo`, `/auth`, `/me`, `/users`, `/branches`, `/analytics/branches`, `/knowledge`, `/rescue/partners`, `/suppliers`, catalog). No branch picked = all branches. Signed out still works (demo mode); a 401/403 from `/me` clears the token.
- Mock only: "all branches" = the main branch; demo branches B/C are fixed multiples of it. Demo users `*@demo.local` with password `demo` exist only in mock mode. Portion estimate in mock is a hash of the photo size (`model: mock-size-hash`), so it only demonstrates the flow.
- Firmware posts `POST /iot/readings` with header `X-Device-Token` and body `{ device_id, weight_kg }` once a weight is stable (±5 g for 1.5 s). BE: please accept this (or tell me your shape) and give the scale a device token.
- Phase 8 shapes are in `proposed.ts`: `UseItUp`, `UseItUpItem`, `UseItUpDish`, `Special`, `SpecialCreate`, `DishIdeas`. At-risk qty = same as `at_risk_qty` on `/inventory/expiring`. A special's `value_saved` counts only the qty that was at risk when it started (min(used, at_risk) × unit cost). Ideas: LLM proposes name/description/recipe from at-risk + available stock only; BE computes cost, price (≈30% food cost, rounded up) and food cost % in SQL. Mock ideas are templates (`model: mock-templates`).
- Phase 10 shapes are in `proposed.ts`: `LoyaltyMember`, `LoyaltyTransaction`, `LoyaltyReward`, `LoyaltyRules`, `CustomerCard`, `LoyaltySession`, `LoyaltyEarn`/`LoyaltyRedeem`, `LoyaltyTxResult`, `LoyaltyAnalytics`. Rules (defaults): 1 pt/₪, ×2 on today's specials, 10 pts per rating (once a day), 20 welcome pts, expiry 12 months after last visit, point value ₪0.04; tier by points earned in last 12 months (silver 500, gold 1500). Customer calls send `X-Customer-Token` (not the staff `Authorization`); staff never sees the full phone (`phone_masked`). `POST /feedback` with a customer token adds the rating points. Mock: 160 fictional members, 90 days of visits; demo member phone `0590000001`.
- Phase 9 shapes are in `proposed.ts`: `Feedback`, `FeedbackCreate`, `FeedbackAnalytics`, `FeedbackDish`, `FeedbackInsights`. Topics: `taste|portion|temperature|price|wait|service|cleanliness`; sentiment `positive|neutral|negative` (set by the model from the comment, or from the rating when there's no comment). Dishes need ≥ 5 ratings in the period to be listed. Advice rule in the mock: a dish's top negative topic with ≥ 4 comments and ≥ 15% of its ratings → `fix` (high if rating fell ≥ 0.3 or ≥ 30% of ratings); ≥ 5 wait complaints → `watch`; best dish with ≥ 8 ratings and ≥ 4.5 → `keep`. Live: same numbers in SQL, LLM writes title/advice and picks quotes. Mock ratings: ~1 per 12 plates sold, with stories (busiest pasta: portion too big; busiest pizza: cold in the last 14 days; busiest manakish: top rated; Thu/Fri evenings: long waits).
- Stack notes: MSW is v3 (its option is `onUnhandledFrame`, not `onUnhandledRequest` as `PLAN.md` line 131 says); lint is oxlint, not ESLint; shadcn-style components are hand-written in `src/components/ui/`.

**Requests for BE**
- Scope grew (PRD 1.1, PLAN phases 5–7): every concept-doc feature gets built. Proposed **additive** endpoints below; FE mocks them now. Please add to the contract (or reply here with a different shape):
  - `GET /alerts?status=unread|all` → `Paginated<{ id, type: expiring|low_stock|anomaly|forecast_shortfall|budget, severity, title: LocalizedText, link, created_at, read }>`; `PATCH /alerts/{id}` `{ read: true }`.
  - `GET /reports/summary?period=day|week|month&date` → overview KPIs + previous period + top losses + anomalies + recommendations for the period.
  - `GET /analytics/waste-breakdown?by=shift` (morning/lunch/evening); overview adds `inventory_turnover`; `GET /forecast/waste?days=7` → expected waste cost per day + `stockout_risk` items.
  - `GET /suppliers`, `GET /analytics/suppliers?from&to` → `{ period, suppliers: [{ supplier, purchased_value, deliveries, on_time_rate, rejection_rate, spoilage_rate }], comparisons: [{ ingredient, monthly_qty, options: [{ supplier, avg_unit_cost, spoilage_rate, true_cost_per_usable_unit, share }], best_supplier_id, monthly_saving_if_switched }] }`. Needs a supplier on purchases (contract already has `supplier_name`) and rejected qty at receiving.
  - `GET /analytics/impact?from&to` → `{ period, previous_period, waste_kg, co2e_kg, previous_waste_kg, previous_co2e_kg, rescued_kg, rescued_co2e_kg, rows: [{ ingredient, food_group, waste_qty, waste_kg, factor|null, co2e_kg|null }], factor_source }`.
  - `GET /rescue/offers?status` → `{ items, summary: { picked_up, rescued_kg, rescued_value } }`; `POST /rescue/offers` `{ ingredient_id, qty, pickup_by, partner_id?, note?, safety_checks }`; `PATCH /rescue/offers/{id}` `{ status: open|reserved|picked_up|expired, partner_id? }`; `GET /rescue/partners`.
  - `GET /budget?month`, `PUT /budget?month` `{ amount }` + `GET /analytics/budget?month` → `{ month, budget, spent_to_date, days_elapsed, days_in_month, projected_month_end, projected_variance, status: on_track|at_risk|over|no_budget, daily: [{ date, spend|null, cumulative|null, budget_line }], by_category }`.
  - `GET /knowledge?q`, `GET /knowledge/{id}` → `{ id, title, summary, tags, updated_at, body: LocalizedText (markdown: paragraphs, "- " lists, **bold**) }`; advisor `AdvisorSource.kind` adds `document` with `doc_id`.
  - `GET /analytics/benchmarks?from&to` → `{ period, segment, items: [{ metric: food_cost_pct|waste_pct|waste_per_meal|unexplained_pct, ours, unit, range_low, range_high, better, position, source, cited }] }`.
  - Phase 10: customer — `POST /loyalty/join` `{ name, phone, consent }` → `LoyaltySession` (409 if the phone exists); `POST /loyalty/login` `{ phone }` → `LoyaltySession` (please add OTP for real use); `GET /loyalty/me` (header `X-Customer-Token`) → `CustomerCard`. Staff — `GET /loyalty/members?q&tier&limit&offset` → `Paginated<LoyaltyMember>`; `GET /loyalty/members/{id}` → `{ member, transactions }`; `POST /loyalty/transactions` earn `{ member_id, kind:'earn', amount, special_amount? }` / redeem `{ member_id, kind:'redeem', reward_id }` → `LoyaltyTxResult` (409 when points or tier are short); `GET/PUT /loyalty/rules`; `GET/POST /loyalty/rewards`, `PATCH /loyalty/rewards/{id}`; `GET /analytics/loyalty?from&to` → `LoyaltyAnalytics`. Please also expire points (12 months without a visit) as `reason: 'expiry'` transactions.
  - Phase 9: `POST /feedback` `{ menu_item_id, rating 1–5, comment? (≤ 500), source?: app|qr|import }` (public, no auth; please rate-limit); `GET /feedback?from&to&menu_item_id&sentiment&topic&limit&offset` → `Paginated<Feedback>` newest first; `GET /analytics/feedback?from&to` → `FeedbackAnalytics`; `GET /feedback/insights?from&to` → `FeedbackInsights`. Advisor: a `feedback_summary` tool.
  - Phase 8: `GET /recommendations/use-it-up?days=1..7` → `UseItUp`; `GET /specials?status=active|ended`, `POST /specials` `{ menu_item_id, ingredient_id?, discount_pct (0–0.5), target_portions (1–500) }` (409 if the dish is already today's special), `PATCH /specials/{id}` `{ status: 'ended' }` → special with `result { portions_sold, qty_used, value_saved }` (409 if already ended); `POST /recommendations/use-it-up/ideas` `{ ingredient_ids? }` → `DishIdeas` (422 when nothing is at risk).
  - Phase 7: `GET /branches` → `Branch[]`; `GET /analytics/branches?from&to` → `BranchComparison`; optional `branch_id` on data endpoints. `POST /auth/login` `{ email, password }` → `LoginResponse` (401 `unauthorized`); `GET /me` → `User`; `GET /users`, `POST /users` `{ name, email, role, branch_ids }` (409 duplicate email), `PATCH /users/{id}` `{ role?, status?, branch_ids? }` (owner only, 403 otherwise; owner can't demote/disable self → 409). `POST /portions/estimate` multipart `menu_item_id` + `image` → `PortionEstimate`. `POST /iot/readings` from the device (see Changed).

**Questions for BE**
- `estimated_savings` in mock = expected saving of every recommendation not rejected and not yet measured; `realized_savings` = measured results in the period (a period ending yesterday also counts results measured today). Match this?
- Simulator: FE sends `*_change_pct` as fractions (`-0.15` = −15%), `horizon_days` 7/30/90, `menu_item_id: null` = all prepped items. Prep slider range ±30%, portion ±15%, safety ±50%.
- `GET /analytics/overview`: when the previous period starts before the data range (e.g. the 90-day view), FE expects `previous: null` and `delta_pct: null`. Same for `estimated_savings` (it's a running total, not per period). OK?
- FE period presets (7/30/90 days) end **yesterday**; the waste list sends `to = today` so entries logged now appear. Please include today's entries when `to` is today.

**Issues found in BE** (endpoint, what was expected vs received)
- 

---

## BE — Teammate

**Implemented on `be/core-inventory`, PR #8 (pending review/merge)**
- BE-0 / BE-1: FastAPI/Postgres/Alembic, shared catalog, 90-day balanced synthetic history (S1–S8), inventory/FEFO, sales, waste, consumption and financial analytics.
- BE-2.1 (baseline scope): `/forecast/demand`, `/forecast/ingredients`, `/forecast/accuracy`; frozen information boundary and walk-forward evaluation. Model is `same_weekday_4week_baseline`; XGBoost comparison is deferred.
- BE-2.2: `/recommendations/purchasing`, expiry-aware FEFO projection, safety stock, pack rounding and order-by dates; no inventory changes or automatic orders.
- BE-2.3: persisted consumption/waste/expiry anomalies; `/anomalies`, detail/status changes and `/anomalies/run`; reruns deduplicate and preserve decisions. Seed runs detection automatically; overview counts actual open rows.
- BE-2.4: recommendation list/actions/measurement. Pending → accepted → applied; invalid transitions and insufficient measurement history return 409. Repeated actions preserve timestamps.
- BE-2.5: `/simulate` uses fractional changes and reports baseline/scenario/deltas, lost sales, stock-out risk and explicit assumptions.
- BE-2.6: `/waste/parse` handles dialect, digits, grams, aliases, unit conflicts and missing fields. Optional structured LLM extraction validates before server pricing; failure falls back to rules. Parsing never saves.
- BE-3.1: advisor API, conversations/suggestions, read-only analytics tool calls, server-derived sources/table data, synthetic-data labels, bounded loop/deadline and unsupported-number rejection. OpenAI and local Ollama adapters use tested HTTP request/response formats; a live provider needs local configuration.
- Validation: 55 tests pass on PostgreSQL 16; migration upgrade/check/downgrade/re-upgrade and API smoke checks pass; ruff and formatting pass. Provider HTTP tests are simulated, not live billing/availability tests.

- Integration: stock-at-risk recommendations, daily specials, sales explicitly linked to an offer, and validated AI recipe drafts are connected in live mode. Feedback and loyalty remain mock-only.

**In progress / Next**
- Configure and verify a provider in the demo environment, then deployment. IoT, imports, trained model comparison and proposed auth/branches/business endpoints remain pending.

**Changed** (things FE must know)
- All core FE analytics/intelligence/forecast/purchasing/simulator/advisor routes now have matching APIs. No frontend/IoT code was changed by BE.
- Set `LLM_PROVIDER=ollama` and `LLM_MODEL` to an installed tag on port 11434. Start with `qwen2.5:1.5b` on an Intel Mac. OpenAI remains available with `LLM_PROVIDER=openai`, `LLM_MODEL`, and `LLM_API_KEY` on the backend. The general tool-calling advisor returns 503 `llm_unavailable` when its provider fails. Waste parsing falls back to rules. Health reflects the last observed provider response.
- With Ollama configured, waste-cost questions use the ledger directly. The waste-reduction question ranks recorded reasons for the same period as the previous waste result. It uses one short model request and returns a ledger-based kitchen action if that request fails.
- Open-ended Ollama chat uses a compact ledger summary and recent conversation turns in a single model request. Comparison, purchasing and expiry questions can include the corresponding read-only data. OpenAI selects read-only analytics tools for restaurant-specific facts, including waste by reason, and can answer general follow-ups without a tool or chart.
- `DATA_MODEL.md` corrects the simulator's `/100` typo: percentages are fractions (`-0.15` = −15%), matching the unchanged API contract. It also records the exact statistical detection and baseline interval methods. A gap is not proof of waste/theft; savings/forecasts/simulations remain estimates.
- Recommendation measurement needs complete before/after history. Demo mode may shorten a nonempty after window; results measured today stay outside periods ending yesterday.
- Baseline demand requires sales history (409 otherwise); ranges are heuristic. AI numeric checks are a guard, not proof of semantic correctness. Sources disclose synthetic records.
- The backend still supports one restaurant/branch: unknown `branch_id` values return 422 instead of incorrectly labeled figures. Authorization headers are accepted for FE compatibility, but do not provide authentication in the demo.
- Contract remains v1.2.0 (shift breakdown accepted earlier). Startup, configuration, actual scope and validation instructions: `backend/README.md`.

**Questions for FE**
- The additional phase 5–7 business proposals are not implemented yet. Please keep their mock/live scope clear; they must not be represented as live services.

**Issues found in FE**
- None added in this slice.

---

## Contract proposals (breaking changes — need both OKs)
| # | Proposed by | Change | FE OK | BE OK |
|---|---|---|---|---|
| | | | | |

## Submission build · 9 Dec 2026

- The submission branch combines the frontend, backend, shared seed data and optional scale firmware.
- Live: main branch, inventory, menu, sales, waste, reports, open-anomaly alerts, scale readings, forecast, recommendations, simulator and advisor.
- Mock: proposed login and multi-branch workflows, supplier, budget, impact, rescue, knowledge, benchmark, portion, CSV, waste forecast and menu engineering screens.
- The root README gives clean setup and demo steps. Synthetic records and demo-only screens are identified by mode.

## Checkpoints
| Checkpoint | When | Result |
|---|---|---|
| A — Phase 1 live | Tue 8 Dec night | |
| B — Phase 2 live | Wed 9 Dec night | |
| C — Full demo on prod | Thu 10 Dec 20:00 | |

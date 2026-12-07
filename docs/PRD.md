# PRD — WASTE (Hackathon MVP)

Version 1.0 · 7 Dec 2026 · Deadline 11 Dec 2026

## 1. Goal

Prove, end to end and with real numbers, that WASTE finds where a restaurant loses money, explains the likely cause, recommends an action, and estimates its financial effect. The judge should see this chain in under 5 minutes:

**sales come in → consumption is computed → waste is logged → a problem is detected → a recommendation is made → its effect is simulated and measured.**

The metric that matters is **profit**, not kilograms of waste. Every screen ties waste back to money (₪).

## 2. Users

| Persona | Device | Needs |
|---|---|---|
| **Manager / owner** (primary) | Laptop, iPhone | See losses in ₪, understand why, decide what to prep and buy, ask questions in Arabic |
| **Kitchen staff** | iPhone (PWA on home screen), shared tablet | Log waste in seconds: tap, speak, or put it on the scale |

No login in the MVP. A role switch (Manager / Kitchen) in the header changes the navigation. Single restaurant, single branch.

## 3. Scope

Priorities: **P0** must ship for the demo. **P1** ships if P0 is done. **P2** is pitched as roadmap only.

| # | Feature | Priority | Lane notes |
|---|---|---|---|
| F1 | Inventory & expiry (FEFO, expiring alerts) | P0 | BE batches + expiry; FE inventory page |
| F2 | Waste logging (manual form) with ₪ cost | P0 | |
| F3 | Recipe-based consumption: expected vs actual | P0 | The core analysis |
| F4 | Overview dashboard + KPIs | P0 | |
| F5 | Anomaly detection with likely-cause explanation | P0 | Rules + z-score; LLM only phrases it |
| F6 | Demand forecasting (per menu item, 7 days) | P0 | Baseline first, ML model second |
| F7 | AI Advisor chat (Arabic/English) grounded in data | P0 | Tool-calling over analytics functions |
| F8 | What-If Simulator | P0 | Deterministic model over history |
| F9 | Purchasing recommendations | P0 | Formula on forecast + stock |
| F10 | NLP waste logging (text → structured draft) | P1 | BE `/waste/parse`; FE voice via browser speech |
| F11 | Smart scale (IoT) — simulated in UI, real ESP32 if hardware is available | P1 | HTTP, not MQTT |
| F12 | Recommendation feedback loop (accept → measure) | P1 | |
| F13 | PWA install on iPhone (Add to Home Screen) | P1 | FE only |
| F14 | Menu engineering insights (star / plowhorse / puzzle / dog) | P1 | |
| F21 | Import real data from CSV (sales, purchases, waste, counts, menu, recipes) and clear the demo data | P1 | BE `/import/*`; FE simple upload page. Needed to switch from the 3-month demo data to Juthoor's real data after the hackathon |
| F15 | Supplier intelligence | P2 | Roadmap slide |
| F16 | Computer-vision portion control | P2 | Roadmap slide |
| F17 | Food rescue / donation marketplace | P2 | Roadmap slide |
| F18 | Carbon footprint | P2 | Roadmap slide |
| F19 | RAG over SOPs and storage guides | P2 | Only if F7 is done early |
| F20 | Multi-branch, Spark, benchmarking | P2 | Roadmap slide |

## 4. User stories and acceptance criteria (P0/P1)

### F1 Inventory & expiry
- As a manager, I see every ingredient with on-hand quantity, value in ₪, and status (ok / low / out).
- I see batches expiring in the next 3 days, sorted by expiry (FEFO), with the menu items that use each one.
- **Done when**: the fresh ravioli batch from the seed data (S3) shows as expiring in 2 days with a "feature Ravioli Gratin" suggestion.

### F2 Waste logging
- As kitchen staff, I log waste with ingredient, quantity, reason, stage, and optional note in ≤ 3 taps on a phone.
- The entry's cost is computed from the ingredient's unit cost and shown immediately.
- Reasons: `overproduction`, `expiration`, `spoilage`, `prep_error`, `customer_return`, `portioning_error`. Stages: `storage`, `prep`, `cooking`, `service`.
- **Done when**: a new entry appears in the waste list and the dashboard's waste cost increases by its cost.

### F3 Consumption analysis
- As a manager, I see for each ingredient, over a period: expected use (sales × recipe), actual use (counts + purchases), recorded waste, and the **unexplained** gap in qty, % and ₪.
- I can open one ingredient and see the daily series.
- The UI states that a gap is not necessarily waste (could be counting, recipe, or portion issues).
- **Done when**: mozzarella shows ~+25% variance on Thursdays (evening) in the seed data (S1).

### F4 Dashboard
- KPIs: total waste cost, waste % of food cost, food cost % of sales, waste per meal, expired stock value, forecast accuracy, estimated savings, realized savings. Each with a delta vs the previous period.
- Charts: waste cost trend, waste by reason, top 5 ingredients by waste cost.
- Period picker: 7 / 30 / 90 days.

### F5 Anomalies
- The system lists open anomalies with severity, the metric (observed vs expected), evidence bullets, a likely cause, and a suggested action, in AR and EN.
- The manager can acknowledge or resolve one.
- **Done when**: the seed "Thursday evening mozzarella" anomaly is detected automatically, not hard-coded.

### F6 Forecast
- For tomorrow and the next 7 days: predicted units per menu item with a range, compared with the usual prep quantity.
- Ingredient needs derived from the forecast and recipes, compared with stock.
- Forecast accuracy (MAPE) over the last 14 days, shown as a chart of predicted vs actual.

### F7 AI Advisor
- Chat in Arabic or English. Answers questions like: "ليش زاد الهدر هالأسبوع؟", "What costs me the most?", "What should I prep less of tomorrow?", "What expires soon?", "Compare this month to last month".
- Every answer shows its sources: which metric/query and which date range. Tables or a small chart when useful. Suggested follow-up questions.
- **Never** invents numbers; if data is missing it says so.

### F8 What-If Simulator
- Inputs: menu item (or all), prep change %, portion change %, safety stock change %, horizon (days).
- Outputs: baseline vs scenario for waste cost, food cost, revenue, profit, and stock-out risk; monthly saving; risk level with a plain-language note.
- **Done when**: −15% Margherita prep shows a saving and a non-zero stock-out risk; −50% shows high risk.

### F9 Purchasing
- For the next N days: forecast need, on hand, expiring-before-use, safety stock, recommended quantity, estimated cost, order-by date, and a one-line reason.
- Formula in `DATA_MODEL.md` §5.

### F10 NLP waste logging (P1)
- Staff type or say "رمينا نص كيلو موزريلا زايدة من تحضير العشا" and get a pre-filled form (ingredient, qty, unit, reason, stage, cost) to confirm. Missing fields are highlighted, never guessed silently.

### F11 Smart scale (P1)
- Kitchen screen shows "waiting for scale". A reading arrives (real device or the "simulate" button), the screen shows weight, staff picks ingredient + reason, and it's saved as waste with source `iot`.

### F12 Feedback loop (P1)
- Recommendations have status pending → accepted → applied; after applying, the system shows measured effect vs expected (seed contains one already-measured example).

### F13 PWA (P1)
- Installable from Safari → Share → Add to Home Screen; opens full screen with the Juthoor icon and splash color; kitchen screen works one-handed.

## 5. Non-functional
- Arabic first, full RTL; English LTR. Language toggle persists.
- Mobile-first for kitchen screens; desktop-first for analytics, but everything must work at 375 px width.
- API p95 < 800 ms for analytics on seed data (advisor excluded).
- Demo must work **offline from the internet except the LLM**: if the LLM is unavailable, advisor returns a clear error and `/waste/parse` falls back to a rule-based parser.
- A `POST /demo/reset` restores the seed state before each rehearsal.

## 6. Data
- The demo runs on **≈ 3 months (90 days) of synthetic data** for Juthoor's real 92-item menu (`data/seed/`, `docs/DATA_MODEL.md` §9), so every chart, forecast, anomaly and saving has history behind it.
- Real data replaces it later through CSV import (F21, `DATA_MODEL.md` §10) without code changes.

## 7. Out of scope for the MVP
Auth/multi-tenant, payments, real POS integration (we import seed/CSV), multi-branch, notifications by SMS/email, native iOS app.

## 8. Success criteria for the hackathon
1. The 5-scene demo in `DEMO_SCRIPT.md` runs live without a hiccup on the deployed URLs.
2. Every number on screen can be traced to data (advisor sources, consumption breakdown).
3. Judges see ML (forecast, anomaly), GenAI (advisor, NLP), IoT (scale), and a business model.

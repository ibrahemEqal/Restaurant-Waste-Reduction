# PRD — WASTE (Hackathon build)

Version 1.1 · 8 Dec 2026 · Deadline 11 Dec 2026

> **Change in 1.1:** the team builds **every feature in the concept doc**, not only the MVP. P2 features are no longer "roadmap slides only": they are built after P0 and P1, in the order of `PLAN.md` phases 5–7. P0 still comes first and is never cut.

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

Priorities: **P0** must ship for the demo. **P1** ships right after P0. **P2** is built after P1 (`PLAN.md` phases 6–7) and shown as "beta" where its data is estimated. Cut order if time runs out: P2 from the bottom of the table up, then P1; never P0.

| # | Feature | Priority | Concept doc | Lane notes |
|---|---|---|---|---|
| F1 | Inventory & expiry (FEFO, expiring alerts) | P0 | F1 | BE batches + expiry; FE inventory page |
| F2 | Waste logging (manual form) with ₪ cost | P0 | F2 | |
| F3 | Recipe-based consumption: expected vs actual | P0 | F3 | The core analysis |
| F4 | Overview dashboard + KPIs | P0 | §6 | |
| F5 | Anomaly detection with likely-cause explanation | P0 | F4 | Rules + z-score; LLM only phrases it |
| F6 | Demand forecasting (per menu item, 7 days) | P0 | F5 | Baseline first, ML model second |
| F7 | AI Advisor chat (Arabic/English) grounded in data | P0 | F7 | Tool-calling over analytics functions |
| F8 | What-If Simulator | P0 | F8 | Deterministic model over history |
| F9 | Purchasing recommendations | P0 | F6 | Formula on forecast + stock |
| F10 | NLP waste logging (text/voice → structured draft) | P1 | F2 | BE `/waste/parse`; FE voice via browser speech |
| F11 | Smart scale (IoT): simulated in UI + real ESP32 firmware | P1 | F9 | HTTP, not MQTT |
| F12 | Recommendation feedback loop (accept → measure) | P1 | §13 | |
| F13 | PWA install on iPhone (Add to Home Screen) | P1 | §13 | FE only |
| F14 | Menu & recipes page, food cost per meal, menu engineering (star / plowhorse / puzzle / dog) | P1 | §5 | BE `menu-insights` |
| F21 | Import real data from CSV and clear the demo data | P1 | – | BE `/import/*`; FE upload page |
| F22 | Data entry: receive purchases, stock counts, sales, new ingredients and menu items with recipes | P1 | F1 | Endpoints already in contract §2–§4 |
| F23 | Smart alerts center (expiring, low stock, anomalies, forecast shortfall) | P1 | §5 | New `GET /alerts` |
| F24 | Reports: daily / weekly / monthly summary, printable / PDF | P1 | §5, §6 | New `GET /reports/summary` |
| F25 | Staff & shift waste patterns (by stage and hour, never per person) | P1 | §5 | Reuses `waste-breakdown`; adds `by=shift` |
| F26 | Waste & stock-out forecast, inventory turnover KPI | P1 | F5, §6 | Additive fields on forecast/overview |
| F15 | Supplier intelligence: true cost after spoilage, on-time rate, rejection rate | P2 | F11 | New `/suppliers*` |
| F18 | Environmental impact: kg wasted, CO₂e with cited emission factors, kg rescued | P2 | F13 | New `GET /analytics/impact` |
| F17 | Food rescue & donation: offers for safe surplus, partner charities, rescued log | P2 | F12 | New `/rescue/*`; food-safety checklist required |
| F27 | Budget & cost control: monthly food-cost budget vs actual | P2 | §5 | New `/budget` |
| F19 | Knowledge base (RAG) over SOPs, storage guides and recipes; advisor cites documents | P2 | F7, §7 | pgvector; numbers still from SQL |
| F20 | Waste benchmarking against cited reference ranges | P2 | §5, §13 | New `GET /analytics/benchmarks` |
| F28 | Multi-branch: branch switcher, per-branch analytics, branch comparison | P2 | §5 | Optional `branch_id` on every list/analytics call |
| F29 | Users & roles (manager / kitchen / owner) with simple sign-in | P2 | §6 | Replaces the role switch when on |
| F30 | Use it up: dishes and daily specials from at-risk stock (expiring soon, large qty); AI ideas for new dishes | P2 | F1, F6 | New `/recommendations/use-it-up`, `/specials` |
| F31 | Customer feedback AI: ratings per dish, sentiment and topics, advice for management | P2 | F7 | New `/feedback*`; numbers from SQL, LLM summarizes |
| F32 | Loyalty card: customer app (card, points, rewards, specials, feedback) + management pages | P2 | – | New `/loyalty*`; bonus points on specials and feedback |
| F16 | Computer-vision portion check (photo → estimated portion vs recipe) — prototype | P2 | F10 | Clearly labeled experimental; estimate + confidence |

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

### F14 Menu & recipes (P1)
- Every menu item grouped by the 18 categories, with recipe lines, food cost per portion, food cost % of price, and its menu-engineering class with a one-line suggestion.

### F21 Import (P1)
- Upload a CSV per kind, see row-level errors, then clear the demo data in one click (with confirm).

### F22 Data entry (P1)
- Manager receives a purchase (qty, unit cost, supplier, expiry), records a stock count, records sales, adds an ingredient or a menu item with its recipe. Each change updates inventory and analytics.

### F23 Alerts (P1)
- A bell in the header with unread count; a list of alerts by type and severity, each linking to the page that explains it; mark read.

### F24 Reports (P1)
- Pick day / week / month; see sales, waste cost, food cost %, top losses, anomalies, recommendations and realized savings for the period, compared with the previous one; print or save as PDF.

### F25 Staff & shift patterns (P1)
- Waste by shift (morning / lunch / evening) and stage, with trends. Wording is about processes, never blames a person.

### F26 Waste & stock forecast (P1)
- Forecast page also shows expected waste cost for the next 7 days and items at risk of running out; dashboard adds inventory turnover.

### F15 Suppliers (P2)
- Per supplier: average price, spoilage rate of its batches, true cost per usable kg, on-time and rejection rate; best supplier per ingredient.

### F18 Impact (P2)
- Kg wasted, CO₂e estimate with the factor and its source shown, top contributors, kg rescued, trend vs previous period.

### F17 Food rescue (P2)
- Create an offer from surplus prepared food (qty, safe-until, discount or donation), pick a partner, mark picked up; rescued kg and ₪ feed the impact page. A food-safety checklist must be ticked first.

### F27 Budget (P2)
- Set a monthly food-cost budget; see spend to date, projected month-end, and variance.

### F19 Knowledge base (P2)
- List and read the restaurant's SOPs and storage guides; advisor answers about procedures cite the document, numbers still come from SQL.

### F20 Benchmarks (P2)
- Restaurant KPIs next to reference ranges for similar restaurants, each range with its source; "not enough data" when none exists.

### F28 Multi-branch (P2)
- Branch switcher in the header; every page filters by branch; a comparison page ranks branches by waste % and food cost %.

### F29 Users & roles (P2)
- Sign in; role decides navigation; owner manages users. Demo keeps a one-click demo user.

### F16 Portion check (P2, prototype)
- Upload or take a photo of a plated dish; see estimated portion weight vs recipe with a confidence level and an "experimental" label.

### F30 Use it up (P2)
- See ingredients that expire within N days with their qty and value; for each, menu items that use it, ranked by at-risk value used, with the portions needed vs forecast sales.
- Make a dish today's special (optional discount); kitchen sees today's specials; after it ends, see kg and ₪ saved.
- Ask for AI ideas for a new dish using only available stock; cost and price come from SQL; labelled "idea, chef to test".

### F31 Customer feedback AI (P2)
- Customers rate a dish 1–5 with an optional comment. Manager sees average, count, distribution and trend per dish, topics and filtered comments.
- AI advice per dish cites how many comments support it, quotes them, and shows the period. Links to waste where relevant ("portion too big" + high plate waste).

### F32 Loyalty card (P2)
- Customer signs up with phone + name (consent), gets a QR card, earns 1 point per ₪, double points on specials, points for feedback; tiers bronze / silver / gold; redeems rewards at the cashier.
- Manager sees members, active rate, repeat rate, points issued / redeemed and the ₪ liability; edits rewards and rules; cashier screen to earn and redeem.

## 5. Non-functional
- Arabic first, full RTL; English LTR. Language toggle persists.
- Mobile-first for kitchen screens; desktop-first for analytics, but everything must work at 375 px width.
- API p95 < 800 ms for analytics on seed data (advisor excluded).
- Demo must work **offline from the internet except the LLM**: if the LLM is unavailable, advisor returns a clear error and `/waste/parse` falls back to a rule-based parser.
- A `POST /demo/reset` restores the seed state before each rehearsal.

## 6. Data
- The demo runs on **≈ 3 months (90 days) of synthetic data** for Juthoor's real 92-item menu (`data/seed/`, `docs/DATA_MODEL.md` §9), so every chart, forecast, anomaly and saving has history behind it.
- Real data replaces it later through CSV import (F21, `DATA_MODEL.md` §10) without code changes.

## 7. Out of scope for the hackathon
Payments, real POS integration (we import seed/CSV), multi-tenant SaaS billing, notifications by SMS/email, native iOS app, Apache Spark. (Multi-branch and users moved into scope as F28 and F29.)

## 8. Success criteria for the hackathon
1. The 5-scene demo in `DEMO_SCRIPT.md` runs live without a hiccup on the deployed URLs.
2. Every number on screen can be traced to data (advisor sources, consumption breakdown).
3. Judges see ML (forecast, anomaly), GenAI (advisor, NLP), IoT (scale), and a business model.

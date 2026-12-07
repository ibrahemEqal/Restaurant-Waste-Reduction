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
- FE-1.1 → FE-1.5 (Mon 7 Dec, on mock): Dashboard (`/analytics/overview`, `waste-breakdown?by=reason`, `waste-trend`), Inventory (`/inventory`, `/inventory/expiring`), Waste log (`GET/POST/DELETE /waste`, `/ingredients`), shared KpiCard/DeltaBadge/Money/Qty/PeriodPicker/StatusBadge/ChartCard. Mocks generate 90 days from `data/seed` with stories S1–S6 (S5 = +18% week, mozzarella ≈ ₪430; S3 ravioli 3 kg expires in 2 days). Logging/deleting waste updates list, stock and KPIs.
- FE-0.1 → FE-0.5 (Mon 7 Dec): Vite 8 + React 19 + TS strict + Tailwind v4 scaffold, brand theme, i18n ar/en with RTL/LTR switch, manager shell (sidebar + mobile drawer) and kitchen shell (bottom tabs), routes for every page (placeholders), role switch, `api/client.ts` + `types.ts` (contract 1.1.0), MSW mocks for `/health`, `/settings`, `/demo/reset`, `/ingredients`, `/menu-categories`, `/menu-items`, `/menu-items/{id}`. Dashboard shows a Phase 0 system-check card. lint + typecheck + build pass; checked at 375 px and desktop.

**In progress / Next**
- Checkpoint A: switch Dashboard, Inventory, Waste to `live` once BE-1.2/1.4/1.5 are deployed
- Then Phase 2 pages (FE-2.1 consumption → FE-2.5 simulator)

**Changed** (things BE must know)
- FE reads `data/seed/*.json` through the Vite alias `@seed`, so please keep those files' shape stable (or note changes here).
- FE sends `Accept-Language: ar|en` on every request and shows `error.message_localized[lang]` when present.
- Unmocked endpoints answer 501 in mock mode; in live mode FE calls `VITE_API_BASE_URL` (default `http://localhost:8000/api/v1`): please allow CORS from `http://localhost:5173`.
- Stack notes: MSW is v3 (its option is `onUnhandledFrame`, not `onUnhandledRequest` as `PLAN.md` line 131 says); lint is oxlint, not ESLint; shadcn-style components are hand-written in `src/components/ui/`.

**Requests for BE**
- 

**Questions for BE**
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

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
- FE-0.1 → FE-0.5 (Mon 7 Dec): Vite 8 + React 19 + TS strict + Tailwind v4 scaffold, brand theme, i18n ar/en with RTL/LTR switch, manager shell (sidebar + mobile drawer) and kitchen shell (bottom tabs), routes for every page (placeholders), role switch, `api/client.ts` + `types.ts` (contract 1.1.0), MSW mocks for `/health`, `/settings`, `/demo/reset`, `/ingredients`, `/menu-categories`, `/menu-items`, `/menu-items/{id}`. Dashboard shows a Phase 0 system-check card. lint + typecheck + build pass; checked at 375 px and desktop.

**In progress / Next**
- FE-1.1 Dashboard KPIs → FE-1.5 mock fixtures for Phase 1 endpoints

**Changed** (things BE must know)
- FE reads `data/seed/*.json` through the Vite alias `@seed`, so please keep those files' shape stable (or note changes here).
- FE sends `Accept-Language: ar|en` on every request and shows `error.message_localized[lang]` when present.
- Unmocked endpoints answer 501 in mock mode; in live mode FE calls `VITE_API_BASE_URL` (default `http://localhost:8000/api/v1`): please allow CORS from `http://localhost:5173`.
- Stack notes: MSW is v3 (its option is `onUnhandledFrame`, not `onUnhandledRequest` as `PLAN.md` line 131 says); lint is oxlint, not ESLint; shadcn-style components are hand-written in `src/components/ui/`.

**Requests for BE**
- 

**Questions for BE**
- 

**Issues found in BE** (endpoint, what was expected vs received)
- 

---

## BE — Teammate

**Implemented on branch `be/core-inventory` (pending PR review/merge)**
- BE-0.1 → BE-0.3: FastAPI, uv lock, PostgreSQL 16 Compose, initial Alembic migration, bilingual contract-shaped errors, CORS, `/health`, `/settings`.
- BE-0.4 (catalog only): idempotent seed reads shared JSON: 49 ingredients, 92 menu items and recipes; preserves edits; advances PostgreSQL ID sequences.
- BE-1.2: ingredients CRUD, inventory/status filters, purchases, physical counts, expiry suggestions using a same-weekday baseline; FEFO and ingredient row locks.
- BE-1.3 (partial): menu/category CRUD, recipe replacement, atomic `POST /sales`; sales summary still pending.
- BE-1.4: waste list/filter/create/delete, cost snapshots and exact batch restoration on deletion.
- Validation: ruff + formatting; 13 tests pass on PostgreSQL 16, including concurrent stock deductions; migrations upgrade/check/downgrade/re-upgrade and API smoke check pass.

**In progress / Next**
- BE-1.1: historical 90-day operational seed and S1–S8 tests (catalog only exists today).
- BE-1.3: sales summary; BE-1.5/1.6: financial and consumption analytics.
- BE-1.7 deployment, forecasting, recommendations, simulator, AI and IoT remain pending.

**Changed** (things FE must know)
- Start instructions and implemented route inventory: `backend/README.md`. API contract is unchanged.
- `/health`, `/settings`, `/ingredients`, `/menu-categories`, `/menu-items`, `/inventory`, `/inventory/expiring`, purchases/counts, waste and `POST /sales` can use live mode.
- Catalog seed creates no stock/history. Record purchases before sales/waste. Counts are observations and do not overwrite batch stock.
- Waste defaults to the last 30 days ending yesterday; explicitly include today in filters after creating today's entry.
- Expiry demand is an estimate from recorded same-weekday history; no-history suggestions state that data is insufficient. `llm=unavailable`; `/demo/reset` and analytics are not implemented yet.
- Unimplemented routes return contract-shaped 404 responses. CORS defaults to `http://localhost:5173`.

**Questions for FE**
- Please continue feature pages against the existing contract; no frontend files were changed in this branch.

**Issues found in FE**
- None added in this slice.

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

# Frontend lane — CLAUDE.md

You are the Claude for the **frontend lane** (owner: Yousef). Root `CLAUDE.md` rules apply first. You edit only `frontend/` plus your own section of `docs/STATUS.md`.

## Stack (don't swap these)
React 19 · Vite · TypeScript (strict) · Tailwind CSS v4 · shadcn/ui · React Router · TanStack Query · react-hook-form + zod · i18next/react-i18next · Recharts · MSW 2 · vite-plugin-pwa · lucide-react. Package manager: **npm**.

## Commands
```bash
npm run dev          # http://localhost:5173
npm run lint
npm run typecheck    # tsc --noEmit
npm run build
npm run preview
```
Env (`frontend/.env.local`, copy from `.env.example`):
```
VITE_API_MODE=mock            # mock | live
VITE_API_BASE_URL=http://localhost:8000/api/v1
```

## Architecture rules
1. **Only `src/api/` talks to the network.** Components and pages use hooks from `src/api/hooks/` (TanStack Query). No `fetch` in components.
2. `src/api/types.ts` mirrors `docs/API_CONTRACT.md` **exactly** (copy the TS blocks). When the contract changes, update types, then mocks, then UI, in that order.
3. **Mocks**: `src/mocks/handlers.ts` implements every contract endpoint with fixtures in `src/mocks/fixtures/`. Fixtures import the real menu and ingredients from `data/seed/*.json` via the `@seed` Vite alias and add the planted stories S1–S8 from `docs/DATA_MODEL.md` §9 so the demo story is visible in mock mode. Mutations update in-memory state so flows work (log waste → list and KPIs change).
4. MSW starts only when `VITE_API_MODE=mock`. In `live` mode nothing is mocked; an endpoint BE hasn't built yet should show the error state, not crash.
5. API errors are parsed into the contract's `ApiError` and shown with `message_localized[lang]` when present.
6. Query keys: `['overview', from, to]`, `['waste', filters]`, etc. Invalidate related keys after mutations (waste → overview, waste, consumption, inventory).
7. All user-facing strings via `t()`. Add keys to **both** `ar.json` and `en.json` in the same commit.
8. Follow `docs/DESIGN_SYSTEM.md`: tokens in Tailwind theme, logical properties only, Western digits, money/percent/qty through `src/lib/format.ts`.
9. Feature folders: `src/features/<feature>/` holds the page, its components, and its local hooks. Shared UI goes to `src/components/common/`.

## Routes
| Path | Page | Role | Priority |
|---|---|---|---|
| `/` | Dashboard (KPIs, trend, breakdowns, alerts) | Manager | P0 |
| `/inventory` | Inventory + expiring batches | Manager | P0 |
| `/waste` | Waste log list + filters + add form | Manager | P0 |
| `/consumption` | Expected vs actual table + ingredient drill-down | Manager | P0 |
| `/insights` | Anomalies + recommendations (accept/reject/apply/measure) | Manager | P0 |
| `/forecast` | Demand forecast, accuracy chart, ingredient needs | Manager | P0 |
| `/purchasing` | Purchasing recommendations | Manager | P0 |
| `/advisor` | AI chat with sources and data blocks | Manager | P0 |
| `/simulator` | What-If sliders + baseline vs scenario | Manager | P0 |
| `/menu` | 92 menu items grouped by the restaurant's 18 categories, recipes, food cost % | Manager | P1 |
| `/kitchen` | Quick waste log (tap / type / speak) | Kitchen | P1 |
| `/kitchen/scale` | Waiting for scale → assign reading | Kitchen | P1 |
| `/settings` | Language, role, demo reset, API mode badge | Both | P1 |
| `/settings/import` | Upload CSV per kind, show `ImportResult` row errors, clear demo data | Manager | P1 |

## Definition of done (per page)
- Matches the contract types; works in **mock** mode; checked once in **live** mode when BE has the endpoint.
- Arabic RTL and English LTR both look right; no hard-coded strings.
- Works at 375 px width and at 1440 px.
- Loading, empty, and error states exist.
- `lint`, `typecheck`, `build` pass.

## Voice input (kitchen)
Use the browser Web Speech API (`webkitSpeechRecognition`, `lang = "ar-PS"` falling back to `"ar"`, or `"en-US"`). Send the transcript to `POST /waste/parse`, show the draft for confirmation, then `POST /waste` with `source: "voice"`. Hide the mic button when the API is unavailable (iOS Safari support varies) and keep typing available.

## Don'ts
- Don't touch `backend/`. Don't change `docs/API_CONTRACT.md` yourself: write a request in `docs/STATUS.md`.
- Don't compute business numbers in the UI that the API already returns (variance, KPIs, savings). Format, don't recalculate.
- Don't add a second UI kit, state library, or chart library.

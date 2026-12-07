# Architecture

## 1. Overview

```
 ┌──────────────────────────── frontend/ (Vercel) ────────────────────────────┐
 │ React 19 + Vite + TS · Tailwind · shadcn/ui · TanStack Query · i18next     │
 │ Pages: Dashboard · Inventory · Waste · Kitchen · Consumption · Insights    │
 │        Forecast · Purchasing · Advisor · Simulator · Menu · Settings       │
 │ MSW mocks (VITE_API_MODE=mock)  ⇄  live API (VITE_API_MODE=live)           │
 │ PWA: manifest + service worker (vite-plugin-pwa), iOS add-to-home-screen   │
 └───────────────────────────────┬────────────────────────────────────────────┘
                                 │ HTTPS JSON  /api/v1/*   (docs/API_CONTRACT.md)
 ┌───────────────────────────────▼──────────── backend/ (Render/Railway) ─────┐
 │ FastAPI (Python 3.12) · Pydantic v2 · SQLAlchemy 2 · Alembic               │
 │ routers/   → thin HTTP layer, matches the contract                         │
 │ services/  → analytics (consumption, KPIs), inventory (FEFO), purchasing   │
 │ ml/        → forecasting (baseline + XGBoost), anomaly detection           │
 │ ai/        → LLM client, advisor (tool calling), waste text parser         │
 │ simulate/  → What-If engine                                                │
 │ seed/      → 90-day synthetic dataset for Juthoor (reads data/seed/)       │
 └───────────────────────────────┬────────────────────────────────────────────┘
                                 │
                     PostgreSQL 16 (Docker locally; Render/Neon in cloud)

 ESP32 + HX711 scale (optional) ──HTTP POST /api/v1/iot/readings──► backend
```

## 2. Stack decisions

| Area | Choice | Why |
|---|---|---|
| FE framework | React 19 + Vite + TypeScript | Requested; fast dev server; simple static deploy |
| Routing | React Router (data/library mode) | Plain SPA |
| Styling | Tailwind CSS v4 + shadcn/ui (Radix) | Fast, RTL-friendly with logical properties |
| Server state | TanStack Query | Caching, polling (scale), mutations |
| Forms | react-hook-form + zod | Validation that mirrors contract enums |
| i18n | i18next + react-i18next | AR default, EN toggle, sets `dir` |
| Charts | Recharts | Simple, works RTL with a mirrored axis |
| Mocks | MSW 2 | FE independent from BE |
| PWA | vite-plugin-pwa | Manifest, icons, offline shell |
| Voice | Web Speech API (`SpeechRecognition`, `lang=ar`) in the browser | No BE dependency; falls back to typing |
| BE framework | FastAPI + Pydantic v2 | Auto OpenAPI at `/openapi.json` to check against the contract |
| DB | PostgreSQL 16 + SQLAlchemy 2 + Alembic | Real SQL for analytics and text-to-SQL |
| ML | pandas, scikit-learn, XGBoost | Forecast + anomaly; small data, fast |
| LLM | One `LLMClient` interface; provider set by env (`LLM_PROVIDER`, `LLM_MODEL`, `LLM_API_KEY`) | Use whichever API key the team has; swap without code changes |
| IoT | ESP32 + HX711 → HTTP POST | Simpler than MQTT for 4 days |
| Deploy | FE: Vercel · BE + DB: Render (or Railway) | Free tiers, git-based deploys |

Not used in the MVP (pitched as roadmap): Spark/RDDs, pgvector/RAG, MQTT broker, computer vision.

## 3. Folder layout

### frontend/
```
frontend/
├── CLAUDE.md
├── index.html
├── public/                # icons, apple-touch-icon, logo, splash
├── src/
│   ├── main.tsx
│   ├── app/               # router, providers (QueryClient, i18n, theme)
│   ├── api/
│   │   ├── client.ts      # fetch wrapper: base URL, errors, lang
│   │   ├── types.ts       # TS types mirroring API_CONTRACT.md
│   │   └── hooks/         # useOverview(), useWaste(), ... (TanStack Query)
│   ├── mocks/             # MSW handlers + fixtures (from contract examples)
│   ├── components/
│   │   ├── ui/            # shadcn components
│   │   └── common/        # KpiCard, Money, Qty, PeriodPicker, EmptyState...
│   ├── features/          # one folder per page/feature
│   │   ├── dashboard/ inventory/ waste/ kitchen/ consumption/
│   │   ├── insights/ forecast/ purchasing/ advisor/ simulator/ menu/ settings/
│   ├── i18n/              # ar.json, en.json, setup
│   ├── lib/               # format (money, dates), utils
│   └── styles/            # tailwind entry, tokens
├── .env.example           # VITE_API_MODE, VITE_API_BASE_URL
└── vite.config.ts
```

### backend/
```
backend/
├── CLAUDE.md
├── pyproject.toml          # uv
├── docker-compose.yml      # postgres:16
├── alembic/
├── app/
│   ├── main.py             # FastAPI app, CORS, routers under /api/v1
│   ├── config.py           # pydantic-settings
│   ├── db.py               # engine, session
│   ├── models/             # SQLAlchemy models (DATA_MODEL.md)
│   ├── schemas/            # Pydantic models = contract shapes
│   ├── routers/            # one file per contract section
│   ├── services/           # analytics, inventory, purchasing, recommendations
│   ├── ml/                 # forecast.py, anomaly.py
│   ├── ai/                 # llm.py, advisor.py, waste_parser.py, tools.py
│   ├── simulate/           # whatif.py
│   └── seed/               # generator + planted stories; `python -m app.seed`
├── artifacts/              # trained model files (git-ignored)
├── tests/
└── .env.example            # DATABASE_URL, LLM_*, CORS_ORIGINS, DEMO_MODE
```

### data/ (shared)
```
data/
├── seed/
│   ├── menu.json          # 92 real Juthoor items, categories, recipes (estimates)
│   ├── ingredients.json   # 49 ingredients
│   └── build.py           # edit recipes here, then run to regenerate JSON + docs/MENU.md
└── import-templates/      # CSV headers + example rows for real-data import
```
BE reads `data/seed/*.json` directly (`Path(__file__).parents[3] / "data/seed"`). FE imports them through a Vite alias `@seed` → `../data/seed` (Vercel includes files outside the root directory by default; keep that setting on).

## 4. Environments

| Variable | Lane | Example |
|---|---|---|
| `VITE_API_MODE` | FE | `mock` \| `live` |
| `VITE_API_BASE_URL` | FE | `http://localhost:8000/api/v1` |
| `DATABASE_URL` | BE | `postgresql+psycopg://waste:waste@localhost:5432/waste` |
| `CORS_ORIGINS` | BE | `http://localhost:5173,https://<fe>.vercel.app` |
| `LLM_PROVIDER` / `LLM_MODEL` / `LLM_API_KEY` | BE | provider of choice |
| `DEMO_MODE` | BE | `true` enables `POST /demo/reset` |
| `IOT_DEVICE_TOKEN` | BE | shared secret header for the scale |

## 5. Deployment

- **Backend** deploys first (end of Phase 1) so the URL exists early. Render web service from `backend/` with a Render Postgres; start command runs migrations then `uvicorn`. Seed once via `POST /demo/reset`.
- **Frontend** on Vercel, root directory `frontend/`, env `VITE_API_MODE=live`, `VITE_API_BASE_URL=<render url>/api/v1`. SPA rewrite to `index.html`.
- Post the URLs in `docs/STATUS.md` → **Changed**.

## 5.1 Checking the contract against reality

When BE is live, FE runs:
```bash
npx openapi-typescript <BE_URL>/openapi.json -o /tmp/be-types.ts
```
and compares with `src/api/types.ts`. Differences are bugs on whichever side disagrees with `API_CONTRACT.md`.

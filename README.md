# WASTE — Restaurant Waste Reduction & Intelligence System

> Know your waste. Control your cost. Maximize your profit.
> اعرف هدرك. تحكّم بتكلفتك. ضاعف ربحك.

WASTE is an AI-powered web platform (installable on iPhone as a PWA) that shows a restaurant **where it loses money**, **predicts losses before they happen**, and **recommends decisions to prevent them**. The demo restaurant is **جذور Juthoor Café & Pizzeria**, with its real 92-item menu and 3 months of synthetic operating data.

<img src="docs/assets/juthoor-logo.png" width="160" alt="Juthoor logo" />

## Repo layout

```
.
├── CLAUDE.md              # Shared rules for both developers' Claude sessions
├── docs/
│   ├── PLAN.md            # Execution plan: phases, two lanes, dates  ← start here
│   ├── COLLABORATION.md   # How we work together (Arabic)
│   ├── STATUS.md          # Live async status board between lanes
│   ├── PRD.md             # Product requirements, P0/P1/P2 scope
│   ├── API_CONTRACT.md    # FE ↔ BE contract (source of truth)
│   ├── DATA_MODEL.md      # Tables, formulas, seed data stories
│   ├── ARCHITECTURE.md    # Stack, folders, deployment
│   ├── DESIGN_SYSTEM.md   # Brand colors, type, RTL, components
│   ├── DEMO_SCRIPT.md     # 5-scene judge demo
│   ├── MENU.md            # Juthoor menu, ingredients, recipes (readable)
│   └── assets/
├── data/
│   ├── seed/              # menu.json + ingredients.json (shared source of truth) + build.py
│   └── import-templates/  # CSV templates for loading real data later
├── frontend/              # React + Vite + TS + PWA   (Yousef)
├── backend/               # FastAPI + PostgreSQL + ML (Teammate)
└── iot/                   # ESP32 + HX711 scale firmware, optional (Yousef)
```

## Quick start (once scaffolded)

Frontend:
```bash
cd frontend && npm install && npm run dev
```

Backend:
```bash
cd backend && docker compose up -d db && uv sync && uv run alembic upgrade head && uv run python -m app.seed && uv run fastapi dev app/main.py
```

- Frontend: http://localhost:5173 (mock mode by default; set `VITE_API_MODE=live` to use the backend)
- Backend API: http://localhost:8000/api/v1 — Swagger UI at http://localhost:8000/docs

## Team

| Lane | Person | Folder |
|---|---|---|
| Frontend + PWA + demo | Yousef | `frontend/` |
| Backend + data + ML + AI | Teammate | `backend/` |

Deadline: **11 December 2026**.

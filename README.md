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

## نسخة التسليم · Submission build

### العرض السريع / Interactive demo

شغّل الواجهة ببيانات تجريبية مستقلة لعرض الصفحات والمزايا المقترحة.

```sh
cd frontend
npm ci
VITE_API_MODE=mock npm run dev -- --port 5174 --strictPort --bypass-lock
```

Open http://localhost:5174. This mode includes the illustrative multi-branch, role, suppliers, budget, rescue, benchmark, impact, knowledge, photo and CSV screens. Its data resets on reload. Demo account details appear on the sign-in screen.

### التشغيل المتكامل / Live demo with the backend

Use Node.js 22.12+ or 24, uv with Python 3.12, and Docker Compose. Start from a clean database for the synthetic competition demo.

```sh
cd backend
cp -n .env.example .env
docker compose up -d --wait db
uv sync --frozen --python 3.12
uv run alembic upgrade head
uv run python -m app.seed
uv run fastapi dev app/main.py
```

In a second terminal from the repository root:

```sh
cd frontend
npm ci
VITE_API_MODE=live VITE_API_BASE_URL=http://localhost:8000/api/v1 npm run dev -- --port 5173 --strictPort --bypass-lock
```

- **App**: http://localhost:5173. **API and Swagger**: http://localhost:8000/docs.
- For OpenAI, set `LLM_PROVIDER=openai`, `LLM_MODEL=gpt-5.4-mini` and your own `LLM_API_KEY` in `backend/.env`, then restart the backend. See [provider setup](backend/README.md#intelligence-and-ai-configuration).
- To enable the scale simulator and demo reset, set `DEMO_MODE=true` in `backend/.env` on a disposable demo database only. Reset replaces the demo database's application data. The physical scale integration needs `IOT_DEVICE_TOKEN`; ESP32 hardware testing is separate.
- Live mode uses a single restaurant, with working inventory, menu, sales, waste, consumption, reports, alerts, forecasts, recommendations, simulator, advisor and scale workflow. The seeded operating numbers are synthetic. Use this setup on localhost or a trusted demo network. Production authentication and the experimental screens are outside this build's live scope.
- The release contains source and lockfiles. Local environment files, keys, dependencies and database data are kept out of the archive.

### استغل المخزون / Use it up

In live mode, open **Use it up** to see batches forecast to remain before expiry, with suggested dishes and portions. Create a special and open **Data entry → Sales**. Select its dish and check **Record as a special sale** to apply the saved offer price and record the sale at the current time. Open **Use it up** and end the special to see tagged portions and the ingredient quantities calculated from recipes at sale time. The displayed stock value estimates use of the at-risk quantity captured when the offer started. It is not a causal estimate of avoided waste.

Dish ideas use the configured AI provider, validate ingredients against current stock and calculate food cost locally. Save a draft to keep it hidden until the kitchen reviews it. Feedback and loyalty remain available in mock mode.

### تجربة التسليم / Demo path

1. افتح لوحة التحكم، بدّل الفترة من 30 إلى 7 أيام وراجع تكلفة الهدر.
2. من صفحة إدخال البيانات سجّل توريدًا، ثم سجّل هدرًا وراجِع التغيير في المخزون والتقرير.
3. افتح التنبيهات والتوصيات، وجرّب محاكي القرارات.
4. اسأل المساعد «كم تكلفة الهدر المسجّل آخر 7 أيام؟» ثم «كيف أقلل الهدر في الموزاريلا؟».

Validate with `npm run lint && npm run typecheck && npm run build` in `frontend/` and `uv run ruff check . && uv run pytest` in `backend/`.

## Team

| Lane | Person | Folder |
|---|---|---|
| Frontend + PWA + demo | Yousef | `frontend/` |
| Backend + data + ML + AI | Teammate | `backend/` |

Deadline: **11 December 2026**.

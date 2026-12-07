# Backend lane — CLAUDE.md

You are the Claude for the **backend lane** (owner: the teammate). Root `CLAUDE.md` rules apply first. You edit only `backend/` plus your own section of `docs/STATUS.md`, and you may make **additive** contract changes as described in root Rule 2.

## Stack (don't swap these)
Python 3.12 · FastAPI · Pydantic v2 · SQLAlchemy 2 (sync is fine) · Alembic · PostgreSQL 16 (Docker) · psycopg 3 · pandas · scikit-learn · XGBoost · pytest · ruff · **uv** for packages.

## Commands
```bash
docker compose up -d db
uv sync
uv run alembic upgrade head
uv run python -m app.seed            # deterministic 90-day Juthoor dataset from data/seed/
uv run fastapi dev app/main.py       # http://localhost:8000/docs
uv run pytest
uv run ruff check . && uv run ruff format .
```
Env (`backend/.env`, copy from `.env.example`): `DATABASE_URL`, `CORS_ORIGINS`, `LLM_PROVIDER`, `LLM_MODEL`, `LLM_API_KEY`, `DEMO_MODE`, `IOT_DEVICE_TOKEN`.

## Architecture rules
1. All routes under `/api/v1`. One router file per contract section (`meta`, `inventory`, `menu`, `sales`, `waste`, `iot`, `analytics`, `anomalies`, `forecast`, `recommendations`, `simulate`, `advisor`).
2. **Pydantic schemas in `app/schemas/` mirror `docs/API_CONTRACT.md` exactly**: field names, enums (as `Literal`/`StrEnum`), nullability, `LocalizedText = {ar, en}`. Every route declares `response_model`.
3. Routers stay thin. Logic lives in `app/services/`, `app/ml/`, `app/ai/`, `app/simulate/` and is unit-testable without HTTP.
4. One global exception handler returns the contract's `ApiError` shape for every non-2xx (including FastAPI validation errors → `validation_error`).
5. Business formulas are exactly those in `docs/DATA_MODEL.md` §2–§8. If you change one, update DATA_MODEL.md in the same PR and tell FE in STATUS.md.
6. Percentages are fractions (`0.28`). Money rounded to 2 decimals at the API boundary. Generated Arabic text uses **Western digits**.
7. CORS from `CORS_ORIGINS`. `POST /demo/reset` and `POST /iot/simulate` without token only when `DEMO_MODE=true`.

## Seed data is part of the product
The generator reads `data/seed/menu.json` and `data/seed/ingredients.json` (never hard-code the menu) and implements the demand model in `docs/DATA_MODEL.md` §9. Every generated row has `data_source = 'seed'` so it can be cleared later (§10).
`app/seed/` must produce the planted stories S1–S8 from `docs/DATA_MODEL.md` §9 with a fixed random seed, relative to today's date. Add a test per story (e.g. "mozzarella Thursday-evening variance ≥ 20%", "ravioli batch expires in 2 days", "consumption_spike anomaly for mozzarella is detected"). These tests protect the demo.

## ML
- Forecast: baseline (same weekday, 4-week mean) **and** XGBoost; evaluate both on the last 14 days; serve the better; expose both MAPEs in `/forecast/accuracy`. Train at seed time and on `POST /anomalies/run`; persist to `artifacts/`; never train inside a request.
- Anomalies: statistical rules in `app/ml/anomaly.py` as specified; template explanations in AR/EN; dedupe by `fingerprint`.

## LLM / AI
- `app/ai/llm.py` exposes one interface (`complete(messages, tools?, json_schema?)`); provider and model come from env. Timeout 20 s; on failure raise a typed error → `503 llm_unavailable`.
- **Advisor = tool calling, not free text.** Give the model tools that wrap the analytics services: `get_overview`, `get_waste_breakdown`, `get_consumption`, `get_anomalies`, `get_forecast`, `get_expiring`, `get_purchasing`, `compare_periods`, and `run_readonly_sql` (last resort). Every number in the answer must come from a tool result; build `sources` from the tools actually called. System prompt: answer in the user's `lang`, short, money-first, say "likely" for causes, state the period.
- `run_readonly_sql` safety: separate read-only DB role, single `SELECT` statement only (parse and reject anything else), whitelist of tables/views, `LIMIT 200` enforced, `statement_timeout = 3s`. Return the SQL in `sources[].sql`.
- `/waste/parse`: LLM with a JSON schema (ingredient matched against our ingredient list incl. spellings and dialect like "موزريلا"/"موزاريلا", "جبنة عربي"/"عكاوي", "بندورة"/"طماطم", "عجينة"/"عجين"); fallback rule-based parser (regex for numbers incl. "كيلو ونص", "نص كيلو", Arabic-Indic digits; keyword map for reasons/stages) so the feature works without the LLM.

## Definition of done (per endpoint)
- Response validates against the schema and matches the contract example shape.
- pytest covers the happy path + one error path.
- Visible and runnable in Swagger UI with seed data.
- Listed under `Done` in `docs/STATUS.md`.

## Deploy (end of Phase 1, then on every merge)
Render web service rooted at `backend/`: build `uv sync --frozen`, start `uv run alembic upgrade head && uv run uvicorn app.main:app --host 0.0.0.0 --port $PORT`. Render Postgres. After the first deploy, call `POST /api/v1/demo/reset` and post the URL in STATUS.md.

## Don'ts
- Don't touch `frontend/`. Don't make breaking contract changes alone.
- Don't let the LLM write to the DB or invent numbers.
- Don't add Spark, MQTT, pgvector, or auth in the MVP.

# WASTE backend

FastAPI + SQLAlchemy + PostgreSQL 16. Responses follow `../docs/API_CONTRACT.md` v1.3.0. All routes are under `/api/v1`; interactive documentation is at `/docs`.

## Run locally

From `backend/`, with Python 3.12+, uv, and Docker Compose installed:

```sh
cp .env.example .env
uv sync --frozen
docker compose up -d --wait db
uv run alembic upgrade head
uv run python -m app.seed
uv run fastapi dev app/main.py
```

The default seeder reads `../data/seed/*.json` and creates the catalog plus 90 days of **synthetic** sales, purchases, closing counts and waste. Current inventory is balanced by FEFO; the extra ravioli delivery is received today. Current catalog edits are respected when generating recipes and costs. Repeating the command leaves existing seeded history unchanged. If entered/imported operations exist, history seeding refuses to replace them.

For catalog-only setup (preserves operations and creates no synthetic history):

```sh
uv run python -m app.seed --catalog-only
```

`POST /demo/reset` is available only with `DEMO_MODE=true`; it clears operations/catalog and recreates the synthetic demo in one transaction. It is deliberately unavailable in the default configuration.

To connect the existing frontend, set in `frontend/.env.local`:

```dotenv
VITE_API_MODE=live
VITE_API_BASE_URL=http://localhost:8000/api/v1
```

Restart Vite after changing those values. The latest frontend contains feature pages; Dashboard, Consumption, Waste, Inventory and Sales now have real backend services to call. Endpoints outside the implemented list still return a contract-shaped 404. Authentication, branch isolation and the broader proposed business endpoints are separate work. Unsupported `branch_id` values are rejected with 422 rather than silently returning main-branch figures. Authorization headers are allowed for frontend compatibility but are not authentication in this demo scope.

## Implemented

- `GET /branches`, `GET /analytics/branches`, `GET/PATCH /alerts`, `GET /reports/summary`
- Scale ingestion, listing, assignment and discard under `/iot/readings`, plus `POST /iot/simulate`

- `GET /health`, `/settings`
- `GET/POST /ingredients`, `PATCH /ingredients/{id}`
- `GET /inventory`, `/inventory/expiring`
- `POST /inventory/purchases`, `/inventory/counts`
- `GET /menu-categories`, `GET/POST /menu-items`
- `GET/PATCH /menu-items/{id}`, `PUT /menu-items/{id}/recipe`
- `POST /sales`, `GET /sales/summary?group_by=day|menu_item|hour`
- `GET/POST /waste`, `DELETE /waste/{id}`
- `GET /analytics/consumption`, `/analytics/consumption/{ingredient_id}`
- `GET /analytics/overview`, `/analytics/waste-trend`, `/analytics/waste-breakdown`
- `POST /demo/reset` (demo mode only)
- `GET /anomalies`, `/anomalies/{id}`; `PATCH /anomalies/{id}`, `POST /anomalies/run`
- `GET /recommendations`, `PATCH /recommendations/{id}`, `POST /recommendations/{id}/measure`
- `GET /forecast/demand`, `/forecast/ingredients`, `/forecast/accuracy`
- `GET /recommendations/purchasing`, `POST /simulate`
- `POST /advisor/chat`, `GET /advisor/suggestions`, `/advisor/conversations/{id}`
- `POST /waste/parse` (draft only, never saves)

Lists support `limit` (1–500) and `offset`. Waste filtering defaults to the last 30 complete days ending yesterday; pass `from` and `to` explicitly to include today's entries.

Quantities are in each ingredient's base unit. Request quantities support three decimals, prices two. Money is stored with decimal arithmetic and returned as JSON numbers. Transaction timestamps must include a timezone offset; future transactions are rejected. Calendar days use Asia/Hebron.

Purchases, sales and waste serialize on the ingredient row in PostgreSQL. Sales consume recipe quantities and waste consumes its own quantity, using earliest-expiring eligible batches first. Insufficient stock rejects the entire transaction with `409`; no partial deductions remain. Deleting waste restores exactly its original allocations and never recalculates its historical cost. Expired batches are excluded from usable stock and sales, but can be written off as expiration/spoilage.

Physical counts record observations for consumption analysis; they do not rewrite batch quantities. Backdated operations affect the currently available eligible batches, not a reconstructed historical ledger. Full stock reconciliation and historical recipe versioning are not implemented in this slice.

Expiry suggestions use a same-weekday sales baseline from up to 28 days of recorded history. Projected demand is allocated across batches using FEFO to avoid counting the same demand twice. Without history, the response explicitly says demand cannot be estimated. These are estimates, not trained ML forecasts.

## Analytics behavior

Consumption uses opening stock + purchases − closing stock, and compares that result with sales × recipes. Recorded waste is subtracted once to compute the **unexplained** gap. A gap is not proof of waste or theft. If a boundary count is missing, stock is projected from the most recent earlier count and known purchases, recipe usage and waste; the row is marked `estimated`. Daily details use Sunday = 0, matching the frontend contract.

The overview compares equal-length inclusive calendar periods. Previous values are `null` if the earlier period predates recorded history; deltas are `null` when the prior value is zero. Estimated savings are a running total of pending/accepted recommendations with no prior-period comparison. Measured savings are included only when their measurement timestamp falls in the selected period. The demo's 309.60 ILS/month example is recomputed from 14-day before/after waste records, not copied into the KPI; it is a synthetic before/after estimate, not evidence of causal business savings.

Forecast accuracy currently evaluates a **same-weekday baseline**, walk-forward over 14 days. Each target only uses its preceding four matching weekdays; zero-actual days are excluded from MAPE, and no evaluable history returns 0. This is not the pending trained forecasting service.

Waste charts include zero days and partial weekly buckets. Mixed-unit breakdowns return `qty: null`. Menu-item attribution is approximate, weighted by sales × recipe quantities in the selected period; losses without matching sales stay `unassigned`. Rounded attributed costs conserve the total to the cent. `by=shift` is the additive contract v1.2 feature accepted from the frontend proposal.

## Validation

```sh
uv run ruff check .
uv run ruff format --check .
uv run pytest -q
```

The default tests use a fresh in-memory SQLite database. To exercise PostgreSQL locking, constraints and sequence handling too, provide an **empty, disposable** test database:

```sh
TEST_DATABASE_URL=postgresql+psycopg://waste:waste@localhost:5432/waste_test uv run pytest -q
```

The test suite creates and drops its tables in that test database. Never point `TEST_DATABASE_URL` at a database containing data you need.

Migrations can be checked with `uv run alembic check` after upgrading. The initial migration has explicit upgrade/downgrade operations; the app never creates tables on startup.

## Intelligence and AI configuration

Anomalies persist with fingerprints and reruns preserve manager decisions. Consumption detection requires measured counts and repeated weekday observations; it compares weekday mean variance against the across-weekday mean plus two standard deviations. Waste spikes evaluate each of the two recent weeks against its own preceding four weeks. Expiry risk uses the FEFO demand projection. Explanations describe possible causes, not proof. `cost_change` detection is not implemented yet. Detection runs when history is first seeded and explicitly through `/anomalies/run`; it is not a background scheduler.

Recommendations transition pending → accepted → applied (or rejected, with reconsideration allowed). Repeating an action preserves timestamps. Measurement normally requires 14 complete days after application and before/after history; demo mode can normalize a shorter, nonempty after window. Results compare waste cost per day and scale the difference to 30 days; negative results represent deterioration. Automatic savings estimates explicitly assume 30% of recorded waste can be avoided and do not automatically change inventory or preparation.

Forecasts currently serve `same_weekday_4week_baseline` only. XGBoost was cut from this slice; no trained-model claim is made. Future forecasts freeze the information boundary at today, and accuracy evaluates each target using only older observations. Prediction ranges use ±1.28 × historical residual standard deviation; they are heuristic, not calibrated guarantees. Sparse-history weekdays use a recent calendar-day mean, and items with no sales predict zero. Cold starts return `409` instead of fabricated forecasts. Forecast start must fall within the next year; horizons are 1–90 days.

Purchasing projects eligible batches FEFO, subtracts stock that will expire unused, adds safety stock and rounds up to pack sizes. The simulator uses fractions (`-0.15` = −15%), samples up to 28 historical days, reports lost sales and stock-out risk, and separates profit from fixed operating expenses. Its safety-stock/expiry effect is an explicit linear assumption. These endpoints are read-only and do not place orders or modify stock. Stock-out risk is the share of sampled item-days with demand above preparation, not the probability that any item runs out. Missing usual-preparation quantities fall back to the observed demand for that historical sample.

### Run AI on the Mac with Ollama

1. Install and open [Ollama for macOS](https://ollama.com/download/mac). It runs on the CPU on an Intel Mac.
2. On an Intel Mac, start with `ollama pull qwen2.5:1.5b`. The [model download](https://ollama.com/library/qwen2.5:1.5b) is about 986 MB and supports Arabic and English.
3. Set these values in the existing `backend/.env`, then restart FastAPI.

```dotenv
LLM_PROVIDER=ollama
LLM_MODEL=qwen2.5:1.5b
```

WASTE connects to the local [Ollama chat API](https://docs.ollama.com/api/chat) at `127.0.0.1:11434`. The backend and Ollama must run on the same machine and the backend must run directly on the host for these instructions. No API key is needed. Model loading and CPU inference can make the first request slower.

Check `ollama list` if an existing Qwen3 installation keeps timing out. The `qwen3:4b` digest `359d7dd4bcda` identifies the [thinking-only variant](https://ollama.com/library/qwen3:4b-thinking). It can still spend time reasoning when the chat asks for a direct answer. Use the smaller model above for CPU inference, or download the separate [qwen3:4b-instruct](https://ollama.com/library/qwen3:4b-instruct) tag if the computer can handle a 4B model. Set `LLM_MODEL` to the exact installed tag and restart FastAPI.

If the chat returns `503`, the message distinguishes connection, model lookup, timeout, and answer verification failures. The backend log includes provider request duration for failed calls.

With Ollama configured, the advisor answers simple waste-cost questions such as «كم تكلفة الهدر آخر 7 أيام؟» and the highest-cost ingredient suggestion directly from the waste ledger. These answers use complete days through yesterday and include the source period and ingredient table.

For «كيف أقلل الهدر؟», it ranks recorded waste reasons by cost, using the last waste result's period in that conversation or the default 30 complete days. Ollama gets one short request to phrase the suggested kitchen action. If that request fails or exceeds its 22-second timeout, the report includes the built-in action for the recorded reason.

Open-ended chat about food waste accepts natural-language questions in Arabic and English. Ollama receives a compact waste summary and up to four recent messages in one request, with a 50-second timeout. It can explain recorded costs and causes, suggest changes to try, and discuss how to measure improvements. It uses the requested dates or recent conversation period when available. Purchase estimates and upcoming expiry records are added when the question calls for them. For details outside the supplied data, the model is prompted to say what information is missing.

### Run AI with OpenAI

Create a [project API key](https://platform.openai.com/api-keys) and set these values in `backend/.env`. Then restart FastAPI and start a new conversation in the advisor.

```dotenv
LLM_PROVIDER=openai
LLM_MODEL=gpt-5.4-mini
LLM_API_KEY=<your-server-secret>
```

The adapter uses [Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create). GPT-5.4 mini supports function calling. The advisor calls read-only tools for restaurant metrics, and can answer general kitchen or measurement questions directly. Direct answers have no chart or sources. API usage has [separate billing](https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform). Keep the key in the backend environment. Test with the intended provider and model before a demo. Automated tests simulate provider HTTP responses.

For a simple waste-cost question with an explicit day count, both providers return the ledger total for that period directly. OpenAI can use a named ingredient's recorded waste reasons for follow-up advice. When a prevention answer fails numeric verification, the backend can show the matching ledger-based action.

For either provider, open **AI Advisor** with `VITE_API_MODE=live` and ask «شو أكثر مادة بتكلفني هدر؟». A reply based on restaurant data includes a source and date range. To try the draft parser, use the text entry in Kitchen or `POST /api/v1/waste/parse` in Swagger. Health reports the last observed provider response, so it can show `llm: unavailable` before the first successful call.

The advisor's allowlisted tools invoke actual read-only analytics services. Answers based on restaurant data include sources and periods, and source labels disclose synthetic data. A bounded tool loop, overall time budget and numeric-output checks reject unsupported numeric answers with `503 llm_unavailable`. Numeric checks do not prove every semantic claim; source review remains necessary. Provider failures do not save orphan conversations. Conversations are scoped to the repository's current single-restaurant demo, not production tenant isolation.

Waste parsing supports Arabic dialect, Western/Arabic digits, grams → kg, known aliases, ambiguous ingredients and incompatible units. Missing values are highlighted; a draft must be confirmed via `POST /waste`. The rules parser works without AI and is also the fallback when optional model extraction fails validation. Its confidence score is a heuristic, not a calibrated probability.

## Next slices

IoT/device ingestion, imports, deployment, trained forecast comparison and the broader proposed business endpoints (auth/branches, suppliers, rescue, impact, budgets and knowledge). These routes are not supplied by this slice.

This follows the repository's unauthenticated, single-restaurant demo scope. Keep it on a trusted demo environment until authentication and tenant isolation are added.

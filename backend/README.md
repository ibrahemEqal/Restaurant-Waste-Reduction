# WASTE backend

FastAPI + SQLAlchemy + PostgreSQL 16. Responses follow `../docs/API_CONTRACT.md` v1.2.0. All routes are under `/api/v1`; interactive documentation is at `/docs`.

## Run locally

From `backend/`, with Python 3.12+, uv, and Docker Compose installed:

```sh
cp .env.example .env
uv sync --frozen
docker compose up -d db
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

Restart Vite after changing those values. The latest frontend contains feature pages; Dashboard, Consumption, Waste, Inventory and Sales now have real backend services to call. Endpoints outside the implemented list still return a contract-shaped 404. Authentication, branch isolation and the broader proposed business endpoints are separate work.

## Implemented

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

## Next slices

Persisted anomaly detection and recommendation actions; forecasting/purchasing and simulator; then a tool-based AI advisor and IoT. The recommendation storage introduced here supports savings KPIs; its action endpoints are still pending. `open_anomalies` is currently 0 because detection is not implemented. `llm` reports `unavailable` until a real provider is integrated.

This follows the repository's unauthenticated, single-restaurant demo scope. Keep it on a trusted demo environment until authentication and tenant isolation are added.

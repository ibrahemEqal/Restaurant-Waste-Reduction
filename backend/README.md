# WASTE backend

FastAPI + SQLAlchemy + PostgreSQL 16. Responses follow `../docs/API_CONTRACT.md` v1.1.0. All routes are under `/api/v1`; interactive documentation is at `/docs`.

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

The catalog seeder reads `../data/seed/*.json` and inserts the 49 ingredients, 92 menu items and their recipes. Rerunning it preserves existing edits and transactions. It does **not** create synthetic sales, inventory or 90-day history yet. Initial inventory is empty until purchases are recorded.

To connect the existing frontend, set in `frontend/.env.local`:

```dotenv
VITE_API_MODE=live
VITE_API_BASE_URL=http://localhost:8000/api/v1
```

Restart Vite after changing those values. The current frontend still has placeholder feature pages; its system-check dashboard can already use the live health, settings and menu endpoints. Unimplemented endpoints return a contract-shaped 404, not fake results.

## Implemented

- `GET /health`, `/settings`
- `GET/POST /ingredients`, `PATCH /ingredients/{id}`
- `GET /inventory`, `/inventory/expiring`
- `POST /inventory/purchases`, `/inventory/counts`
- `GET /menu-categories`, `GET/POST /menu-items`
- `GET/PATCH /menu-items/{id}`, `PUT /menu-items/{id}/recipe`
- `POST /sales`
- `GET/POST /waste`, `DELETE /waste/{id}`

Lists support `limit` (1–500) and `offset`. Waste filtering defaults to the last 30 complete days ending yesterday; pass `from` and `to` explicitly to include today's entries.

Quantities are in each ingredient's base unit. Request quantities support three decimals, prices two. Money is stored with decimal arithmetic and returned as JSON numbers. Transaction timestamps must include a timezone offset; future transactions are rejected. Calendar days use Asia/Hebron.

Purchases, sales and waste serialize on the ingredient row in PostgreSQL. Sales consume recipe quantities and waste consumes its own quantity, using earliest-expiring eligible batches first. Insufficient stock rejects the entire transaction with `409`; no partial deductions remain. Deleting waste restores exactly its original allocations and never recalculates its historical cost. Expired batches are excluded from usable stock and sales, but can be written off as expiration/spoilage.

Physical counts record observations for consumption analysis; they do not rewrite batch quantities. Backdated operations affect the currently available eligible batches, not a reconstructed historical ledger. Full stock reconciliation and historical recipe versioning are not implemented in this slice.

Expiry suggestions use a same-weekday sales baseline from up to 28 days of recorded history. Projected demand is allocated across batches using FEFO to avoid counting the same demand twice. Without history, the response explicitly says demand cannot be estimated. These are estimates, not trained ML forecasts.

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

90-day synthetic history; sales summary; consumption and financial analytics; anomaly/recommendation services; forecasting and simulator; then a tool-based AI advisor. `llm` honestly reports `unavailable` until a real provider is integrated. Demo reset, AI, and IoT endpoints are not implemented yet.

This follows the repository's unauthenticated, single-restaurant demo scope. Keep it on a trusted demo environment until authentication and tenant isolation are added.

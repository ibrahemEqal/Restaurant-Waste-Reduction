# CSV import templates

Used to load Juthoor's real data after the hackathon (`POST /api/v1/import/{kind}`, see `docs/API_CONTRACT.md` §13 and `docs/DATA_MODEL.md` §10).

- UTF-8, comma-separated, header row exactly as in the template.
- `menu_item` and `ingredient` columns accept the `id`, the Arabic name, or the English name.
- Timestamps are ISO 8601 with offset (`2026-12-01T13:00:00+02:00`); quantities are in the ingredient's base unit (`kg`, `l`, `pcs`).
- Enums (`reason`, `stage`, `category`, `unit`) use the contract values.
- Import order for a fresh restaurant: `ingredients` → `menu_items` → `recipes` → `purchases` → `stock_counts` → `sales` → `waste`.

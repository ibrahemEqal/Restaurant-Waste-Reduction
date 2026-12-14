# Data Model, Business Formulas, and Seed Data

Owner: **BE** (implements). FE reads this to understand what numbers mean and to build realistic mocks.

Every fact table (`sales`, `waste_entries`, `inventory_batches`, `stock_counts`) has a `data_source` column: enum `seed` | `import` | `app` (see §10).

Conventions: PostgreSQL 16, `snake_case`, integer `id` PKs, `timestamptz` for events, `date` for calendar days, `numeric(12,3)` for quantities, `numeric(12,2)` for money. Restaurant timezone `Asia/Hebron`. Single restaurant (`restaurant_id` is implicit, always 1).

---

## 1. Tables

### restaurants
| column | type | notes |
|---|---|---|
| id | int PK | always 1 |
| name_ar, name_en | text | "جذور", "Juthoor Café & Pizzeria" |
| currency | text | `ILS` |
| timezone | text | `Asia/Hebron` |

### ingredients
| column | type | notes |
|---|---|---|
| id | int PK | |
| name_ar, name_en | text | |
| unit | enum `kg` \| `l` \| `pcs` | base unit for every quantity of this ingredient |
| category | enum `protein` \| `dairy` \| `produce` \| `dry` \| `sauce` \| `beverage` \| `prepared` \| `hookah` | |
| unit_cost | numeric(12,2) | ₪ per base unit (current) |
| shelf_life_days | int | default expiry when a batch has none |
| min_stock | numeric | below this → status `low` |
| safety_stock | numeric | used by purchasing |
| lead_time_days | int | supplier lead time |
| pack_size | numeric | purchase rounding (e.g. 5 kg) |

### inventory_batches  (purchases; FEFO source of truth)
| column | type | notes |
|---|---|---|
| id | int PK | |
| ingredient_id | FK | |
| qty_received | numeric | |
| qty_remaining | numeric | decreased FEFO by usage and waste |
| unit_cost | numeric(12,2) | |
| received_at | timestamptz | |
| expires_at | date | |
| supplier_name | text null | P2 supplier intelligence |

### stock_counts  (physical counts; daily closing count in seed)
| id | ingredient_id | counted_qty | counted_at |

### menu_items
| column | type | notes |
|---|---|---|
| id | int PK | |
| name_ar, name_en | text | |
| category | enum, see `MenuCategory` in `API_CONTRACT.md` (18 values matching the restaurant's menu sections) | |
| popularity | numeric | seed-only weight for an item's share of its category's demand |
| price | numeric(12,2) | ₪ |
| is_active | bool | |
| is_prepped | bool | true if prepared ahead (pizza dough, pasta portions); drives overproduction logic |
| usual_prep_qty | int null | units usually prepared per day (prepped items only) |

### recipe_items
| menu_item_id | ingredient_id | qty (base unit per 1 menu item) | PK (menu_item_id, ingredient_id) |

### sales  (one row per menu item per hour; enough granularity for morning/lunch/evening analysis)
| id | sold_at (timestamptz, hour bucket) | menu_item_id | qty | unit_price | data_source |

### waste_entries
| column | type | notes |
|---|---|---|
| id | int PK | |
| ingredient_id | FK | |
| qty | numeric | base unit |
| unit_cost | numeric(12,2) | snapshot at log time |
| cost | numeric(12,2) | `qty * unit_cost`, stored |
| reason | enum `overproduction` \| `expiration` \| `spoilage` \| `prep_error` \| `customer_return` \| `portioning_error` | |
| stage | enum `storage` \| `prep` \| `cooking` \| `service` | |
| source | enum `manual` \| `nlp` \| `voice` \| `iot` \| `seed` \| `import` | |
| note | text null | |
| logged_at | timestamptz | |
| iot_reading_id | FK null | |

### iot_readings
| id | device_id text | weight_kg numeric | measured_at timestamptz | status enum `pending` \| `assigned` \| `discarded` | waste_entry_id FK null |

### forecasts  (cache of model output)
| id | target_date | menu_item_id | predicted_qty | lower | upper | model text | created_at |

### anomalies
| column | notes |
|---|---|
| id, type enum `consumption_spike` \| `waste_spike` \| `expiry_risk` \| `cost_change` | |
| severity enum `low` \| `medium` \| `high` | |
| ingredient_id null, menu_item_id null | |
| period_from, period_to (date) | |
| metric_name, observed, expected, deviation_pct | |
| title_ar/en, explanation_ar/en, suggested_action_ar/en | |
| evidence jsonb | `[{label_ar, label_en, value, unit}]` |
| status enum `open` \| `acknowledged` \| `resolved` | |
| detected_at | |
| fingerprint text unique | `type:ingredient:period_from` to avoid duplicates on re-run |

### recommendations  (feedback loop)
| column | notes |
|---|---|
| id, type enum `reduce_prep` \| `use_expiring` \| `adjust_portion` \| `purchase` \| `menu_change` | |
| title_ar/en, body_ar/en | |
| expected_monthly_saving numeric | ₪ |
| confidence numeric 0..1 | |
| ingredient_id null, menu_item_id null, anomaly_id null | |
| status enum `pending` \| `accepted` \| `rejected` \| `applied` | |
| created_at, decided_at, applied_at | |
| measured_at, actual_monthly_saving, result_note_ar/en | filled after measurement |

### advisor_conversations / advisor_messages
`advisor_messages(id, conversation_id, role enum user|assistant, content text, sources jsonb, data jsonb, created_at)`

---

## 2. Consumption analysis (F3) — the core formulas

For ingredient *i* over a period `[from, to]` (inclusive dates):

```
expected_qty(i)   = Σ_sales  sale.qty × recipe_qty(sale.menu_item, i)
actual_qty(i)     = count(i, closing of day before `from`)
                  + Σ purchases(i) received in period
                  − count(i, closing of `to`)
recorded_waste(i) = Σ waste_entries.qty for i in period
variance_qty      = actual_qty − expected_qty           # includes waste
variance_pct      = variance_qty / expected_qty          # null if expected = 0
unexplained_qty   = actual_qty − expected_qty − recorded_waste
variance_cost     = variance_qty × ingredient.unit_cost
unexplained_cost  = unexplained_qty × ingredient.unit_cost
status            = ok if |variance_pct| < 5%, watch if < 15%, alert if ≥ 15%
```

If a required count is missing, fall back to the theoretical stock (last count + purchases − expected − waste) and return `data_quality: "estimated"` for that row.

**Wording rule**: unexplained ≠ waste. It can be unrecorded waste, over-portioning, counting errors, wrong recipes, or theft. The UI and advisor must say "likely".

## 3. KPIs (F4)

For period P and the previous period P′ of equal length:

| KPI | Formula |
|---|---|
| `sales_total` | Σ qty × unit_price |
| `meals_sold` | Σ qty of food items (categories pizza, pasta, manakish, focaccia, salad, calzone, appetizer, dessert, main, breakfast, sandwich) |
| `theoretical_food_cost` | Σ_i expected_qty × unit_cost |
| `actual_food_cost` | Σ_i actual_qty × unit_cost |
| `food_cost_pct` | actual_food_cost / sales_total |
| `waste_cost` | Σ waste_entries.cost |
| `waste_pct` | waste_cost / actual_food_cost |
| `waste_per_meal` | waste_cost / meals_sold |
| `expired_stock_value` | Σ batches with `expires_at < to` and `qty_remaining > 0`: qty_remaining × unit_cost |
| `inventory_turnover` | actual_food_cost / average daily inventory value in P |
| `forecast_accuracy` | 1 − MAPE(last 14 days, all menu items), clamped to [0, 1] |
| `estimated_savings` | Σ expected_monthly_saving of recommendations `pending` or `accepted` |
| `realized_savings` | Σ actual_monthly_saving of recommendations measured within P |
| `delta_pct` (each) | (value_P − value_P′) / value_P′ |

## 4. Inventory & FEFO (F1)

- `on_hand(i)` = Σ qty_remaining of batches with `expires_at ≥ today`.
- Batch status: `expired` if `expires_at < today`; `expiring` if `expires_at ≤ today + 3`; else `ok`.
- Ingredient status: `out` if on_hand ≤ 0; `low` if on_hand < min_stock; else `ok`.
- Every usage (sale-derived expected usage) and waste entry decrements `qty_remaining` from the batch with the earliest `expires_at` first.
- Expiring suggestion: list active menu items whose recipe uses the ingredient, ordered by forecast demand.

## 5. Purchasing (F9)

Horizon H days starting tomorrow:
```
need(i)               = Σ_days Σ_items forecast_qty(item, day) × recipe_qty(item, i)
usable_on_hand(i)     = Σ qty_remaining of batches with expires_at ≥ tomorrow
expiring_before_use(i)= qty left in each batch at its expiry date after simulating
                        FEFO daily consumption of the forecast need (0 if none)
recommended_qty(i)    = max(0, need + safety_stock − (usable_on_hand − expiring_before_use))
                        rounded up to pack_size
order_by_date(i)      = (first day projected stock < safety_stock) − lead_time_days
est_cost              = recommended_qty × unit_cost
```
Worked example from the concept doc: need 25 kg, on hand 10 kg, safety 3 kg → 18 kg.

## 6. Forecasting (F6)

- Unit: daily units sold per menu item.
- **Baseline**: mean of the same weekday over the last 4 weeks.
- **ML**: XGBoost (or GradientBoosting) with features: `dow`, `is_weekend` (Fri/Sat), `day_of_month`, `week_of_year`, `lag_7`, `lag_14`, `rolling_mean_7`, `rolling_mean_28`, `menu_item_id` (categorical).
- Train on all but the last 14 days, evaluate MAPE on those 14 days for both models; serve the better one and report its name in `model`.
- Baseline slice: `same_weekday_4week_baseline` only; XGBoost comparison remains deferred.
- Interval: prediction ± 1.28 × historical walk-forward residual std; a heuristic range, not calibrated coverage.
- Ingredient needs = forecast × recipe.

## 7. Anomaly detection (F5)

Run on seed load, after any bulk data change, and via `POST /anomalies/run`.

| Type | Method | Planted case |
|---|---|---|
| `consumption_spike` | Measured daily `variance_pct` per ingredient over 6 weeks, grouped by weekday. Require at least 3 measured samples per weekday and 5 weekday groups. Flag a weekday mean > 15% and > mean of weekday means + 2σ of weekday means. Daily counts identify the day, not the time of unexplained consumption. | Mozzarella, Thursdays, evening |
| `waste_spike` | Evaluate each of the two recent weeks against its own four preceding weeks; flag weekly cost > mean + 2σ (a rise above a zero-variance baseline also qualifies). | Arugula spoilage, last 2 weeks |
| `expiry_risk` | Batch qty_remaining > forecast need until its expiry. | Fresh ravioli batch, 2 days |
| `cost_change` | New batch unit_cost vs 30-day average > +10%. | Optional |

Explanations are **templates** in AR/EN filled with the numbers (deterministic). The LLM is not needed here; if used, it may only rephrase.

Each anomaly may create a `recommendation` (e.g. mozzarella spike → `adjust_portion` for Thursday evening).

## 8. What-If Simulator (F8)

Inputs are fractions, matching the API: `-0.15` means a 15% reduction.

Input: `menu_item_id | null`, `prep_change_pct`, `portion_change_pct`, `safety_stock_change_pct`, `horizon_days`.

Using each of the last 28 days as an equally likely sample of demand `d` per item:
```
prep p            = usual_prep_qty (prepped items) ; for non-prepped items p = d
p'                = p × (1 + prep_change_pct)
overprod_units    = max(0, p' − d)
overprod_waste_cost = overprod_units × recipe_qty × (1 + portion_change_pct) × unit_cost
lost_units        = max(0, d − p')          → lost revenue = lost_units × price
stockout_risk     = share of sample days with d > p'
food_cost         = Σ min(d, p') × recipe_qty × (1 + portion_change_pct) × unit_cost
expiry_waste      = baseline expiry waste × (1 + 0.5 × safety_stock_change_pct)   # stated assumption
revenue           = Σ min(d, p') × price
profit            = revenue − food_cost − overprod_waste_cost − expiry_waste
monthly figures   = horizon figures × 30 / horizon_days
risk_level        = high if stockout_risk > 25% or portion_change_pct < −15%
                    medium if stockout_risk > 10% or portion_change_pct < −8%
                    else low
```
Return all assumptions as text so the judge sees the model is honest.

## 9. Seed data — جذور Juthoor Café & Pizzeria (≈ 3 months)

**Source-of-truth files (shared by both lanes):**
- `data/seed/menu.json`: the restaurant's **92 real menu items and prices** (from its online menu, 7 Dec 2026), their categories, weekday demand per category, dayparts, popularity weights, and recipes.
- `data/seed/ingredients.json`: 49 ingredients with unit, cost, shelf life, safety stock, pack size, lead time.
- `docs/MENU.md`: readable tables of both. Regenerate after editing with `python3 data/seed/build.py`.
- Recipes and costs are **our estimates** until the kitchen gives us real ones. Changing them only changes numbers, not code.

BE's generator (`python -m app.seed`, also `POST /demo/reset`) reads these files and builds **90 days of history ending yesterday, plus this morning**, relative to the day it runs, with a fixed random seed so rehearsals see the same numbers. All rows get `data_source = 'seed'`.

### Demand model
```
units(item, day, hour) = category_weekday_demand × item_share × weekday_factor × daypart_profile(hour) × trend × noise
item_share     = popularity / Σ popularity in the category
weekday_factor = Sun–Wed 1.00 · Thu 1.10 (evening 18–23: 1.20) · Fri 1.35 · Sat 1.30
trend          = +3% linear over the 90 days
noise          = Gaussian, σ = 10%
opening hours  = 08:00–24:00
```
Dayparts (from `menu.json`): `morning` (08–12 peak: manakish, focaccia), `lunch_dinner` (12–15 and 19–22: pizza, pasta, salads, calzone), `evening` (18–24: hookah, mojito, appetizers, dessert), `afternoon_evening` (14–23: cold drinks, iced coffee, shakes, smoothies), `all_day` (hot drinks).

Resulting scale on a weekday: ≈ 450 items sold, ≈ ₪8,300 revenue, theoretical food cost ≈ 25%.

### Prep, purchases, counts, background waste
- **Prep** (`is_prepped` items): `usual_prep_qty = round(1.25 × average weekday demand)`. Leftovers of prepared dough become `overproduction` waste at close (story S2).
- **Purchases**: deliveries respect `lead_time_days` and `pack_size`, ordering up to ≈ 1.3 × expected need, so perishables sometimes expire naturally.
- **Counts**: a closing `stock_count` every day = theoretical stock + planted anomalies + counting noise (±2%).
- **Background waste** so charts are never empty: produce spoilage, milk expiration, occasional `prep_error` and `customer_return`.

### Planted stories (the demo depends on these — keep them)
| # | Story | How to plant it | Where it shows |
|---|---|---|---|
| S1 | **Mozzarella over-use on Thursday evenings** | On Thursdays 18:00–23:00, actual mozzarella use = expected × 1.25 (counts reflect it). ~35% of the extra is logged as waste (`portioning_error`, stage `service`, 19:00–23:00); the rest is unexplained. Variance is measured against expected use, so the busier Thursday evening does not explain it. | Consumption, anomaly, advisor, demo scenes 2–3 |
| S2 | **Pizza dough overproduction** | Dough is prepped at usual prep (≈ 75 balls on a weekday) while weekday demand for pizza + calzone + rolls is ≈ 60 → leftover dough logged as `overproduction` most evenings. | Forecast "prep ~60 instead of 75", simulator |
| S3 | **Fresh ravioli batch expiring** | A 3 kg fresh-ravioli batch expires in 2 days from today with forecast need below 3 kg until then. | Inventory alert, `expiry_risk` anomaly ("push Ravioli Gratin as today's special") |
| S4 | **Arugula spoilage spike** | Last 14 days: arugula `spoilage` waste ≈ 3× the earlier weekly average. | `waste_spike` anomaly |
| S5 | **This week is worse** | Last 7 days' waste cost ≈ +18% vs the previous 7 days, mozzarella the largest contributor (≈ ₪400–450). | Dashboard delta, advisor answer |
| S6 | **A recommendation that worked** | 21 days ago: "Reduce weekday manakish dough prep by 15%" applied; measured 14 days later: actual saving ≈ ₪310/month vs expected ₪350, no extra stock-outs. | Feedback loop, realized savings KPI |
| S7 | **Seasonality** | Fri/Sat peaks; mornings are manakish and hot drinks; evenings are pizza, hookah, mojito. | Forecast chart, waste by hour |
| S8 | **Expensive drinks** | No planting needed: mojitos and milkshakes come out at ≈ 40% food cost from the recipes. | Menu insights ("puzzle"/"plowhorse"), advisor |

Also seed: 1 pending IoT reading (1.5 kg) so the kitchen screen has something on first load, and 2 pending recommendations derived from S1 and S2.

## 10. Real data later (import path)

The hackathon runs on the 3-month synthetic dataset. After the hackathon we load Juthoor's real data without code changes:

- **CSV templates** in `data/import-templates/`: `sales.csv`, `purchases.csv`, `waste.csv`, `stock_counts.csv`, `menu_items.csv`, `recipes.csv`, `ingredients.csv`. Items and ingredients can be referenced by `id`, `name_ar`, or `name_en`.
- **Endpoint** `POST /import/{kind}` (contract §13) validates every row, inserts valid rows with `data_source = 'import'`, and returns per-row errors. Nothing is half-imported: a file with errors is rejected unless `?partial=true`.
- **Removing the demo data**: `POST /data/clear-seed` deletes only `data_source = 'seed'` rows; imported and app-entered data stay.
- Analytics, forecasting, and anomaly detection don't care where rows came from; after an import, run `POST /anomalies/run` to retrain and re-detect.
- POS exports usually have `date, time, item, qty, price`: map them to `sales.csv` (`sold_at, menu_item, qty, unit_price`).

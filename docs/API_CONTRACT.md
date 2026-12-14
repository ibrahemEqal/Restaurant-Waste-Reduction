# API Contract — WASTE

**Version: 1.4.0** · Updated 14 Dec 2026 (stock at risk and daily specials) · Owner of changes: see root `CLAUDE.md` Rule 2.

- Base URL: `{API_BASE}/api/v1` (local: `http://localhost:8000/api/v1`)
- JSON only, `snake_case` keys, UTF-8.
- Dates: `YYYY-MM-DD` (restaurant local date). Timestamps: ISO 8601 with offset, e.g. `2026-12-07T13:20:00+02:00`.
- Money: number in ILS with 2 decimals. Quantities: number in the ingredient's base unit (`kg`, `l`, `pcs`).
- Percentages: numbers where `0.28` means 28% (never `28`).
- Period query params used by many endpoints: `from` and `to` (dates, inclusive). Default when omitted: the last 30 days ending yesterday.
- No auth in the MVP. The scale sends `X-Device-Token`.
- Lists return `{ "items": [...], "total": n }`. Optional `limit` (default 50, max 500) and `offset`.

---

## 0. Shared types

```ts
type LocalizedText = { ar: string; en: string };

type Unit = "kg" | "l" | "pcs";
type IngredientCategory = "protein" | "dairy" | "produce" | "dry" | "sauce" | "beverage" | "prepared" | "hookah";
type MenuCategory =
  | "pizza" | "pasta" | "manakish" | "focaccia" | "salad" | "calzone" | "appetizer"
  | "hot_drink" | "cold_drink" | "iced_coffee" | "mojito" | "milkshake" | "smoothie"
  | "hookah" | "dessert" | "main" | "breakfast" | "sandwich";
// Same sections and order as the restaurant's menu; see data/seed/menu.json
type WasteReason = "overproduction" | "expiration" | "spoilage" | "prep_error" | "customer_return" | "portioning_error";
type WasteStage = "storage" | "prep" | "cooking" | "service";
type WasteSource = "manual" | "nlp" | "voice" | "iot" | "seed" | "import";
type Severity = "low" | "medium" | "high";
type StockStatus = "ok" | "low" | "out";
type BatchStatus = "ok" | "expiring" | "expired";
type VarianceStatus = "ok" | "watch" | "alert";
type AnomalyType = "consumption_spike" | "waste_spike" | "expiry_risk" | "cost_change";
type AnomalyStatus = "open" | "acknowledged" | "resolved";
type RecommendationType = "reduce_prep" | "use_expiring" | "adjust_portion" | "purchase" | "menu_change";
type RecommendationStatus = "pending" | "accepted" | "rejected" | "applied";

type IngredientRef = { id: number; name: LocalizedText; unit: Unit };
type MenuItemRef  = { id: number; name: LocalizedText };

type Period = { from: string; to: string };

type Paginated<T> = { items: T[]; total: number };

type ApiError = {
  error: {
    code: "validation_error" | "not_found" | "conflict" | "llm_unavailable" | "unauthorized" | "internal_error";
    message: string;          // English, for logs
    message_localized?: LocalizedText;  // for showing to the user
    details?: Record<string, unknown>;
  };
};
```

HTTP status codes: `200` ok, `201` created, `204` deleted, `400`/`422` validation, `401` bad device token, `404` not found, `409` conflict, `503` LLM unavailable, `500` other. **Every** non-2xx body is an `ApiError`.

---

## 1. Meta

### `GET /health`
```json
{ "status": "ok", "version": "1.0.0", "db": "ok", "llm": "ok" }
```
`llm` is `"ok" | "unavailable"`.

### `GET /settings`
```json
{
  "restaurant": { "id": 1, "name": { "ar": "جذور", "en": "Juthoor Café & Pizzeria" } },
  "currency": "ILS",
  "timezone": "Asia/Hebron",
  "today": "2026-12-07",
  "data_range": { "from": "2026-09-08", "to": "2026-12-06" },
  "data_sources": { "seed": true, "import": false, "app": true },
  "demo_mode": false
}
```

### `POST /demo/reset`  (only when `DEMO_MODE=true`)
Wipes and reseeds. Response `200`: `{ "status": "ok", "seeded_at": "2026-12-07T09:00:00+02:00" }`. Returns `404` when demo mode is off.

### `POST /data/clear-seed`  (only when `DEMO_MODE=true`)
Deletes rows with `data_source = 'seed'` and keeps imported and app-entered data. Response `200`: `{ "deleted": { "sales": 0, "waste_entries": 0, "inventory_batches": 0, "stock_counts": 0 } }`.

---

## 2. Ingredients & inventory

```ts
type Ingredient = {
  id: number;
  name: LocalizedText;
  unit: Unit;
  category: IngredientCategory;
  unit_cost: number;
  shelf_life_days: number;
  min_stock: number;
  safety_stock: number;
  lead_time_days: number;
  pack_size: number;
};

type Batch = {
  id: number;
  qty_received: number;
  qty_remaining: number;
  unit_cost: number;
  received_at: string;
  expires_at: string;
  days_to_expiry: number;      // negative when expired
  status: BatchStatus;
};

type InventoryItem = {
  ingredient: IngredientRef & { category: IngredientCategory; unit_cost: number; min_stock: number };
  on_hand_qty: number;
  on_hand_value: number;
  status: StockStatus;
  nearest_expiry: string | null;
  batches: Batch[];             // FEFO order (earliest expiry first)
};

type ExpiringBatch = {
  batch: Batch;
  ingredient: IngredientRef;
  value: number;                // qty_remaining × unit_cost
  forecast_need_until_expiry: number;
  at_risk_qty: number;          // max(0, qty_remaining − need)
  use_in: MenuItemRef[];        // menu items that use it, highest forecast first
  suggestion: LocalizedText;
};
```

| Method & path | Body / query | Response |
|---|---|---|
| `GET /ingredients` | – | `Paginated<Ingredient>` |
| `POST /ingredients` | `Ingredient` without `id` | `201 Ingredient` |
| `PATCH /ingredients/{id}` | partial `Ingredient` | `Ingredient` |
| `GET /inventory` | `?status=ok\|low\|out` (optional) | `Paginated<InventoryItem>` |
| `GET /inventory/expiring` | `?days=3` | `Paginated<ExpiringBatch>` |
| `POST /inventory/purchases` | `{ ingredient_id, qty, unit_cost, received_at?, expires_at?, supplier_name? }` | `201 Batch` (expires_at defaults to received + shelf_life_days) |
| `POST /inventory/counts` | `{ ingredient_id, counted_qty, counted_at? }` | `201 { id, ingredient_id, counted_qty, counted_at }` |

Example `GET /inventory/expiring?days=3` item:
```json
{
  "batch": { "id": 412, "qty_received": 4, "qty_remaining": 3, "unit_cost": 45, "received_at": "2026-12-05T08:00:00+02:00", "expires_at": "2026-12-09", "days_to_expiry": 2, "status": "expiring" },
  "ingredient": { "id": 32, "name": { "ar": "رافيولي طازج", "en": "Fresh ravioli" }, "unit": "kg" },
  "value": 135.0,
  "forecast_need_until_expiry": 1.9,
  "at_risk_qty": 1.1,
  "use_in": [ { "id": 10, "name": { "ar": "جراتان رافيولي", "en": "Ravioli Gratin" } } ],
  "suggestion": { "ar": "اعرض جراتان رافيولي كطبق اليوم لبيع حوالي 5 صحون إضافية قبل ما تخلص الصلاحية.", "en": "Feature Ravioli Gratin as today's special to sell ~5 extra plates before the batch expires." }
}
```

---

## 3. Menu & recipes

```ts
type RecipeLine = { ingredient: IngredientRef; qty: number; cost: number };

type MenuItem = {
  id: number;
  name: LocalizedText;
  category: MenuCategory;
  price: number;
  is_active: boolean;
  is_prepped: boolean;
  usual_prep_qty: number | null;
  recipe: RecipeLine[];
  food_cost: number;        // Σ recipe cost
  food_cost_pct: number;    // food_cost / price
};
```

| Method & path | Body | Response |
|---|---|---|
| `GET /menu-items` | `?category&is_active` | `Paginated<MenuItem>` (menu order) |
| `GET /menu-categories` | – | `{ items: { key: MenuCategory; name: LocalizedText; item_count: number }[] }` (menu order; empty categories included) |
| `POST /menu-items` | `{ name, category, price, is_prepped, usual_prep_qty?, recipe: [{ ingredient_id, qty }] }` | `201 MenuItem` |
| `PATCH /menu-items/{id}` | partial (without recipe) | `MenuItem` |
| `PUT /menu-items/{id}/recipe` | `{ lines: [{ ingredient_id, qty }] }` | `MenuItem` |

---

## 4. Sales

| Method & path | Body / query | Response |
|---|---|---|
| `GET /sales/summary` | `?from&to&group_by=day\|menu_item\|hour` | `{ period: Period, group_by, rows: SalesRow[], totals: { qty, revenue } }` |
| `POST /sales` | `{ sold_at?, lines: [{ menu_item_id, qty, unit_price? }] }` | `201 { created: number }` |

```ts
type SalesRow = { key: string; label: LocalizedText; qty: number; revenue: number };
// key = "2026-12-01" for day, "3" (menu_item_id) for menu_item, "13" (hour 0–23) for hour
```

---

## 5. Waste

```ts
type WasteEntry = {
  id: number;
  ingredient: IngredientRef;
  qty: number;
  unit_cost: number;
  cost: number;
  reason: WasteReason;
  stage: WasteStage;
  source: WasteSource;
  note: string | null;
  logged_at: string;
};

type WasteCreate = {
  ingredient_id: number;
  qty: number;
  reason: WasteReason;
  stage: WasteStage;
  source?: WasteSource;      // default "manual"
  note?: string;
  logged_at?: string;        // default now
};

type WasteDraft = {
  ingredient: IngredientRef | null;
  qty: number | null;
  unit: Unit | null;
  reason: WasteReason | null;
  stage: WasteStage | null;
  note: string | null;
  estimated_cost: number | null;
};
```

| Method & path | Body / query | Response |
|---|---|---|
| `GET /waste` | `?from&to&reason&stage&ingredient_id&source&limit&offset` (newest first) | `Paginated<WasteEntry> & { total_cost: number }` |
| `POST /waste` | `WasteCreate` | `201 WasteEntry` |
| `DELETE /waste/{id}` | – | `204` |
| `POST /waste/parse` | `{ text: string, lang: "ar" \| "en" }` | `{ draft: WasteDraft, confidence: number, missing_fields: string[], parser: "llm" \| "rules" }` |

`/waste/parse` **does not save**. FE shows the draft, the user confirms/edits, then FE calls `POST /waste` with `source: "nlp"` (typed) or `"voice"` (spoken). If the LLM is down, BE uses the rule-based parser and sets `parser: "rules"`.

Example:
```json
// POST /waste/parse  { "text": "رمينا نص كيلو موزريلا زايدة من تحضير العشا", "lang": "ar" }
{
  "draft": {
    "ingredient": { "id": 3, "name": { "ar": "موزاريلا", "en": "Mozzarella" }, "unit": "kg" },
    "qty": 0.5, "unit": "kg", "reason": "overproduction", "stage": "prep",
    "note": "زايدة من تحضير العشا", "estimated_cost": 19.0
  },
  "confidence": 0.92,
  "missing_fields": [],
  "parser": "llm"
}
```

---

## 6. IoT smart scale

```ts
type IotReading = {
  id: number;
  device_id: string;
  weight_kg: number;
  measured_at: string;
  status: "pending" | "assigned" | "discarded";
};
```

| Method & path | Body / query | Response |
|---|---|---|
| `POST /iot/readings` | header `X-Device-Token`; `{ device_id, weight_kg, measured_at? }` | `201 IotReading` |
| `GET /iot/readings` | `?status=pending` | `Paginated<IotReading>` (newest first) |
| `POST /iot/readings/{id}/assign` | `{ ingredient_id, reason, stage, note?, qty_override? }` | `201 WasteEntry` (source `iot`; qty = `weight_kg` for kg/l ingredients; for `pcs` FE must send `qty_override`) |
| `POST /iot/readings/{id}/discard` | – | `IotReading` |
| `POST /iot/simulate` | `{ weight_kg? }` (random 0.3–2.5 if omitted) | `201 IotReading` — same as a device reading; no token needed when `DEMO_MODE=true` |

FE polls `GET /iot/readings?status=pending` every 2 s on the kitchen scale screen.

---

## 7. Analytics

### `GET /analytics/overview?from&to`
```ts
type Kpi = { value: number; previous: number | null; delta_pct: number | null };

type Overview = {
  period: Period;
  previous_period: Period;
  kpis: {
    sales_total: Kpi;
    meals_sold: Kpi;
    actual_food_cost: Kpi;
    food_cost_pct: Kpi;
    waste_cost: Kpi;
    waste_pct: Kpi;
    waste_per_meal: Kpi;
    expired_stock_value: Kpi;
    inventory_turnover: Kpi;
    forecast_accuracy: Kpi;
    estimated_savings: Kpi;
    realized_savings: Kpi;
  };
  top_waste_ingredients: { ingredient: IngredientRef; cost: number; qty: number; share: number }[]; // top 5
  open_anomalies: number;
  pending_recommendations: number;
};
```

### `GET /analytics/waste-breakdown?from&to&by=ingredient|reason|stage|weekday|hour|menu_item|shift`
```ts
type BreakdownRow = { key: string; label: LocalizedText; qty: number | null; cost: number; share: number; count: number };
// response
{ period: Period; by: string; rows: BreakdownRow[]; total_cost: number }
```
`qty` is null when `by` mixes units (reason, stage, weekday, hour, menu_item, shift). `menu_item` attributes ingredient waste by sales-weighted recipe usage in the period (approximation); losses with no matching sales are `unassigned`. `shift` uses restaurant-local hours: `morning` 00–11, `lunch` 12–17, `evening` 18–23.

### `GET /analytics/waste-trend?from&to&interval=day|week`
```ts
{ period: Period; interval: "day" | "week"; points: { date: string; waste_cost: number; sales_total: number; waste_pct_of_sales: number }[] }
```

### `GET /analytics/consumption?from&to`
```ts
type ConsumptionRow = {
  ingredient: IngredientRef;
  expected_qty: number;
  actual_qty: number;
  recorded_waste_qty: number;
  variance_qty: number;
  variance_pct: number | null;
  unexplained_qty: number;
  variance_cost: number;
  unexplained_cost: number;
  status: VarianceStatus;
  data_quality: "measured" | "estimated";
};
{ period: Period; rows: ConsumptionRow[]; totals: { variance_cost: number; unexplained_cost: number } }
```
Rows sorted by `variance_cost` descending.

### `GET /analytics/consumption/{ingredient_id}?from&to`
```ts
{
  period: Period;
  ingredient: IngredientRef;
  summary: ConsumptionRow;
  daily: { date: string; weekday: number; expected_qty: number; actual_qty: number; waste_qty: number; variance_pct: number | null }[];
  by_weekday: { weekday: number; label: LocalizedText; avg_variance_pct: number }[]; // weekday 0=Sunday … 6=Saturday
}
```

### `GET /analytics/menu-insights?from&to` (P1)
```ts
type MenuInsight = {
  menu_item: MenuItemRef;
  units_sold: number;
  revenue: number;
  food_cost_pct: number;
  waste_cost: number;
  contribution_margin: number;   // revenue − food cost − attributed waste
  quadrant: "star" | "plowhorse" | "puzzle" | "dog";
  note: LocalizedText;
};
{ period: Period; items: MenuInsight[] }
```

---

## 8. Anomalies

```ts
type Anomaly = {
  id: number;
  type: AnomalyType;
  severity: Severity;
  ingredient: IngredientRef | null;
  menu_item: MenuItemRef | null;
  period: Period;
  metric: { name: string; observed: number; expected: number; deviation_pct: number; unit: string };
  title: LocalizedText;
  explanation: LocalizedText;     // "likely cause" wording
  evidence: { label: LocalizedText; value: number | string; unit: string | null }[];
  suggested_action: LocalizedText;
  recommendation_id: number | null;
  status: AnomalyStatus;
  detected_at: string;
};
```

| Method & path | Body / query | Response |
|---|---|---|
| `GET /anomalies` | `?status=open&severity` | `Paginated<Anomaly>` (high severity first, then newest) |
| `GET /anomalies/{id}` | – | `Anomaly` |
| `PATCH /anomalies/{id}` | `{ status: AnomalyStatus }` | `Anomaly` |
| `POST /anomalies/run` | – | `{ created: number, updated: number }` |

Example (S1):
```json
{
  "id": 7, "type": "consumption_spike", "severity": "high",
  "ingredient": { "id": 3, "name": { "ar": "موزاريلا", "en": "Mozzarella" }, "unit": "kg" },
  "menu_item": null,
  "period": { "from": "2026-10-26", "to": "2026-12-06" },
  "metric": { "name": "variance_pct_thursday", "observed": 0.25, "expected": 0.03, "deviation_pct": 0.22, "unit": "%" },
  "title": { "ar": "ارتفاع غير طبيعي في استهلاك الموزاريلا مساء الخميس", "en": "Unusual mozzarella consumption on Thursday evenings" },
  "explanation": { "ar": "استهلاك الموزاريلا مساء الخميس أعلى من المتوقع بنسبة 25% مقارنة بعدد البيتزا والكلزوني المباعة، ومعظم الهدر المسجل بين 7 و11 مساءً. السبب المرجح: حصص أكبر من الوصفة وقت الضغط.", "en": "Thursday-evening mozzarella use is 25% above what the pizzas and calzones sold should need, and most recorded waste is between 19:00 and 23:00. Likely cause: portions above the recipe during the rush." },
  "evidence": [
    { "label": { "ar": "الفرق بباقي الأيام", "en": "Variance on other days" }, "value": "+3%", "unit": null },
    { "label": { "ar": "هدر الموزاريلا المسجل مساء الخميس", "en": "Recorded mozzarella waste on Thursday evenings" }, "value": 0.9, "unit": "kg/day" },
    { "label": { "ar": "فترة الذروة للهدر", "en": "Peak waste window" }, "value": "19:00–23:00", "unit": null }
  ],
  "suggested_action": { "ar": "ثبّت كمية الموزاريلا لكل بيتزا بميزان أو كوب قياس مساء الخميس، وراجع الحصص مع الطاقم.", "en": "Use a scale or measuring cup for mozzarella on Thursday evenings and review portions with the team." },
  "recommendation_id": 3, "status": "open", "detected_at": "2026-12-07T08:00:00+02:00"
}
```

---

## 9. Forecast & purchasing

```ts
type DemandForecastRow = {
  date: string;
  menu_item: MenuItemRef;
  predicted_qty: number;
  lower: number;
  upper: number;
  usual_prep_qty: number | null;
  prep_suggestion: number | null;   // ceil(predicted_qty) for prepped items
};
```

| Method & path | Query | Response |
|---|---|---|
| `GET /forecast/demand` | `?start=YYYY-MM-DD&days=7` (start default tomorrow) | `{ model: string, generated_at: string, rows: DemandForecastRow[] }` |
| `GET /forecast/ingredients` | `?start&days=7` | `{ rows: { ingredient: IngredientRef; required_qty: number; on_hand_qty: number; shortfall_qty: number }[] }` |
| `GET /forecast/accuracy` | `?days=14` | `{ model: string, mape: number, baseline_mape: number, points: { date: string; predicted: number; actual: number }[] }` (totals across all items per day) |
| `GET /recommendations/purchasing` | `?days=3` | `{ horizon_days: number, rows: PurchaseRow[], total_cost: number }` |

```ts
type PurchaseRow = {
  ingredient: IngredientRef;
  forecast_need: number;
  on_hand_qty: number;
  expiring_before_use: number;
  safety_stock: number;
  recommended_qty: number;
  est_cost: number;
  order_by_date: string | null;
  reason: LocalizedText;
};
```

---

## 10. Recommendations (feedback loop)

```ts
type Recommendation = {
  id: number;
  type: RecommendationType;
  title: LocalizedText;
  body: LocalizedText;
  expected_monthly_saving: number;
  confidence: number;               // 0..1
  ingredient: IngredientRef | null;
  menu_item: MenuItemRef | null;
  anomaly_id: number | null;
  status: RecommendationStatus;
  created_at: string;
  decided_at: string | null;
  applied_at: string | null;
  result: null | {
    measured_at: string;
    actual_monthly_saving: number;
    note: LocalizedText;            // e.g. "Manakish dough waste fell 12% with no extra stock-outs."
  };
};
```

| Method & path | Body / query | Response |
|---|---|---|
| `GET /recommendations` | `?status` | `Paginated<Recommendation>` |
| `PATCH /recommendations/{id}` | `{ status: "accepted" \| "rejected" \| "applied" }` | `Recommendation` |
| `POST /recommendations/{id}/measure` | – | `Recommendation` (computes `result` by comparing 14 days before vs after `applied_at`; `409` if not applied or too recent — in `DEMO_MODE` it measures whatever data exists) |

---

## 11. What-If Simulator

`POST /simulate`
```ts
type SimulateRequest = {
  menu_item_id: number | null;     // null = all prepped items
  prep_change_pct: number;         // -0.15 = reduce prep by 15%
  portion_change_pct: number;      // -0.05 = 5% smaller portions
  safety_stock_change_pct: number; // 0.2 = +20% safety stock
  horizon_days: number;            // 7..90, default 30
};

type SimMetrics = {
  revenue: number;
  food_cost: number;
  waste_cost: number;
  profit: number;
  stockout_risk: number;          // 0..1
  lost_sales_units: number;
};

type SimulateResponse = {
  horizon_days: number;
  baseline: SimMetrics;
  scenario: SimMetrics;
  delta: SimMetrics;              // scenario − baseline
  monthly_saving: number;         // delta profit scaled to 30 days
  risk_level: Severity;
  notes: LocalizedText[];         // plain-language risks
  assumptions: LocalizedText[];   // the model's stated assumptions
};
```

---

## 12. AI Advisor

`POST /advisor/chat`
```ts
type AdvisorRequest = {
  message: string;
  lang: "ar" | "en";
  conversation_id?: number;
};

type AdvisorSource = {
  kind: "metric" | "query" | "anomaly" | "forecast";
  label: LocalizedText;            // e.g. "Waste by ingredient"
  period: Period | null;
  sql?: string;                    // when kind = "query" (read-only SQL that produced the numbers)
};

type AdvisorResponse = {
  conversation_id: number;
  answer: string;                  // markdown, in `lang`
  sources: AdvisorSource[];        // at least one when the answer contains numbers
  data: null | {
    kind: "table" | "bar" | "line";
    title: LocalizedText;
    columns: { key: string; label: LocalizedText; unit: string | null }[];
    rows: Record<string, string | number>[];
  };
  suggested_questions: string[];   // in `lang`, 2–4 items
};
```

| Method & path | Response |
|---|---|
| `POST /advisor/chat` | `AdvisorResponse` (`503 llm_unavailable` if the LLM is down) |
| `GET /advisor/conversations/{id}` | `{ id, messages: { role: "user" \| "assistant"; content: string; sources?: AdvisorSource[]; data?: AdvisorResponse["data"]; created_at: string }[] }` |
| `GET /advisor/suggestions?lang=ar` | `{ questions: string[] }` starter questions |

Non-streaming in v1. (SSE streaming is a possible v1.x additive endpoint: `POST /advisor/chat/stream`.)

---

## 13. Import real data (P1)

`POST /import/{kind}` — `kind` = `sales` | `purchases` | `waste` | `stock_counts` | `menu_items` | `recipes` | `ingredients`
- Body: `multipart/form-data` with `file` (CSV, UTF-8, header row as in `data/import-templates/{kind}.csv`). Query `?partial=true` to insert valid rows even if some fail (default: all-or-nothing).
- Menu items and ingredients may be referenced by `id`, `name_ar`, or `name_en`.
```ts
type ImportResult = {
  kind: string;
  inserted: number;
  skipped: number;
  errors: { row: number; column: string | null; message: LocalizedText }[];
  committed: boolean;            // false when errors exist and partial=false
};
```
Imported rows get `data_source = "import"`. After an import, FE should call `POST /anomalies/run`.

## 14. Submission views (additive)

- `GET /branches` lists the configured main branch, with `id`, localized `name` and `city`, and `is_demo`. `GET /analytics/branches?from&to` returns `period`, `ranked_by: "waste_pct"`, and rows with the branch, rank, sales, meals, waste cost/rate, food-cost rate and waste per meal. One branch is configured in this release.
- `GET /alerts?status=all|unread` returns `items`, `total` and `unread`. Each open anomaly yields an alert with `id`, `type: "anomaly"`, severity, localized title and body, link, timestamp and read state. `PATCH /alerts/{id}` accepts `{ "read": true }` and persists the state.
- `GET /reports/summary?period=day|week|month&date` returns `period_type`, `period`, `previous_period`, `kpis`, `top_losses`, `waste_by_reason`, `anomalies`, `recommendations` and `generated_at`. The end date defaults to yesterday. Periods cover 1, 7 or 30 inclusive days.

## 15. Stock at risk and daily specials (additive)

- `GET /recommendations/use-it-up?days=1..7`: expiring batches with projected at-risk quantities and dishes that use them, based on the existing FEFO expiry forecast.
- `GET/POST /specials` and `PATCH /specials/{id}`: list, create and end daily offers. One offer per dish or targeted ingredient per day. The active filter shows today's open offers.
- `POST /sales` supports optional `lines[].special_id`. For linked sales, the server verifies the dish and the offer window, applies the offer price and records recipe use in the same inventory transaction. Use whole numbered portions in the UI; regular sales remain supported.
- A closed offer reports tagged portions and ingredient use. Its `value_saved` field is the estimated purchase value of the portion of this usage that was originally forecast to be at risk.
- `POST /recommendations/use-it-up/ideas` creates bilingual recipe proposals from in-stock ingredients via the configured model. The server checks the recipe and computes prices from ingredient costs. `POST /menu-items` accepts optional `is_active: false` for hidden drafts.

## Changelog
| Version | Date | Lane | Change |
|---|---|---|---|
| 1.0.0 | 2026-12-07 | both | Initial contract |
| 1.4.0 | 2026-12-14 | both | At-risk stock, daily specials, linked sales, and hidden dish drafts. |
| 1.3.0 | 2026-12-09 | both | Add submission views and settings.demo_mode. Implement scale contract. |
| 1.2.0 | 2026-12-08 | BE | Add `by=shift` waste breakdown to match the FE proposal; clarify mixed-unit quantity nulls and attribution. |
| 1.1.0 | 2026-12-07 | both | Real Juthoor menu: `MenuCategory` now has the restaurant's 18 sections; `IngredientCategory` adds `hookah`; `WasteSource` adds `import`; `GET /menu-categories`; `settings.data_sources`; `POST /data/clear-seed`; §13 import. Examples switched from chicken to the menu's real ingredients. |

/**
 * Mirrors docs/API_CONTRACT.md — version 1.1.0.
 * Update this file first whenever the contract changes, then mocks, then UI.
 */

// ---------- 0. Shared ----------
export type LocalizedText = { ar: string; en: string }

export type Unit = 'kg' | 'l' | 'pcs'
export type IngredientCategory = 'protein' | 'dairy' | 'produce' | 'dry' | 'sauce' | 'beverage' | 'prepared' | 'hookah'
export type MenuCategory =
  | 'pizza' | 'pasta' | 'manakish' | 'focaccia' | 'salad' | 'calzone' | 'appetizer'
  | 'hot_drink' | 'cold_drink' | 'iced_coffee' | 'mojito' | 'milkshake' | 'smoothie'
  | 'hookah' | 'dessert' | 'main' | 'breakfast' | 'sandwich'
export type WasteReason = 'overproduction' | 'expiration' | 'spoilage' | 'prep_error' | 'customer_return' | 'portioning_error'
export type WasteStage = 'storage' | 'prep' | 'cooking' | 'service'
export type WasteSource = 'manual' | 'nlp' | 'voice' | 'iot' | 'seed' | 'import'
export type Severity = 'low' | 'medium' | 'high'
export type StockStatus = 'ok' | 'low' | 'out'
export type BatchStatus = 'ok' | 'expiring' | 'expired'
export type VarianceStatus = 'ok' | 'watch' | 'alert'
export type AnomalyType = 'consumption_spike' | 'waste_spike' | 'expiry_risk' | 'cost_change'
export type AnomalyStatus = 'open' | 'acknowledged' | 'resolved'
export type RecommendationType = 'reduce_prep' | 'use_expiring' | 'adjust_portion' | 'purchase' | 'menu_change'
export type RecommendationStatus = 'pending' | 'accepted' | 'rejected' | 'applied'

export type IngredientRef = { id: number; name: LocalizedText; unit: Unit }
export type MenuItemRef = { id: number; name: LocalizedText }
export type Period = { from: string; to: string }
export type Paginated<T> = { items: T[]; total: number }

export type ApiErrorCode = 'validation_error' | 'not_found' | 'conflict' | 'llm_unavailable' | 'unauthorized' | 'internal_error'
export type ApiError = {
  error: {
    code: ApiErrorCode
    message: string
    message_localized?: LocalizedText
    details?: Record<string, unknown>
  }
}

/** Query params shared by period-based endpoints. */
export type PeriodQuery = { from?: string; to?: string }

// ---------- 1. Meta ----------
export type Health = { status: 'ok'; version: string; db: 'ok' | 'down'; llm: 'ok' | 'unavailable' }

export type Settings = {
  restaurant: { id: number; name: LocalizedText }
  currency: 'ILS'
  timezone: string
  today: string
  data_range: Period
  data_sources: { seed: boolean; import: boolean; app: boolean }
  demo_mode?: boolean
}

export type DemoResetResult = { status: 'ok'; seeded_at: string }
export type ClearSeedResult = { deleted: { sales: number; waste_entries: number; inventory_batches: number; stock_counts: number } }

// ---------- 2. Ingredients & inventory ----------
export type Ingredient = {
  id: number
  name: LocalizedText
  unit: Unit
  category: IngredientCategory
  unit_cost: number
  shelf_life_days: number
  min_stock: number
  safety_stock: number
  lead_time_days: number
  pack_size: number
}

export type Batch = {
  id: number
  qty_received: number
  qty_remaining: number
  unit_cost: number
  received_at: string
  expires_at: string
  days_to_expiry: number
  status: BatchStatus
}

export type InventoryItem = {
  ingredient: IngredientRef & { category: IngredientCategory; unit_cost: number; min_stock: number }
  on_hand_qty: number
  on_hand_value: number
  status: StockStatus
  nearest_expiry: string | null
  batches: Batch[]
}

export type ExpiringBatch = {
  batch: Batch
  ingredient: IngredientRef
  value: number
  forecast_need_until_expiry: number
  at_risk_qty: number
  use_in: MenuItemRef[]
  suggestion: LocalizedText
}

export type PurchaseCreate = {
  ingredient_id: number
  qty: number
  unit_cost: number
  received_at?: string
  expires_at?: string
  supplier_name?: string
}

export type StockCountCreate = { ingredient_id: number; counted_qty: number; counted_at?: string }
export type StockCount = { id: number; ingredient_id: number; counted_qty: number; counted_at: string }

// ---------- 3. Menu & recipes ----------
export type RecipeLine = { ingredient: IngredientRef; qty: number; cost: number }

export type MenuItem = {
  id: number
  name: LocalizedText
  category: MenuCategory
  price: number
  is_active: boolean
  is_prepped: boolean
  usual_prep_qty: number | null
  recipe: RecipeLine[]
  food_cost: number
  food_cost_pct: number
}

export type MenuCategoryInfo = { key: MenuCategory; name: LocalizedText; item_count: number }

export type MenuItemCreate = {
  name: LocalizedText
  category: MenuCategory
  price: number
  is_active?: boolean
  is_prepped: boolean
  usual_prep_qty?: number | null
  recipe: { ingredient_id: number; qty: number }[]
}

// ---------- 4. Sales ----------
export type SalesGroupBy = 'day' | 'menu_item' | 'hour'
export type SalesRow = { key: string; label: LocalizedText; qty: number; revenue: number }
export type SalesSummary = { period: Period; group_by: SalesGroupBy; rows: SalesRow[]; totals: { qty: number; revenue: number } }
export type SalesCreate = { sold_at?: string; lines: { menu_item_id: number; qty: number; unit_price?: number; special_id?: number }[] }

// ---------- 5. Waste ----------
export type WasteEntry = {
  id: number
  ingredient: IngredientRef
  qty: number
  unit_cost: number
  cost: number
  reason: WasteReason
  stage: WasteStage
  source: WasteSource
  note: string | null
  logged_at: string
}

export type WasteCreate = {
  ingredient_id: number
  qty: number
  reason: WasteReason
  stage: WasteStage
  source?: WasteSource
  note?: string
  logged_at?: string
}

export type WasteList = Paginated<WasteEntry> & { total_cost: number }

export type WasteQuery = PeriodQuery & {
  reason?: WasteReason
  stage?: WasteStage
  ingredient_id?: number
  source?: WasteSource
  limit?: number
  offset?: number
}

export type WasteDraft = {
  ingredient: IngredientRef | null
  qty: number | null
  unit: Unit | null
  reason: WasteReason | null
  stage: WasteStage | null
  note: string | null
  estimated_cost: number | null
}

export type WasteParseResult = {
  draft: WasteDraft
  confidence: number
  missing_fields: string[]
  parser: 'llm' | 'rules'
}

// ---------- 6. IoT ----------
export type IotReading = {
  id: number
  device_id: string
  weight_kg: number
  measured_at: string
  status: 'pending' | 'assigned' | 'discarded'
}

export type IotAssign = {
  ingredient_id: number
  reason: WasteReason
  stage: WasteStage
  note?: string
  qty_override?: number
}

// ---------- 7. Analytics ----------
export type Kpi = { value: number; previous: number | null; delta_pct: number | null }

export type KpiKey =
  | 'sales_total' | 'meals_sold' | 'actual_food_cost' | 'food_cost_pct' | 'waste_cost' | 'waste_pct'
  | 'waste_per_meal' | 'expired_stock_value' | 'inventory_turnover' | 'forecast_accuracy'
  | 'estimated_savings' | 'realized_savings'

export type Overview = {
  period: Period
  previous_period: Period
  kpis: Record<KpiKey, Kpi>
  top_waste_ingredients: { ingredient: IngredientRef; cost: number; qty: number; share: number }[]
  open_anomalies: number
  pending_recommendations: number
}

export type BreakdownBy = 'ingredient' | 'reason' | 'stage' | 'weekday' | 'hour' | 'menu_item'
export type BreakdownRow = { key: string; label: LocalizedText; qty: number | null; cost: number; share: number; count: number }
export type WasteBreakdown = { period: Period; by: BreakdownBy; rows: BreakdownRow[]; total_cost: number }

export type WasteTrend = {
  period: Period
  interval: 'day' | 'week'
  points: { date: string; waste_cost: number; sales_total: number; waste_pct_of_sales: number }[]
}

export type ConsumptionRow = {
  ingredient: IngredientRef
  expected_qty: number
  actual_qty: number
  recorded_waste_qty: number
  variance_qty: number
  variance_pct: number | null
  unexplained_qty: number
  variance_cost: number
  unexplained_cost: number
  status: VarianceStatus
  data_quality: 'measured' | 'estimated'
}

export type Consumption = { period: Period; rows: ConsumptionRow[]; totals: { variance_cost: number; unexplained_cost: number } }

export type ConsumptionDetail = {
  period: Period
  ingredient: IngredientRef
  summary: ConsumptionRow
  daily: { date: string; weekday: number; expected_qty: number; actual_qty: number; waste_qty: number; variance_pct: number | null }[]
  by_weekday: { weekday: number; label: LocalizedText; avg_variance_pct: number }[]
}

export type MenuInsight = {
  menu_item: MenuItemRef
  units_sold: number
  revenue: number
  food_cost_pct: number
  waste_cost: number
  contribution_margin: number
  quadrant: 'star' | 'plowhorse' | 'puzzle' | 'dog'
  note: LocalizedText
}

export type MenuInsights = { period: Period; items: MenuInsight[] }

// ---------- 8. Anomalies ----------
export type Anomaly = {
  id: number
  type: AnomalyType
  severity: Severity
  ingredient: IngredientRef | null
  menu_item: MenuItemRef | null
  period: Period
  metric: { name: string; observed: number; expected: number; deviation_pct: number; unit: string }
  title: LocalizedText
  explanation: LocalizedText
  evidence: { label: LocalizedText; value: number | string; unit: string | null }[]
  suggested_action: LocalizedText
  recommendation_id: number | null
  status: AnomalyStatus
  detected_at: string
}

// ---------- 9. Forecast & purchasing ----------
export type DemandForecastRow = {
  date: string
  menu_item: MenuItemRef
  predicted_qty: number
  lower: number
  upper: number
  usual_prep_qty: number | null
  prep_suggestion: number | null
}

export type DemandForecast = { model: string; generated_at: string; rows: DemandForecastRow[] }

export type IngredientForecast = {
  rows: { ingredient: IngredientRef; required_qty: number; on_hand_qty: number; shortfall_qty: number }[]
}

export type ForecastAccuracy = {
  model: string
  mape: number
  baseline_mape: number
  points: { date: string; predicted: number; actual: number }[]
}

export type PurchaseRow = {
  ingredient: IngredientRef
  forecast_need: number
  on_hand_qty: number
  expiring_before_use: number
  safety_stock: number
  recommended_qty: number
  est_cost: number
  order_by_date: string | null
  reason: LocalizedText
}

export type PurchasingRecommendations = { horizon_days: number; rows: PurchaseRow[]; total_cost: number }

// ---------- 10. Recommendations ----------
export type Recommendation = {
  id: number
  type: RecommendationType
  title: LocalizedText
  body: LocalizedText
  expected_monthly_saving: number
  confidence: number
  ingredient: IngredientRef | null
  menu_item: MenuItemRef | null
  anomaly_id: number | null
  status: RecommendationStatus
  created_at: string
  decided_at: string | null
  applied_at: string | null
  result: null | { measured_at: string; actual_monthly_saving: number; note: LocalizedText }
}

// ---------- 11. Simulator ----------
export type SimulateRequest = {
  menu_item_id: number | null
  prep_change_pct: number
  portion_change_pct: number
  safety_stock_change_pct: number
  horizon_days: number
}

export type SimMetrics = {
  revenue: number
  food_cost: number
  waste_cost: number
  profit: number
  stockout_risk: number
  lost_sales_units: number
}

export type SimulateResponse = {
  horizon_days: number
  baseline: SimMetrics
  scenario: SimMetrics
  delta: SimMetrics
  monthly_saving: number
  risk_level: Severity
  notes: LocalizedText[]
  assumptions: LocalizedText[]
}

// ---------- 12. Advisor ----------
export type AdvisorRequest = { message: string; lang: 'ar' | 'en'; conversation_id?: number }

export type AdvisorSource = {
  kind: 'metric' | 'query' | 'anomaly' | 'forecast'
  label: LocalizedText
  period: Period | null
  sql?: string
}

export type AdvisorData = null | {
  kind: 'table' | 'bar' | 'line'
  title: LocalizedText
  columns: { key: string; label: LocalizedText; unit: string | null }[]
  rows: Record<string, string | number>[]
}

export type AdvisorResponse = {
  conversation_id: number
  answer: string
  sources: AdvisorSource[]
  data: AdvisorData
  suggested_questions: string[]
}

export type AdvisorConversation = {
  id: number
  messages: { role: 'user' | 'assistant'; content: string; sources?: AdvisorSource[]; data?: AdvisorData; created_at: string }[]
}

// ---------- 13. Import ----------
export type ImportKind = 'sales' | 'purchases' | 'waste' | 'stock_counts' | 'menu_items' | 'recipes' | 'ingredients'

export type ImportResult = {
  kind: string
  inserted: number
  skipped: number
  errors: { row: number; column: string | null; message: LocalizedText }[]
  committed: boolean
}

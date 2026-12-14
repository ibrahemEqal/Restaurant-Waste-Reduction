/**
 * Types for endpoints FE has proposed to BE (docs/STATUS.md → Requests for BE)
 * that are not in docs/API_CONTRACT.md yet. FE mocks them; when BE adds them to
 * the contract, move each type into types.ts and match the contract's shape.
 */
import type { AdvisorSource, BreakdownBy, IngredientCategory, IngredientRef, Kpi, KpiKey, LocalizedText, MenuCategory, MenuItemRef, Period, Severity } from './types'

// ---------- Alerts (FE-5.5) ----------
export type AlertType = 'expiring' | 'low_stock' | 'out_of_stock' | 'anomaly' | 'forecast_shortfall'

export type Alert = {
  id: string
  type: AlertType
  severity: Severity
  title: LocalizedText
  body: LocalizedText
  /** App path that explains the alert, e.g. "/inventory". */
  link: string
  created_at: string
  read: boolean
}

export type AlertList = { items: Alert[]; total: number; unread: number }

// ---------- Reports (FE-5.6) ----------
export type ReportPeriod = 'day' | 'week' | 'month'

export type ReportSummary = {
  period_type: ReportPeriod
  period: Period
  previous_period: Period
  kpis: Record<KpiKey, Kpi>
  top_losses: { ingredient: IngredientRef; cost: number; qty: number; share: number }[]
  waste_by_reason: { key: string; label: LocalizedText; cost: number; share: number }[]
  anomalies: { id: number; title: LocalizedText; severity: Severity; status: string }[]
  recommendations: { id: number; title: LocalizedText; status: string; expected_monthly_saving: number; actual_monthly_saving: number | null }[]
  generated_at: string
}

// ---------- Shift patterns and waste forecast (FE-5.7) ----------
export type Shift = 'morning' | 'lunch' | 'evening'
export type ProposedBreakdownBy = BreakdownBy | 'shift'

export type WasteForecastDay = { date: string; expected_waste_cost: number; low: number; high: number }

export type StockoutRisk = {
  ingredient: IngredientRef
  on_hand: number
  daily_need: number
  days_of_cover: number
  /** First forecast day the stock no longer covers. */
  runs_out_on: string
  lead_time_days: number
  used_by: MenuItemRef[]
}

export type WasteForecast = {
  model: string
  days: WasteForecastDay[]
  total_expected: number
  /** Same window last period, for comparison. */
  previous_actual: number
  stockout_risk: StockoutRisk[]
}

// ---------- Suppliers (FE-6.1) ----------
export type SupplierRef = { id: number; name: LocalizedText }

export type Supplier = SupplierRef & {
  categories: IngredientCategory[]
  lead_time_days: number
  /** Ingredients this supplier delivers. */
  ingredient_ids: number[]
}

export type SupplierStats = {
  supplier: SupplierRef
  purchased_value: number
  deliveries: number
  /** 0–1 share of deliveries that arrived on the agreed day. */
  on_time_rate: number
  /** 0–1 share of delivered quantity rejected at receiving. */
  rejection_rate: number
  /** 0–1 share of delivered quantity later logged as expired or spoiled. */
  spoilage_rate: number
}

export type SupplierOption = {
  supplier: SupplierRef
  avg_unit_cost: number
  spoilage_rate: number
  /** avg_unit_cost / (1 − spoilage_rate): what one usable unit really costs. */
  true_cost_per_usable_unit: number
  /** 0–1 share of this ingredient bought from this supplier in the period. */
  share: number
}

export type SupplierComparison = {
  ingredient: IngredientRef
  monthly_qty: number
  options: SupplierOption[]
  best_supplier_id: number
  /** Monthly ₪ saved if every unit came from the best supplier (estimate). */
  monthly_saving_if_switched: number
}

export type SupplierAnalytics = {
  period: Period
  suppliers: SupplierStats[]
  comparisons: SupplierComparison[]
}

// ---------- Environmental impact (FE-6.2) ----------
export type ImpactRow = {
  ingredient: IngredientRef
  food_group: LocalizedText
  waste_qty: number
  waste_kg: number
  /** kg CO₂e per kg of food; null when no factor applies (e.g. water, charcoal). */
  factor: number | null
  co2e_kg: number | null
}

export type Impact = {
  period: Period
  previous_period: Period
  waste_kg: number
  co2e_kg: number
  previous_waste_kg: number
  previous_co2e_kg: number
  rescued_kg: number
  rescued_co2e_kg: number
  rows: ImpactRow[]
  factor_source: string
}

// ---------- Food rescue / donation (FE-6.3) ----------
export type RescueStatus = 'open' | 'reserved' | 'picked_up' | 'expired'
export type SafetyCheck = 'kept_cold' | 'within_date' | 'sealed_labelled' | 'never_served'

export type RescuePartner = { id: number; name: LocalizedText; kind: 'charity' | 'community_kitchen' | 'shelter'; area: LocalizedText; pickup_hours: string }

export type RescueOffer = {
  id: number
  ingredient: IngredientRef
  qty: number
  est_kg: number
  value: number
  status: RescueStatus
  partner: { id: number; name: LocalizedText } | null
  pickup_by: string
  note: string | null
  created_at: string
  picked_up_at: string | null
}

export type RescueOfferList = {
  items: RescueOffer[]
  summary: { picked_up: number; rescued_kg: number; rescued_value: number }
}

export type RescueOfferCreate = {
  ingredient_id: number
  qty: number
  pickup_by: string
  partner_id?: number
  note?: string
  /** Every check must be true or the API answers 422. */
  safety_checks: Record<SafetyCheck, boolean>
}

export type RescueOfferPatch = { status: RescueStatus; partner_id?: number }

// ---------- Budget (FE-6.4) ----------
export type Budget = { month: string; amount: number; updated_at: string }

export type BudgetAnalytics = {
  /** "YYYY-MM". */
  month: string
  budget: number | null
  spent_to_date: number
  days_elapsed: number
  days_in_month: number
  /** null until at least one day of the month has passed. */
  projected_month_end: number | null
  /** projected − budget; positive means over budget. */
  projected_variance: number | null
  status: 'on_track' | 'at_risk' | 'over' | 'no_budget'
  /** Every day of the month; spend and cumulative are null for days still to come. */
  daily: { date: string; spend: number | null; cumulative: number | null; budget_line: number | null }[]
  by_category: { category: IngredientCategory; spend: number; share: number }[]
}

// ---------- Knowledge base (FE-6.5) ----------
export type KnowledgeDocSummary = { id: string; title: LocalizedText; summary: LocalizedText; tags: string[]; updated_at: string }
export type KnowledgeDoc = KnowledgeDocSummary & { body: LocalizedText }

/** AdvisorSource plus a proposed `document` kind that cites a knowledge-base page. */
export type ProposedAdvisorSource = Omit<AdvisorSource, 'kind'> & { kind: AdvisorSource['kind'] | 'document'; doc_id?: string }

// ---------- Benchmarks (FE-6.6) ----------
export type Benchmark = {
  metric: 'food_cost_pct' | 'waste_pct' | 'waste_per_meal' | 'unexplained_pct'
  ours: number
  unit: 'pct' | 'ils'
  range_low: number
  range_high: number
  better: 'lower' | 'higher'
  position: 'better' | 'within' | 'worse'
  source: LocalizedText
  /** false while the range is a placeholder without a published citation. */
  cited: boolean
}

export type Benchmarks = { period: Period; segment: LocalizedText; items: Benchmark[] }

// ---------- Multi-branch (FE-7.1) ----------
export type Branch = {
  id: number
  name: LocalizedText
  city: LocalizedText
  /** true for made-up branches that exist only to demo the feature. */
  is_demo: boolean
}

export type BranchComparisonRow = {
  branch: Branch
  sales_total: number
  meals_sold: number
  waste_cost: number
  waste_pct: number
  food_cost_pct: number
  waste_per_meal: number
  /** 1 = lowest waste %. */
  rank: number
}

export type BranchComparison = { period: Period; ranked_by: 'waste_pct'; rows: BranchComparisonRow[] }

// ---------- Users & roles (FE-7.2) ----------
export type UserRole = 'owner' | 'manager' | 'kitchen'
export type UserStatus = 'active' | 'invited' | 'disabled'

export type User = {
  id: number
  name: string
  email: string
  role: UserRole
  /** null = every branch. */
  branch_ids: number[] | null
  status: UserStatus
  last_login_at: string | null
}

export type LoginRequest = { email: string; password: string }
export type LoginResponse = { token: string; expires_at: string; user: User }
export type UserCreate = { name: string; email: string; role: UserRole; branch_ids?: number[] | null }
export type UserPatch = { role?: UserRole; status?: 'active' | 'disabled'; branch_ids?: number[] | null }

// ---------- Portion check (FE-7.3, experimental) ----------
export type PortionEstimate = {
  menu_item: MenuItemRef
  estimated_g: number
  recipe_g: number
  /** (estimated − recipe) / recipe. */
  diff_pct: number
  status: 'ok' | 'over' | 'under'
  /** 0–1. */
  confidence: number
  /** Food cost per plate above the recipe when over, else 0 (estimate). */
  extra_cost_per_plate: number
  model: string
  experimental: true
}

// ---------- Use it up (FE-8, F30) ----------
export type UseItUpDish = {
  menu_item: MenuItemRef
  category: MenuCategory
  price: number
  /** Ingredient qty in one plate (base unit). */
  qty_per_portion: number
  /** Plates to sell beyond the forecast to use the whole at-risk qty. */
  extra_portions: number
  /** Average plates sold per day (last 4 weeks). */
  usual_per_day: number
  at_risk_value_per_plate: number
  margin_per_plate: number
  food_cost_pct: number
  /** Today's active special for this dish, if any. */
  special_id: number | null
}

export type UseItUpItem = {
  ingredient: IngredientRef
  batch_id: number
  expires_at: string
  days_to_expiry: number
  /** Qty left in this batch. */
  batch_qty: number
  /** Qty the forecast will not use before expiry. */
  at_risk_qty: number
  at_risk_value: number
  dishes: UseItUpDish[]
}

export type UseItUp = { days: number; generated_at: string; at_risk_value: number; items: UseItUpItem[] }

export type SpecialStatus = 'active' | 'ended'
/** Measured after the special ends, from its sales. */
export type SpecialResult = { portions_sold: number; qty_used: number; value_saved: number }
export type Special = {
  id: number
  date: string
  menu_item: MenuItemRef
  /** The at-risk ingredient it is meant to use. */
  ingredient: IngredientRef | null
  price: number
  /** 0–1. */
  discount_pct: number
  special_price: number
  target_portions: number
  status: SpecialStatus
  created_at: string
  result: SpecialResult | null
}
export type SpecialCreate = { menu_item_id: number; ingredient_id?: number | null; discount_pct: number; target_portions: number }
export type SpecialPatch = { status: 'ended' }

export type DishIdeaLine = { ingredient: IngredientRef; qty: number; cost: number; at_risk: boolean }
/** LLM proposes the dish; cost and price come from SQL over the recipe. */
export type DishIdea = {
  name: LocalizedText
  description: LocalizedText
  category: MenuCategory
  recipe: DishIdeaLine[]
  cost_per_plate: number
  suggested_price: number
  food_cost_pct: number
  ai_generated: true
}
export type DishIdeasRequest = { ingredient_ids?: number[] }
export type DishIdeas = { generated_at: string; model: string; based_on: IngredientRef[]; ideas: DishIdea[] }

// ---------- Customer feedback AI (FE-9, F31) ----------
export type FeedbackTopic = 'taste' | 'portion' | 'temperature' | 'price' | 'wait' | 'service' | 'cleanliness'
export type Sentiment = 'positive' | 'neutral' | 'negative'
export type FeedbackSource = 'app' | 'qr' | 'import'

export type Feedback = {
  id: number
  menu_item: MenuItemRef
  /** 1–5 stars. */
  rating: number
  comment: string | null
  /** Set by the model from the comment (or from the rating when there is no comment). */
  sentiment: Sentiment
  topics: FeedbackTopic[]
  source: FeedbackSource
  created_at: string
}
export type FeedbackCreate = { menu_item_id: number; rating: number; comment?: string | null; source?: FeedbackSource }
export type FeedbackFilters = { from: string; to: string; menu_item_id?: number; sentiment?: Sentiment; topic?: FeedbackTopic; limit?: number; offset?: number }

export type FeedbackDish = {
  menu_item: MenuItemRef
  category: MenuCategory
  avg_rating: number
  /** null when the dish had no ratings in the previous period. */
  previous_avg_rating: number | null
  count: number
  negative_pct: number
  /** Most mentioned topics in negative comments, most first. */
  top_complaints: FeedbackTopic[]
}

export type FeedbackAnalytics = {
  period: Period
  previous_period: Period
  summary: { avg_rating: number | null; previous_avg_rating: number | null; count: number; previous_count: number; positive_pct: number; negative_pct: number }
  distribution: { rating: number; count: number }[]
  trend: { week_start: string; avg_rating: number | null; count: number }[]
  topics: { topic: FeedbackTopic; count: number; negative_count: number }[]
  dishes: FeedbackDish[]
}

export type FeedbackInsight = {
  id: string
  kind: 'fix' | 'keep' | 'watch'
  priority: 'high' | 'medium' | 'low'
  menu_item: MenuItemRef | null
  topic: FeedbackTopic | null
  title: LocalizedText
  advice: LocalizedText
  evidence: { comment_count: number; avg_rating: number | null; quotes: { id: number; text: string; rating: number }[] }
  /** Service-stage returns of this dish's ingredients in the period (shared with other dishes that use them). */
  linked_waste: { cost: number; entries: number } | null
}
export type FeedbackInsights = { period: Period; generated_at: string; model: string; insights: FeedbackInsight[] }

// ---------- Loyalty card (FE-10, F32) ----------
export type LoyaltyTier = 'bronze' | 'silver' | 'gold'

export type LoyaltyMember = {
  id: number
  name: string
  /** Only the last digits; staff never needs the full number on screen. */
  phone_masked: string
  /** Printed on the card; the cashier types it (or scans it later). */
  card_code: string
  tier: LoyaltyTier
  /** Current balance. */
  points: number
  /** Points earned in the last 12 months: decides the tier. */
  points_12m: number
  visits: number
  total_spent: number
  joined_at: string
  last_visit_at: string | null
}

export type LoyaltyReason = 'purchase' | 'special' | 'feedback' | 'signup' | 'reward' | 'expiry'
export type LoyaltyTransaction = {
  id: number
  member_id: number
  /** Positive when earned, negative when spent or expired. */
  points: number
  reason: LoyaltyReason
  /** Bill amount for purchases. */
  amount: number | null
  reward: { id: number; name: LocalizedText } | null
  created_at: string
}

export type LoyaltyReward = {
  id: number
  name: LocalizedText
  points_cost: number
  /** Approximate cost to the restaurant, for the liability estimate. */
  cost_ils: number
  min_tier: LoyaltyTier
  is_active: boolean
}
export type LoyaltyRewardCreate = { name: LocalizedText; points_cost: number; cost_ils: number; min_tier: LoyaltyTier }
export type LoyaltyRewardPatch = Partial<LoyaltyRewardCreate> & { is_active?: boolean }

export type LoyaltyTierRule = { tier: LoyaltyTier; min_points_12m: number; perk: LocalizedText }
export type LoyaltyRules = {
  points_per_ils: number
  /** Points multiplier on today's specials (F30): moves stock at risk. */
  special_multiplier: number
  feedback_points: number
  signup_points: number
  expiry_months: number
  /** ₪ value of one point, to show the liability. */
  point_value_ils: number
  tiers: LoyaltyTierRule[]
}

// Customer app
export type LoyaltyJoin = { name: string; phone: string; consent: boolean }
export type LoyaltySession = { token: string; member: LoyaltyMember }
export type CustomerCard = {
  member: LoyaltyMember
  next_tier: { tier: LoyaltyTier; points_needed: number } | null
  rules: Pick<LoyaltyRules, 'special_multiplier' | 'feedback_points' | 'points_per_ils' | 'expiry_months'>
  rewards: (LoyaltyReward & { can_redeem: boolean })[]
  history: LoyaltyTransaction[]
}

// Cashier
export type LoyaltyEarn = { member_id: number; kind: 'earn'; amount: number; special_amount?: number }
export type LoyaltyRedeem = { member_id: number; kind: 'redeem'; reward_id: number }
export type LoyaltyTxResult = { member: LoyaltyMember; transactions: LoyaltyTransaction[] }
export type LoyaltyMemberDetail = { member: LoyaltyMember; transactions: LoyaltyTransaction[] }

export type LoyaltyAnalytics = {
  period: Period
  members_total: number
  new_members: number
  active_members: number
  /** Active members with 2+ visits in the period ÷ active members. */
  repeat_rate: number
  member_sales: number
  /** Member sales ÷ all sales in the period. */
  member_sales_share: number
  points_issued: number
  points_redeemed: number
  bonus_specials: number
  bonus_feedback: number
  liability_points: number
  liability_ils: number
  by_tier: { tier: LoyaltyTier; members: number }[]
  top_rewards: { reward: { id: number; name: LocalizedText }; count: number }[]
  weekly: { week_start: string; visits: number; points_issued: number; points_redeemed: number }[]
}

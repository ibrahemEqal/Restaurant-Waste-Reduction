/**
 * Types for endpoints FE has proposed to BE (docs/STATUS.md → Requests for BE)
 * that are not in docs/API_CONTRACT.md yet. FE mocks them; when BE adds them to
 * the contract, move each type into types.ts and match the contract's shape.
 */
import type { BreakdownBy, IngredientRef, Kpi, KpiKey, LocalizedText, MenuItemRef, Period, Severity } from './types'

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

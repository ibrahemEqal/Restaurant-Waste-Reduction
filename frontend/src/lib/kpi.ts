import type { KpiKey } from '@/api/types'
import type { Lang } from '@/i18n'
import { formatMoney, formatNumber, formatPct } from './format'

export type Polarity = 'higher_is_better' | 'lower_is_better'
type KpiFormat = 'money' | 'count' | 'pct' | 'times'

/** How each KPI is shown and which direction is good (DESIGN_SYSTEM §1 "Delta polarity"). */
export const KPI_META: Record<KpiKey, { polarity: Polarity; format: KpiFormat }> = {
  sales_total: { polarity: 'higher_is_better', format: 'money' },
  meals_sold: { polarity: 'higher_is_better', format: 'count' },
  actual_food_cost: { polarity: 'lower_is_better', format: 'money' },
  food_cost_pct: { polarity: 'lower_is_better', format: 'pct' },
  waste_cost: { polarity: 'lower_is_better', format: 'money' },
  waste_pct: { polarity: 'lower_is_better', format: 'pct' },
  waste_per_meal: { polarity: 'lower_is_better', format: 'money' },
  expired_stock_value: { polarity: 'lower_is_better', format: 'money' },
  inventory_turnover: { polarity: 'higher_is_better', format: 'times' },
  forecast_accuracy: { polarity: 'higher_is_better', format: 'pct' },
  estimated_savings: { polarity: 'higher_is_better', format: 'money' },
  realized_savings: { polarity: 'higher_is_better', format: 'money' },
}

export function formatKpi(key: KpiKey, value: number, lang: Lang): string {
  const { format } = KPI_META[key]
  if (format === 'money') return formatMoney(value, lang, { compact: true })
  if (format === 'pct') return formatPct(value, lang)
  if (format === 'times') return `${formatNumber(value, lang, 1)}×`
  return formatNumber(value, lang, 0)
}

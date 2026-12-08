/** Display bands for food cost % of price (DESIGN_SYSTEM status colors). Café & pizzeria target: under 30%. */
export function foodCostTone(pct: number): 'success' | 'warning' | 'danger' {
  return pct > 0.35 ? 'danger' : pct > 0.3 ? 'warning' : 'success'
}

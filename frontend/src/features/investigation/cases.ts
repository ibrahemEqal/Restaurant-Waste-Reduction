import { API_BASE, API_MODE } from '@/api/client'
import { useSettings } from '@/api/hooks/meta'
import { useSession } from '@/api/session'
import { useRole } from '@/app/role'
import type { ConsumptionRow, IngredientRef, Period } from '@/api/types'

export const checks = ['count', 'recipe', 'portion', 'waste'] as const
export const outcomes = [...checks, 'other', 'unknown'] as const
export type Check = (typeof checks)[number]
export type Outcome = (typeof outcomes)[number]
export type Source = 'demo' | 'mixed' | 'unknown' | 'operational'

export type Investigation = {
  ingredient: IngredientRef
  period: Period
  checked: Check[]
  outcome: Outcome | null
  note: string
  source: Source
  updatedAt: string
  completed: boolean
}

export function canInvestigate(row: ConsumptionRow) {
  return row.data_quality === 'measured' && row.unexplained_qty > 0
}

export function investigationLink(id: number, { from, to }: Period) {
  return `/investigate/${id}?${new URLSearchParams({ from, to })}`
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value)
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value
}

export function investigationPeriod(params: URLSearchParams): Period | null {
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''
  if (!validDate(from) || !validDate(to)) return null
  const span = investigationDays({ from, to })
  return span >= 1 && span <= 90 ? { from, to } : null
}

export function investigationDays({ from, to }: Period) {
  return (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1
}

export function caseId(id: number, { from, to }: Period) {
  return `${id}/${from}/${to}`
}

function storageScope(restaurant: number | undefined, branch: number | null, user: number | undefined, seed: boolean) {
  return `waste.investigations.v1.${API_MODE}.${API_BASE}.${restaurant ?? 'unknown'}.${branch ?? 'all'}.${user ?? 'local'}.${seed ? 'seed' : 'standard'}`
}

export function useInvestigationContext() {
  const { user } = useRole()
  const { branchId } = useSession()
  const settings = useSettings()
  const source: Source = API_MODE === 'mock' ? 'demo' : !settings.data ? 'unknown'
    : !settings.data.data_sources.seed ? 'operational'
      : settings.data.data_sources.app || settings.data.data_sources.import ? 'mixed' : 'demo'
  const scope = storageScope(settings.data?.restaurant.id, branchId, user?.id, source === 'demo' || source === 'mixed')
  return { settings, source, scope }
}

export function readCases(scope: string): Investigation[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(scope) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((item) =>
      Number.isInteger(item?.ingredient?.id) && typeof item?.period?.from === 'string' &&
      typeof item?.period?.to === 'string' && Array.isArray(item.checked) &&
      typeof item.updatedAt === 'string' && typeof item.note === 'string',
    ) : []
  } catch {
    return []
  }
}

export function saveCase(scope: string, review: Investigation) {
  const key = caseId(review.ingredient.id, review.period)
  const remaining = readCases(scope).filter((item) => caseId(item.ingredient.id, item.period) !== key)
  localStorage.setItem(scope, JSON.stringify([review, ...remaining]))
}

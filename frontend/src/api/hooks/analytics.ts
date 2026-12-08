import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from '../client'
import type { ProposedBreakdownBy } from '../proposed'
import type { Consumption, ConsumptionDetail, Overview, Period, WasteBreakdown, WasteTrend } from '../types'

export function useOverview(period: Period) {
  return useQuery({
    queryKey: ['overview', period.from, period.to],
    queryFn: ({ signal }) => api<Overview>('/analytics/overview', { signal, query: period }),
    placeholderData: keepPreviousData,
  })
}

export function useWasteBreakdown(period: Period, by: ProposedBreakdownBy) {
  return useQuery({
    queryKey: ['waste-breakdown', period.from, period.to, by],
    queryFn: ({ signal }) => api<WasteBreakdown>('/analytics/waste-breakdown', { signal, query: { ...period, by } }),
    placeholderData: keepPreviousData,
  })
}

export function useWasteTrend(period: Period, interval: 'day' | 'week') {
  return useQuery({
    queryKey: ['waste-trend', period.from, period.to, interval],
    queryFn: ({ signal }) => api<WasteTrend>('/analytics/waste-trend', { signal, query: { ...period, interval } }),
    placeholderData: keepPreviousData,
  })
}

export function useConsumption(period: Period) {
  return useQuery({
    queryKey: ['consumption', period.from, period.to],
    queryFn: ({ signal }) => api<Consumption>('/analytics/consumption', { signal, query: period }),
    placeholderData: keepPreviousData,
  })
}

export function useConsumptionDetail(ingredientId: number | null, period: Period) {
  return useQuery({
    queryKey: ['consumption', 'detail', ingredientId, period.from, period.to],
    queryFn: ({ signal }) => api<ConsumptionDetail>(`/analytics/consumption/${ingredientId}`, { signal, query: period }),
    enabled: ingredientId !== null,
  })
}

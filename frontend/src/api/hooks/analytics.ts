import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from '../client'
import type { BreakdownBy, Overview, Period, WasteBreakdown, WasteTrend } from '../types'

export function useOverview(period: Period) {
  return useQuery({
    queryKey: ['overview', period.from, period.to],
    queryFn: ({ signal }) => api<Overview>('/analytics/overview', { signal, query: period }),
    placeholderData: keepPreviousData,
  })
}

export function useWasteBreakdown(period: Period, by: BreakdownBy) {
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

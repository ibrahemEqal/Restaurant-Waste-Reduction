import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../client'
import type { Alert, AlertList, ReportPeriod, ReportSummary, WasteForecast } from '../proposed'

export function useAlerts() {
  return useQuery({
    queryKey: ['alerts'],
    queryFn: ({ signal }) => api<AlertList>('/alerts', { signal, query: { status: 'all' } }),
    refetchInterval: 60_000,
  })
}

export function useMarkAlert() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, read }: { id: string; read: boolean }) => api<Alert>(`/alerts/${encodeURIComponent(id)}`, { method: 'PATCH', body: { read } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['alerts'] }),
  })
}

export function useReport(period: ReportPeriod, date?: string) {
  return useQuery({
    queryKey: ['reports', period, date ?? 'latest'],
    queryFn: ({ signal }) => api<ReportSummary>('/reports/summary', { signal, query: { period, date } }),
    placeholderData: keepPreviousData,
  })
}

export function useWasteForecast(days = 7) {
  return useQuery({
    queryKey: ['forecast', 'waste', days],
    queryFn: ({ signal }) => api<WasteForecast>('/forecast/waste', { signal, query: { days } }),
  })
}

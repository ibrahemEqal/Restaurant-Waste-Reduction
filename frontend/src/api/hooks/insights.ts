import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { api } from '../client'
import type { Anomaly, AnomalyStatus, Paginated, Recommendation } from '../types'

export function useAnomalies() {
  return useQuery({
    queryKey: ['anomalies'],
    queryFn: ({ signal }) => api<Paginated<Anomaly>>('/anomalies', { signal, query: { limit: 200 } }),
  })
}

export function useRecommendations() {
  return useQuery({
    queryKey: ['recommendations'],
    queryFn: ({ signal }) => api<Paginated<Recommendation>>('/recommendations', { signal, query: { limit: 200 } }),
  })
}

/** Decisions change the dashboard's alert counts and savings KPIs. */
function invalidateInsights(client: QueryClient) {
  for (const key of ['anomalies', 'recommendations', 'overview']) void client.invalidateQueries({ queryKey: [key] })
}

export function useUpdateAnomaly() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: AnomalyStatus }) => api<Anomaly>(`/anomalies/${id}`, { method: 'PATCH', body: { status } }),
    onSuccess: () => invalidateInsights(client),
  })
}

export function useUpdateRecommendation() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: 'accepted' | 'rejected' | 'applied' }) =>
      api<Recommendation>(`/recommendations/${id}`, { method: 'PATCH', body: { status } }),
    onSuccess: () => invalidateInsights(client),
  })
}

export function useMeasureRecommendation() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api<Recommendation>(`/recommendations/${id}/measure`, { method: 'POST' }),
    onSuccess: () => invalidateInsights(client),
  })
}

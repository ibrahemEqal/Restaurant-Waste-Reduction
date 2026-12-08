import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../client'
import type { DemoResetResult, Health, Settings } from '../types'

export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => api<Health>('/health', { signal }),
    refetchInterval: 30_000,
  })
}

export function useSettings() {
  return useQuery({
    queryKey: ['settings'],
    queryFn: ({ signal }) => api<Settings>('/settings', { signal }),
    staleTime: 5 * 60_000,
  })
}

/** Rebuilds the demo data on the server, then drops every cached query. */
export function useDemoReset() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api<DemoResetResult>('/demo/reset', { method: 'POST' }),
    onSuccess: () => client.resetQueries(),
  })
}

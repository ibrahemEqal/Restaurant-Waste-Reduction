import { useQuery } from '@tanstack/react-query'
import { api } from '../client'
import type { Health, Settings } from '../types'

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

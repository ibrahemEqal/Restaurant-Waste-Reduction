import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../client'
import type { DishIdeas, DishIdeasRequest, Special, SpecialCreate, SpecialStatus, UseItUp } from '../proposed'

export function useUseItUp(days: number) {
  return useQuery({
    queryKey: ['use-it-up', days],
    queryFn: ({ signal }) => api<UseItUp>('/recommendations/use-it-up', { signal, query: { days } }),
  })
}

export function useSpecials(status?: SpecialStatus) {
  return useQuery({
    queryKey: ['specials', status ?? 'all'],
    queryFn: ({ signal }) => api<Special[]>('/specials', { signal, query: status ? { status } : undefined }),
  })
}

function invalidateSpecials(client: ReturnType<typeof useQueryClient>) {
  void client.invalidateQueries({ queryKey: ['specials'] })
  void client.invalidateQueries({ queryKey: ['use-it-up'] })
}

export function useCreateSpecial() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: SpecialCreate) => api<Special>('/specials', { method: 'POST', body }),
    onSuccess: () => invalidateSpecials(client),
  })
}

export function useEndSpecial() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api<Special>(`/specials/${id}`, { method: 'PATCH', body: { status: 'ended' } }),
    onSuccess: () => invalidateSpecials(client),
  })
}

export function useDishIdeas() {
  return useMutation({
    mutationFn: (body: DishIdeasRequest) => api<DishIdeas>('/recommendations/use-it-up/ideas', { method: 'POST', body }),
  })
}

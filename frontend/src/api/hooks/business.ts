import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../client'
import type {
  Benchmarks,
  Budget,
  BudgetAnalytics,
  Impact,
  KnowledgeDoc,
  KnowledgeDocSummary,
  RescueOffer,
  RescueOfferCreate,
  RescueOfferList,
  RescueOfferPatch,
  RescuePartner,
  SupplierAnalytics,
} from '../proposed'
import type { Period } from '../types'
import { invalidateAfterStock } from './catalog'

export function useSupplierAnalytics(period: Period) {
  return useQuery({
    queryKey: ['suppliers', period.from, period.to],
    queryFn: ({ signal }) => api<SupplierAnalytics>('/analytics/suppliers', { signal, query: period }),
    placeholderData: keepPreviousData,
  })
}

export function useImpact(period: Period) {
  return useQuery({
    queryKey: ['impact', period.from, period.to],
    queryFn: ({ signal }) => api<Impact>('/analytics/impact', { signal, query: period }),
    placeholderData: keepPreviousData,
  })
}

export function useRescueOffers() {
  return useQuery({
    queryKey: ['rescue', 'offers'],
    queryFn: ({ signal }) => api<RescueOfferList>('/rescue/offers', { signal, query: { status: 'all' } }),
  })
}

export function useRescuePartners() {
  return useQuery({
    queryKey: ['rescue', 'partners'],
    queryFn: ({ signal }) => api<RescuePartner[]>('/rescue/partners', { signal }),
    staleTime: Infinity,
  })
}

export function useCreateRescueOffer() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: RescueOfferCreate) => api<RescueOffer>('/rescue/offers', { method: 'POST', body }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['rescue'] })
      void client.invalidateQueries({ queryKey: ['impact'] })
    },
  })
}

export function usePatchRescueOffer() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...body }: RescueOfferPatch & { id: number }) => api<RescueOffer>(`/rescue/offers/${id}`, { method: 'PATCH', body }),
    onSuccess: (offer) => {
      void client.invalidateQueries({ queryKey: ['rescue'] })
      void client.invalidateQueries({ queryKey: ['impact'] })
      // A pickup takes the food out of stock.
      if (offer.status === 'picked_up') invalidateAfterStock(client)
    },
  })
}

export function useBudgetAnalytics(month: string) {
  return useQuery({
    queryKey: ['budget', month],
    queryFn: ({ signal }) => api<BudgetAnalytics>('/analytics/budget', { signal, query: { month } }),
    placeholderData: keepPreviousData,
  })
}

export function useSetBudget() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ month, amount }: { month: string; amount: number }) => api<Budget>('/budget', { method: 'PUT', query: { month }, body: { amount } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['budget'] }),
  })
}

export function useKnowledge() {
  return useQuery({
    queryKey: ['knowledge'],
    queryFn: ({ signal }) => api<{ items: KnowledgeDocSummary[] }>('/knowledge', { signal }),
    staleTime: 5 * 60_000,
  })
}

export function useKnowledgeDoc(id: string | null) {
  return useQuery({
    queryKey: ['knowledge', id],
    queryFn: ({ signal }) => api<KnowledgeDoc>(`/knowledge/${encodeURIComponent(id ?? '')}`, { signal }),
    enabled: Boolean(id),
    staleTime: 5 * 60_000,
  })
}

export function useBenchmarks(period: Period) {
  return useQuery({
    queryKey: ['benchmarks', period.from, period.to],
    queryFn: ({ signal }) => api<Benchmarks>('/analytics/benchmarks', { signal, query: period }),
    placeholderData: keepPreviousData,
  })
}

import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { api } from '../client'
import type {
  DemandForecast,
  ForecastAccuracy,
  IngredientForecast,
  PurchasingRecommendations,
  SimulateRequest,
  SimulateResponse,
} from '../types'

export function useDemandForecast(days = 7) {
  return useQuery({
    queryKey: ['forecast', 'demand', days],
    queryFn: ({ signal }) => api<DemandForecast>('/forecast/demand', { signal, query: { days } }),
    staleTime: 5 * 60_000,
  })
}

export function useIngredientForecast(days = 7) {
  return useQuery({
    queryKey: ['forecast', 'ingredients', days],
    queryFn: ({ signal }) => api<IngredientForecast>('/forecast/ingredients', { signal, query: { days } }),
    staleTime: 5 * 60_000,
  })
}

export function useForecastAccuracy(days = 14) {
  return useQuery({
    queryKey: ['forecast', 'accuracy', days],
    queryFn: ({ signal }) => api<ForecastAccuracy>('/forecast/accuracy', { signal, query: { days } }),
    staleTime: 5 * 60_000,
  })
}

export function usePurchasing(days: number) {
  return useQuery({
    queryKey: ['purchasing', days],
    queryFn: ({ signal }) => api<PurchasingRecommendations>('/recommendations/purchasing', { signal, query: { days } }),
    placeholderData: keepPreviousData,
  })
}

export function useSimulate() {
  return useMutation({
    mutationFn: (body: SimulateRequest) => api<SimulateResponse>('/simulate', { method: 'POST', body }),
  })
}

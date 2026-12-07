import { useQuery } from '@tanstack/react-query'
import { api } from '../client'
import type { ExpiringBatch, Ingredient, InventoryItem, Paginated, StockStatus } from '../types'

export function useIngredients() {
  return useQuery({
    queryKey: ['ingredients'],
    queryFn: ({ signal }) => api<Paginated<Ingredient>>('/ingredients', { signal, query: { limit: 500 } }),
    staleTime: 5 * 60_000,
  })
}

export function useInventory(status?: StockStatus) {
  return useQuery({
    queryKey: ['inventory', status ?? 'all'],
    queryFn: ({ signal }) => api<Paginated<InventoryItem>>('/inventory', { signal, query: { status, limit: 500 } }),
  })
}

export function useExpiring(days = 3) {
  return useQuery({
    queryKey: ['inventory', 'expiring', days],
    queryFn: ({ signal }) => api<Paginated<ExpiringBatch>>('/inventory/expiring', { signal, query: { days, limit: 500 } }),
  })
}

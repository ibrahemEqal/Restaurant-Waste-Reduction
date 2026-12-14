import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { api } from '../client'
import type {
  Batch,
  ImportKind,
  ImportResult,
  Ingredient,
  MenuInsights,
  MenuItem,
  MenuItemCreate,
  Period,
  PurchaseCreate,
  SalesCreate,
  SalesGroupBy,
  SalesSummary,
  StockCount,
  StockCountCreate,
} from '../types'

/** Stock moves (purchases, counts, sales, imports) change inventory and every number built on it. */
export function invalidateAfterStock(client: QueryClient) {
  for (const key of ['settings', 'inventory', 'ingredients', 'overview', 'consumption', 'purchasing', 'forecast', 'alerts', 'sales', 'menu-insights', 'reports', 'suppliers', 'budget', 'benchmarks', 'impact', 'use-it-up']) {
    void client.invalidateQueries({ queryKey: [key] })
  }
}

function invalidateMenu(client: QueryClient) {
  for (const key of ['menu-items', 'menu-categories', 'menu-insights', 'use-it-up']) void client.invalidateQueries({ queryKey: [key] })
}

export function useCreateIngredient() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: Omit<Ingredient, 'id'>) => api<Ingredient>('/ingredients', { method: 'POST', body }),
    onSuccess: () => invalidateAfterStock(client),
  })
}

export function useCreatePurchase() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: PurchaseCreate) => api<Batch>('/inventory/purchases', { method: 'POST', body }),
    onSuccess: () => invalidateAfterStock(client),
  })
}

export function useCreateCount() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: StockCountCreate) => api<StockCount>('/inventory/counts', { method: 'POST', body }),
    onSuccess: () => invalidateAfterStock(client),
  })
}

export function useCreateSales() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: SalesCreate) => api<{ created: number }>('/sales', { method: 'POST', body }),
    onSuccess: () => {
      invalidateAfterStock(client)
      void client.invalidateQueries({ queryKey: ['specials'] })
    },
  })
}

export function useSalesSummary(period: Period, groupBy: SalesGroupBy) {
  return useQuery({
    queryKey: ['sales', period.from, period.to, groupBy],
    queryFn: ({ signal }) => api<SalesSummary>('/sales/summary', { signal, query: { ...period, group_by: groupBy } }),
    placeholderData: keepPreviousData,
  })
}

export function useCreateMenuItem() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: MenuItemCreate) => api<MenuItem>('/menu-items', { method: 'POST', body }),
    onSuccess: () => invalidateMenu(client),
  })
}

export function usePatchMenuItem() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...body }: { id: number } & Partial<Pick<MenuItem, 'name' | 'price' | 'is_active' | 'category'>>) =>
      api<MenuItem>(`/menu-items/${id}`, { method: 'PATCH', body }),
    onSuccess: () => invalidateMenu(client),
  })
}

export function usePutRecipe() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, lines }: { id: number; lines: { ingredient_id: number; qty: number }[] }) =>
      api<MenuItem>(`/menu-items/${id}/recipe`, { method: 'PUT', body: { lines } }),
    onSuccess: () => invalidateMenu(client),
  })
}

export function useMenuInsights(period: Period) {
  return useQuery({
    queryKey: ['menu-insights', period.from, period.to],
    queryFn: ({ signal }) => api<MenuInsights>('/analytics/menu-insights', { signal, query: period }),
    placeholderData: keepPreviousData,
  })
}

/** Uploads one CSV; on a committed import, anomalies are re-run (contract §13) and every cache refreshes. */
export function useImportCsv() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ kind, file, partial }: { kind: ImportKind; file: File; partial: boolean }) => {
      const form = new FormData()
      form.append('file', file)
      const result = await api<ImportResult>(`/import/${kind}`, { method: 'POST', body: form, query: { partial: partial || undefined } })
      if (result.committed && result.inserted > 0) await api('/anomalies/run', { method: 'POST' }).catch(() => undefined)
      return result
    },
    onSuccess: (result) => {
      if (result.committed) void client.invalidateQueries()
    },
  })
}

export function useClearSeed() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api<{ deleted: Record<string, number> }>('/data/clear-seed', { method: 'POST' }),
    onSuccess: () => client.resetQueries(),
  })
}

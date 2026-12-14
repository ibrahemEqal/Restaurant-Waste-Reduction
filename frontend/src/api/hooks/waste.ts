import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { api } from '../client'
import type { WasteCreate, WasteEntry, WasteList, WasteParseResult, WasteQuery } from '../types'

export function useWasteList(query: WasteQuery) {
  return useQuery({
    queryKey: ['waste', query],
    queryFn: ({ signal }) => api<WasteList>('/waste', { signal, query }),
    placeholderData: keepPreviousData,
  })
}

/** Waste changes stock and every number built on it. */
export function invalidateAfterWaste(client: QueryClient) {
  for (const key of ['settings', 'waste', 'overview', 'waste-breakdown', 'waste-trend', 'consumption', 'inventory', 'alerts', 'reports', 'menu-insights', 'forecast', 'purchasing', 'impact', 'budget', 'benchmarks', 'suppliers', 'use-it-up']) {
    void client.invalidateQueries({ queryKey: [key] })
  }
}

export function useCreateWaste() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: WasteCreate) => api<WasteEntry>('/waste', { method: 'POST', body }),
    onSuccess: () => invalidateAfterWaste(client),
  })
}

export function useDeleteWaste() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api<void>(`/waste/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidateAfterWaste(client),
  })
}

/** Turns free text (typed or spoken) into a draft. It does not save anything. */
export function useParseWaste() {
  return useMutation({
    mutationFn: (body: { text: string; lang: 'ar' | 'en' }) => api<WasteParseResult>('/waste/parse', { method: 'POST', body }),
  })
}

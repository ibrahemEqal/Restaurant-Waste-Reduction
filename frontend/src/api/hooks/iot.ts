import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../client'
import type { IotAssign, IotReading, Paginated, WasteEntry } from '../types'
import { invalidateAfterWaste } from './waste'

/** Pending scale readings, polled every 2 s while the scale screen is open. */
export function usePendingReadings() {
  return useQuery({
    queryKey: ['iot', 'pending'],
    queryFn: ({ signal }) => api<Paginated<IotReading>>('/iot/readings', { signal, query: { status: 'pending' } }),
    refetchInterval: 2000,
  })
}

export function useSimulateReading() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (weight_kg?: number) => api<IotReading>('/iot/simulate', { method: 'POST', body: weight_kg ? { weight_kg } : {} }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['iot'] }),
  })
}

export function useAssignReading() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...body }: IotAssign & { id: number }) => api<WasteEntry>(`/iot/readings/${id}/assign`, { method: 'POST', body }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['iot'] })
      invalidateAfterWaste(client)
    },
  })
}

export function useDiscardReading() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api<IotReading>(`/iot/readings/${id}/discard`, { method: 'POST' }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['iot'] }),
  })
}

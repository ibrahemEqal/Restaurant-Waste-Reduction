import { useMutation, useQuery } from '@tanstack/react-query'
import { api } from '../client'
import type { AdvisorRequest, AdvisorResponse } from '../types'

export function useAdvisorSuggestions(lang: 'ar' | 'en') {
  return useQuery({
    queryKey: ['advisor', 'suggestions', lang],
    queryFn: ({ signal }) => api<{ questions: string[] }>('/advisor/suggestions', { signal, query: { lang } }),
    staleTime: Infinity,
  })
}

export function useAdvisorChat() {
  return useMutation({
    mutationFn: (body: AdvisorRequest) => api<AdvisorResponse>('/advisor/chat', { method: 'POST', body }),
  })
}

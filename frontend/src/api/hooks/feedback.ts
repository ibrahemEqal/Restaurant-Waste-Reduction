import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../client'
import type { Feedback, FeedbackAnalytics, FeedbackCreate, FeedbackFilters, FeedbackInsights } from '../proposed'
import type { Paginated, Period } from '../types'

const PAGE = 20

export function useFeedbackAnalytics(period: Period) {
  return useQuery({
    queryKey: ['feedback', 'analytics', period.from, period.to],
    queryFn: ({ signal }) => api<FeedbackAnalytics>('/analytics/feedback', { signal, query: period }),
    placeholderData: keepPreviousData,
  })
}

export function useFeedbackInsights(period: Period) {
  return useQuery({
    queryKey: ['feedback', 'insights', period.from, period.to],
    queryFn: ({ signal }) => api<FeedbackInsights>('/feedback/insights', { signal, query: period }),
    placeholderData: keepPreviousData,
  })
}

export function useFeedbackList(filters: Omit<FeedbackFilters, 'limit' | 'offset'>) {
  return useInfiniteQuery({
    queryKey: ['feedback', 'list', filters],
    queryFn: ({ signal, pageParam }) => api<Paginated<Feedback>>('/feedback', { signal, query: { ...filters, limit: PAGE, offset: pageParam } }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + p.items.length, 0)
      return loaded < last.total ? loaded : undefined
    },
    placeholderData: keepPreviousData,
  })
}

export function useCreateFeedback() {
  const client = useQueryClient()
  return useMutation({
    // `customer: true` sends the loyalty customer's token, so a member earns points for rating.
    mutationFn: (body: FeedbackCreate) => api<Feedback>('/feedback', { method: 'POST', body, customer: true }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['feedback'] })
      void client.invalidateQueries({ queryKey: ['loyalty'] })
    },
  })
}

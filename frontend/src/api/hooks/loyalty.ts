import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../client'
import type {
  CustomerCard,
  LoyaltyAnalytics,
  LoyaltyEarn,
  LoyaltyJoin,
  LoyaltyMember,
  LoyaltyMemberDetail,
  LoyaltyRedeem,
  LoyaltyReward,
  LoyaltyRewardCreate,
  LoyaltyRewardPatch,
  LoyaltyRules,
  LoyaltySession,
  LoyaltyTier,
  LoyaltyTxResult,
} from '../proposed'
import { setCustomerToken, useSession } from '../session'
import type { Paginated, Period } from '../types'

// ---------- customer app ----------
export function useCustomerCard() {
  const { customerToken } = useSession()
  return useQuery({
    queryKey: ['loyalty', 'me', customerToken],
    queryFn: ({ signal }) => api<CustomerCard>('/loyalty/me', { signal, customer: true }),
    enabled: Boolean(customerToken),
    retry: false,
  })
}

function useCustomerSignIn(path: '/loyalty/join' | '/loyalty/login') {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: LoyaltyJoin | { phone: string }) => api<LoyaltySession>(path, { method: 'POST', body, customer: true }),
    onSuccess: (s) => {
      setCustomerToken(s.token)
      void client.invalidateQueries({ queryKey: ['loyalty'] })
    },
  })
}
export const useJoinLoyalty = () => useCustomerSignIn('/loyalty/join')
export const useCustomerLogin = () => useCustomerSignIn('/loyalty/login')

export function useCustomerSignOut() {
  const client = useQueryClient()
  return () => {
    setCustomerToken(null)
    client.removeQueries({ queryKey: ['loyalty', 'me'] })
  }
}

// ---------- staff ----------
export function useLoyaltyAnalytics(period: Period) {
  return useQuery({
    queryKey: ['loyalty', 'analytics', period.from, period.to],
    queryFn: ({ signal }) => api<LoyaltyAnalytics>('/analytics/loyalty', { signal, query: period }),
    placeholderData: keepPreviousData,
  })
}

export function useLoyaltyMembers(filters: { q: string; tier: LoyaltyTier | ''; limit?: number }) {
  return useQuery({
    queryKey: ['loyalty', 'members', filters],
    queryFn: ({ signal }) => api<Paginated<LoyaltyMember>>('/loyalty/members', { signal, query: { q: filters.q, tier: filters.tier, limit: filters.limit ?? 50 } }),
    placeholderData: keepPreviousData,
  })
}

export function useLoyaltyMember(id: number | null) {
  return useQuery({
    queryKey: ['loyalty', 'member', id],
    queryFn: ({ signal }) => api<LoyaltyMemberDetail>(`/loyalty/members/${id}`, { signal }),
    enabled: id !== null,
  })
}

export function useLoyaltyTransaction() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: LoyaltyEarn | LoyaltyRedeem) => api<LoyaltyTxResult>('/loyalty/transactions', { method: 'POST', body }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['loyalty'] }),
  })
}

export function useLoyaltyRules() {
  return useQuery({ queryKey: ['loyalty', 'rules'], queryFn: ({ signal }) => api<LoyaltyRules>('/loyalty/rules', { signal }) })
}

export function usePutLoyaltyRules() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: LoyaltyRules) => api<LoyaltyRules>('/loyalty/rules', { method: 'PUT', body }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['loyalty'] }),
  })
}

export function useLoyaltyRewards() {
  return useQuery({ queryKey: ['loyalty', 'rewards'], queryFn: ({ signal }) => api<LoyaltyReward[]>('/loyalty/rewards', { signal }) })
}

export function useCreateReward() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: LoyaltyRewardCreate) => api<LoyaltyReward>('/loyalty/rewards', { method: 'POST', body }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['loyalty'] }),
  })
}

export function usePatchReward() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...body }: LoyaltyRewardPatch & { id: number }) => api<LoyaltyReward>(`/loyalty/rewards/${id}`, { method: 'PATCH', body }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['loyalty'] }),
  })
}

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../client'
import type { Branch, BranchComparison, LoginRequest, LoginResponse, PortionEstimate, User, UserCreate, UserPatch } from '../proposed'
import { setBranchId, setToken, useSession } from '../session'
import type { Period } from '../types'

export function useBranches() {
  return useQuery({
    queryKey: ['branches'],
    queryFn: ({ signal }) => api<Branch[]>('/branches', { signal }),
    staleTime: 10 * 60_000,
  })
}

/** Switching branch refetches every page's data for the new branch. */
export function useSelectBranch() {
  const client = useQueryClient()
  return (branchId: number | null) => {
    setBranchId(branchId)
    void client.resetQueries({ predicate: (q) => !['branches', 'me', 'users'].includes(String(q.queryKey[0])) })
  }
}

export function useBranchComparison(period: Period) {
  return useQuery({
    queryKey: ['branch-comparison', period.from, period.to],
    queryFn: ({ signal }) => api<BranchComparison>('/analytics/branches', { signal, query: period }),
    placeholderData: keepPreviousData,
  })
}

/** The signed-in user; idle when there is no token. */
export function useMe() {
  const { token } = useSession()
  return useQuery({
    queryKey: ['me', token],
    queryFn: ({ signal }) => api<User>('/me', { signal }),
    enabled: Boolean(token),
    staleTime: 5 * 60_000,
    retry: false,
  })
}

export function useLogin() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: LoginRequest) => api<LoginResponse>('/auth/login', { method: 'POST', body }),
    onSuccess: (res) => {
      client.setQueryData(['me', res.token], res.user)
      setToken(res.token)
    },
  })
}

export function useSignOut() {
  const client = useQueryClient()
  return () => {
    setToken(null)
    client.removeQueries({ queryKey: ['me'] })
    client.removeQueries({ queryKey: ['users'] })
  }
}

export function useUsers(enabled: boolean) {
  return useQuery({
    queryKey: ['users'],
    queryFn: ({ signal }) => api<User[]>('/users', { signal }),
    enabled,
  })
}

export function useCreateUser() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: UserCreate) => api<User>('/users', { method: 'POST', body }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['users'] }),
  })
}

export function usePatchUser() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...body }: UserPatch & { id: number }) => api<User>(`/users/${id}`, { method: 'PATCH', body }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['users'] }),
  })
}

export function useEstimatePortion() {
  return useMutation({
    mutationFn: ({ menuItemId, image }: { menuItemId: number; image: File }) => {
      const form = new FormData()
      form.set('menu_item_id', String(menuItemId))
      form.set('image', image)
      return api<PortionEstimate>('/portions/estimate', { method: 'POST', body: form })
    },
  })
}

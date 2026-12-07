import { useQuery } from '@tanstack/react-query'
import { api } from '../client'
import type { MenuCategory, MenuCategoryInfo, MenuItem, Paginated } from '../types'

export function useMenuCategories() {
  return useQuery({
    queryKey: ['menu-categories'],
    queryFn: ({ signal }) => api<{ items: MenuCategoryInfo[] }>('/menu-categories', { signal }),
    staleTime: 5 * 60_000,
  })
}

export function useMenuItems(filters: { category?: MenuCategory; is_active?: boolean } = {}) {
  return useQuery({
    queryKey: ['menu-items', filters],
    queryFn: ({ signal }) =>
      api<Paginated<MenuItem>>('/menu-items', { signal, query: { ...filters, limit: 500 } }),
    staleTime: 5 * 60_000,
  })
}

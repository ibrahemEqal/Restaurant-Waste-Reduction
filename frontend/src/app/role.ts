import { createContext, useContext } from 'react'
import type { User } from '@/api/proposed'

export type Role = 'manager' | 'kitchen'

export const ROLE_STORAGE_KEY = 'waste.role'

export type RoleContextValue = {
  role: Role
  setRole: (role: Role) => void
  /** The signed-in user (F29), or null in demo mode where the role switch decides. */
  user: User | null
  /** True when the role comes from the signed-in user, so the switch is hidden. */
  locked: boolean
  isOwner: boolean
}

export const RoleContext = createContext<RoleContextValue | null>(null)

export function useRole(): RoleContextValue {
  const ctx = useContext(RoleContext)
  if (!ctx) throw new Error('useRole must be used inside RoleProvider')
  return ctx
}

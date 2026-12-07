import { createContext, useContext } from 'react'

export type Role = 'manager' | 'kitchen'

export const ROLE_STORAGE_KEY = 'waste.role'

export type RoleContextValue = { role: Role; setRole: (role: Role) => void }

export const RoleContext = createContext<RoleContextValue | null>(null)

export function useRole(): RoleContextValue {
  const ctx = useContext(RoleContext)
  if (!ctx) throw new Error('useRole must be used inside RoleProvider')
  return ctx
}

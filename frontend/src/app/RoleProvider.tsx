import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { type Role, ROLE_STORAGE_KEY, RoleContext } from './role'

export function RoleProvider({ children }: { children: ReactNode }) {
  const [role, setRoleState] = useState<Role>(() =>
    localStorage.getItem(ROLE_STORAGE_KEY) === 'kitchen' ? 'kitchen' : 'manager',
  )
  const setRole = useCallback((next: Role) => {
    localStorage.setItem(ROLE_STORAGE_KEY, next)
    setRoleState(next)
  }, [])
  const value = useMemo(() => ({ role, setRole }), [role, setRole])
  return <RoleContext value={value}>{children}</RoleContext>
}

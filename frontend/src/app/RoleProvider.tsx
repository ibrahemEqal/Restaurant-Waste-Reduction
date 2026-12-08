import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ApiClientError } from '@/api/client'
import { useMe } from '@/api/hooks/organization'
import { setToken } from '@/api/session'
import { type Role, ROLE_STORAGE_KEY, RoleContext } from './role'

/**
 * Signed in: the user's role decides the shell. Signed out (demo mode): the role switch does.
 */
export function RoleProvider({ children }: { children: ReactNode }) {
  const [chosen, setChosen] = useState<Role>(() => (localStorage.getItem(ROLE_STORAGE_KEY) === 'kitchen' ? 'kitchen' : 'manager'))
  const me = useMe()
  const user = me.data ?? null

  // A token the server no longer accepts is dropped, which returns the app to demo mode.
  useEffect(() => {
    if (me.error instanceof ApiClientError && (me.error.status === 401 || me.error.status === 403)) setToken(null)
  }, [me.error])

  const setRole = useCallback((next: Role) => {
    localStorage.setItem(ROLE_STORAGE_KEY, next)
    setChosen(next)
  }, [])

  const value = useMemo(() => {
    const role: Role = user ? (user.role === 'kitchen' ? 'kitchen' : 'manager') : chosen
    return { role, setRole, user, locked: Boolean(user), isOwner: user?.role === 'owner' }
  }, [user, chosen, setRole])
  return <RoleContext value={value}>{children}</RoleContext>
}

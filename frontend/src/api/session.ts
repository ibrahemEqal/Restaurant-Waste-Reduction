import { useSyncExternalStore } from 'react'

/**
 * What every request carries besides its own params: the signed-in token (F29)
 * and the chosen branch (F28). Kept in localStorage so a reload keeps both.
 */
export type Session = { token: string | null; branchId: number | null; customerToken: string | null }

const mode = import.meta.env.VITE_API_MODE === 'live' ? 'live' : 'mock'
const TOKEN_KEY = `waste.${mode}.token`
const BRANCH_KEY = `waste.${mode}.branch`
const CUSTOMER_KEY = `waste.${mode}.customer`

function read(): Session {
  const branch = Number(localStorage.getItem(BRANCH_KEY))
  return { token: localStorage.getItem(TOKEN_KEY), branchId: Number.isInteger(branch) && branch > 0 ? branch : null, customerToken: localStorage.getItem(CUSTOMER_KEY) }
}

let session = read()
const listeners = new Set<() => void>()

function update(next: Partial<Session>) {
  session = { ...session, ...next }
  if (session.token) localStorage.setItem(TOKEN_KEY, session.token)
  else localStorage.removeItem(TOKEN_KEY)
  if (session.branchId) localStorage.setItem(BRANCH_KEY, String(session.branchId))
  else localStorage.removeItem(BRANCH_KEY)
  if (session.customerToken) localStorage.setItem(CUSTOMER_KEY, session.customerToken)
  else localStorage.removeItem(CUSTOMER_KEY)
  for (const listener of listeners) listener()
}

export const getSession = (): Session => session
export const setToken = (token: string | null) => update({ token })
export const getCustomerToken = () => session.customerToken
export const setCustomerToken = (customerToken: string | null) => update({ customerToken })
/** null = all branches (the API's default when `branch_id` is left out). */
export const setBranchId = (branchId: number | null) => update({ branchId })

export function useSession(): Session {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => session,
  )
}

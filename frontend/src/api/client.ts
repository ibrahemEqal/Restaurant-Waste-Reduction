import { currentLang } from '@/i18n'
import { getCustomerToken, getSession } from './session'
import type { ApiError, ApiErrorCode, LocalizedText } from './types'

export type ApiMode = 'mock' | 'live'

export const API_MODE: ApiMode = import.meta.env.VITE_API_MODE === 'live' ? 'live' : 'mock'

/** In mock mode MSW answers same-origin requests; in live mode we call the backend. */
export const API_BASE: string =
  API_MODE === 'live' ? (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/api/v1') : '/api/v1'

export class ApiClientError extends Error {
  readonly status: number
  readonly code: ApiErrorCode
  readonly localized?: LocalizedText
  readonly details?: Record<string, unknown>

  constructor(status: number, payload: ApiError['error']) {
    super(payload.message)
    this.name = 'ApiClientError'
    this.status = status
    this.code = payload.code
    this.localized = payload.message_localized
    this.details = payload.details
  }

  /** Message for the user in the current language. */
  userMessage(lang = currentLang()): string {
    return this.localized?.[lang] ?? this.message
  }
}

type Query = Record<string, string | number | boolean | null | undefined>

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  query?: Query
  body?: unknown
  signal?: AbortSignal
  /** Send the loyalty customer's token (customer app), not staff auth. */
  customer?: boolean
}

/** Paths that are not about one branch's data, so they never get `branch_id`. */
const BRANCHLESS = /^\/(health|loyalty\/(me|join|login|rules|rewards)|settings|demo|auth|me|users|branches|analytics\/branches|knowledge|rescue\/partners|suppliers$|menu-categories|menu-items|ingredients(\/\d+)?$)/

function buildUrl(path: string, query?: Query): string {
  const url = new URL(`${API_BASE}${path}`, window.location.origin)
  // Proposed (STATUS → Requests for BE): an optional branch_id on every list and analytics call.
  const { branchId } = getSession()
  if (branchId !== null && !BRANCHLESS.test(path)) url.searchParams.set('branch_id', String(branchId))
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value))
  }
  return url.toString()
}

function isApiError(value: unknown): value is ApiError {
  return typeof value === 'object' && value !== null && 'error' in value
}

export async function api<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const isForm = opts.body instanceof FormData
  let response: Response
  try {
    response = await fetch(buildUrl(path, opts.query), {
      method: opts.method ?? 'GET',
      headers: {
        Accept: 'application/json',
        'Accept-Language': currentLang(),
        ...(getSession().token && !opts.customer ? { Authorization: `Bearer ${getSession().token}` } : {}),
        ...(opts.customer && getCustomerToken() ? { 'X-Customer-Token': getCustomerToken() as string } : {}),
        ...(opts.body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}),
      },
      body: opts.body === undefined ? undefined : isForm ? (opts.body as FormData) : JSON.stringify(opts.body),
      signal: opts.signal,
    })
  } catch (cause) {
    throw new ApiClientError(0, {
      code: 'internal_error',
      message: `Network error: ${(cause as Error).message}`,
      message_localized: { ar: 'تعذّر الاتصال بالخادم', en: 'Could not reach the server' },
    })
  }

  if (response.status === 204) return undefined as T

  const payload: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    if (isApiError(payload)) throw new ApiClientError(response.status, payload.error)
    throw new ApiClientError(response.status, { code: 'internal_error', message: `HTTP ${response.status}` })
  }
  return payload as T
}

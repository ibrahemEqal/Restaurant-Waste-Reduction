/**
 * Mocks for Phase 7 endpoints FE proposed to BE (src/api/proposed.ts): branches,
 * branch comparison, sign-in and users. The real restaurant is the main branch;
 * the other branches are made up for the demo and flagged `is_demo`.
 * Seeded users are fictional demo accounts.
 */
import type { Branch, BranchComparison, BranchComparisonRow, LoginResponse, User, UserRole } from '@/api/proposed'
import type { Period } from '@/api/types'
import { MockError, overview, validation } from './engine'
import { addDays, db, nowStamp, round2, type MockState } from './fixtures/history'
import { restaurant } from './fixtures/seed'

// ---------------------------------------------------------------- branches

const BRANCHES: Branch[] = [
  { id: 1, name: { ar: `${restaurant.name.ar} — الفرع الرئيسي`, en: `${restaurant.name.en} — Main` }, city: { ar: 'الفرع الحالي', en: 'Current branch' }, is_demo: false },
  { id: 2, name: { ar: 'فرع تجريبي ب', en: 'Demo branch B' }, city: { ar: 'للعرض فقط', en: 'Demo only' }, is_demo: true },
  { id: 3, name: { ar: 'فرع تجريبي ج', en: 'Demo branch C' }, city: { ar: 'للعرض فقط', en: 'Demo only' }, is_demo: true },
]

export function branches(): Branch[] {
  return BRANCHES
}

/** Demo branches as fixed multiples of the main branch: one leaner, one more wasteful. */
const SHAPE: Record<number, { sales: number; waste: number; foodCostPts: number }> = {
  2: { sales: 0.68, waste: 0.78, foodCostPts: 0.015 },
  3: { sales: 0.52, waste: 1.4, foodCostPts: 0.035 },
}

export function branchComparison(p: Period): BranchComparison {
  const k = overview(p).kpis
  const rows: Omit<BranchComparisonRow, 'rank'>[] = BRANCHES.map((branch) => {
    const shape = SHAPE[branch.id]
    if (!shape)
      return {
        branch,
        sales_total: k.sales_total.value,
        meals_sold: k.meals_sold.value,
        waste_cost: k.waste_cost.value,
        waste_pct: k.waste_pct.value,
        food_cost_pct: k.food_cost_pct.value,
        waste_per_meal: k.waste_per_meal.value,
      }
    const sales = k.sales_total.value * shape.sales
    const meals = Math.round(k.meals_sold.value * shape.sales)
    const foodCostPct = k.food_cost_pct.value + shape.foodCostPts
    const wastePct = k.waste_pct.value * shape.waste
    const wasteCost = sales * foodCostPct * wastePct
    return {
      branch,
      sales_total: round2(sales),
      meals_sold: meals,
      waste_cost: round2(wasteCost),
      waste_pct: Math.round(wastePct * 1000) / 1000,
      food_cost_pct: Math.round(foodCostPct * 1000) / 1000,
      waste_per_meal: meals ? round2(wasteCost / meals) : 0,
    }
  })
  const ranked = [...rows].sort((a, b) => a.waste_pct - b.waste_pct)
  return { period: p, ranked_by: 'waste_pct', rows: ranked.map((r, i) => ({ ...r, rank: i + 1 })) }
}

// ---------------------------------------------------------------- users & sign-in

/** Mock only: every seeded demo account signs in with this password. */
export const DEMO_PASSWORD = 'demo'

const SEED_USERS: Omit<User, 'last_login_at'>[] = [
  { id: 1, name: 'Demo Owner', email: 'owner@demo.local', role: 'owner', branch_ids: null, status: 'active' },
  { id: 2, name: 'Demo Manager', email: 'manager@demo.local', role: 'manager', branch_ids: [1], status: 'active' },
  { id: 3, name: 'Demo Kitchen', email: 'kitchen@demo.local', role: 'kitchen', branch_ids: [1], status: 'active' },
]

type Store = { users: User[]; nextId: number }
const stores = new WeakMap<MockState, Store>()

function store(): Store {
  let s = stores.get(db.state)
  if (!s) {
    s = { users: SEED_USERS.map((u) => ({ ...u, last_login_at: null })), nextId: SEED_USERS.length + 1 }
    stores.set(db.state, s)
  }
  return s
}

const unauthorized = (en: string, ar: string, status = 401) =>
  new MockError(status, { error: { code: 'unauthorized', message: en, message_localized: { ar, en } } })

const tokenFor = (user: User) => `mock-token-${user.id}`

/** The user behind an `Authorization: Bearer …` header, or a 401. */
export function userFromAuth(header: string | null): User {
  const id = Number(header?.match(/^Bearer mock-token-(\d+)$/)?.[1])
  const user = store().users.find((u) => u.id === id)
  if (!user || user.status !== 'active') throw unauthorized('Not signed in', 'لازم تسجّل دخول')
  return user
}

function requireOwner(header: string | null): User {
  const user = userFromAuth(header)
  if (user.role !== 'owner') throw unauthorized('Owner only', 'هاي الصفحة لصاحب المطعم بس', 403)
  return user
}

export function login(body: { email?: unknown; password?: unknown }): LoginResponse {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const user = store().users.find((u) => u.email === email)
  if (!user || body.password !== DEMO_PASSWORD || user.status === 'disabled') throw unauthorized('Wrong email or password', 'الإيميل أو كلمة السر غلط')
  if (user.status === 'invited') throw unauthorized('Invitation not accepted yet', 'لسا ما قبل الدعوة', 401)
  user.last_login_at = nowStamp()
  return { token: tokenFor(user), expires_at: `${addDays(db.state.today, 7)}T00:00:00+02:00`, user }
}

export function listUsers(header: string | null): User[] {
  requireOwner(header)
  return store().users
}

const ROLES: UserRole[] = ['owner', 'manager', 'kitchen']
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function parseBranches(value: unknown): number[] | null {
  if (value === null || value === undefined) return null
  if (!Array.isArray(value) || !value.every((id) => BRANCHES.some((b) => b.id === id)))
    throw validation('branch_ids must be known branch ids or null', 'الفروع مش صحيحة', 'Unknown branches', { field: 'branch_ids' })
  return value.length ? (value as number[]) : null
}

export function createUser(header: string | null, body: Record<string, unknown>): User {
  requireOwner(header)
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!name) throw validation('name is required', 'اكتب الاسم', 'Enter a name', { field: 'name' })
  if (!EMAIL.test(email)) throw validation('email is invalid', 'الإيميل مش صحيح', 'Enter a valid email', { field: 'email' })
  if (!ROLES.includes(body.role as UserRole)) throw validation('role is invalid', 'اختار الدور', 'Choose a role', { field: 'role' })
  const s = store()
  if (s.users.some((u) => u.email === email))
    throw new MockError(409, { error: { code: 'conflict', message: 'Email already used', message_localized: { ar: 'في مستخدم بنفس الإيميل', en: 'A user with this email already exists' } } })
  const user: User = { id: s.nextId++, name, email, role: body.role as UserRole, branch_ids: parseBranches(body.branch_ids), status: 'invited', last_login_at: null }
  s.users.push(user)
  return user
}

export function patchUser(header: string | null, id: number, body: Record<string, unknown>): User {
  const me = requireOwner(header)
  const user = store().users.find((u) => u.id === id)
  if (!user) throw new MockError(404, { error: { code: 'not_found', message: `User ${id} not found` } })
  if (body.role !== undefined && !ROLES.includes(body.role as UserRole)) throw validation('role is invalid', 'اختار الدور', 'Choose a role', { field: 'role' })
  if (body.status !== undefined && body.status !== 'active' && body.status !== 'disabled') throw validation('status is invalid', 'الحالة مش صحيحة', 'Invalid status', { field: 'status' })
  // An owner cannot lock themselves out.
  if (user.id === me.id && ((body.role !== undefined && body.role !== 'owner') || body.status === 'disabled'))
    throw new MockError(409, { error: { code: 'conflict', message: 'Owner cannot demote or disable themselves', message_localized: { ar: 'ما بتقدر تشيل صلاحيتك أو توقف حسابك', en: 'You cannot remove your own owner role or disable yourself' } } })
  if (body.role !== undefined) user.role = body.role as UserRole
  if (body.status !== undefined) user.status = body.status as User['status']
  if ('branch_ids' in body) user.branch_ids = parseBranches(body.branch_ids)
  return user
}

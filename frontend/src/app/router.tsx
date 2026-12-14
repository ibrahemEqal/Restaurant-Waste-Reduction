import { createBrowserRouter, Navigate, type RouteObject } from 'react-router'
import { PlaceholderPage } from '@/features/placeholder/PlaceholderPage'
import { AppShell } from './layout/AppShell'
import { allNavItems, availableRoute, workflow } from './nav'

// Built pages load on demand so charts and forms stay out of the first download.
const loadWorkflow = () => import('@/features/journey/WorkflowPage').then((m) => ({ Component: m.WorkflowPage }))

const loadInvestigation = () => import('@/features/investigation/InvestigationPage').then((m) => ({ Component: m.InvestigationPage }))

const pages: Record<string, RouteObject['lazy']> = {
  '/investigate': loadInvestigation,
  '/overview': () => import('@/features/dashboard/DashboardPage').then((m) => ({ Component: m.DashboardPage })),
  '/inventory': () => import('@/features/inventory/InventoryPage').then((m) => ({ Component: m.InventoryPage })),
  '/waste': () => import('@/features/waste/WastePage').then((m) => ({ Component: m.WastePage })),
  '/consumption': () => import('@/features/consumption/ConsumptionPage').then((m) => ({ Component: m.ConsumptionPage })),
  '/insights': () => import('@/features/insights/InsightsPage').then((m) => ({ Component: m.InsightsPage })),
  '/forecast': () => import('@/features/forecast/ForecastPage').then((m) => ({ Component: m.ForecastPage })),
  '/purchasing': () => import('@/features/purchasing/PurchasingPage').then((m) => ({ Component: m.PurchasingPage })),
  '/simulator': () => import('@/features/simulator/SimulatorPage').then((m) => ({ Component: m.SimulatorPage })),
  '/advisor': () => import('@/features/advisor/AdvisorPage').then((m) => ({ Component: m.AdvisorPage })),
  '/kitchen': () => import('@/features/kitchen/KitchenPage').then((m) => ({ Component: m.KitchenPage })),
  '/kitchen/scale': () => import('@/features/kitchen/ScalePage').then((m) => ({ Component: m.ScalePage })),
  '/kitchen/expiring': () => import('@/features/kitchen/KitchenExpiringPage').then((m) => ({ Component: m.KitchenExpiringPage })),
  '/settings': () => import('@/features/settings/SettingsPage').then((m) => ({ Component: m.SettingsPage })),
  '/menu': () => import('@/features/menu/MenuPage').then((m) => ({ Component: m.MenuPage })),
  '/entry': () => import('@/features/entry/EntryPage').then((m) => ({ Component: m.EntryPage })),
  '/alerts': () => import('@/features/alerts/AlertsPage').then((m) => ({ Component: m.AlertsPage })),
  '/reports': () => import('@/features/reports/ReportsPage').then((m) => ({ Component: m.ReportsPage })),
  '/suppliers': () => import('@/features/suppliers/SuppliersPage').then((m) => ({ Component: m.SuppliersPage })),
  '/impact': () => import('@/features/impact/ImpactPage').then((m) => ({ Component: m.ImpactPage })),
  '/rescue': () => import('@/features/rescue/RescuePage').then((m) => ({ Component: m.RescuePage })),
  '/budget': () => import('@/features/budget/BudgetPage').then((m) => ({ Component: m.BudgetPage })),
  '/knowledge': () => import('@/features/knowledge/KnowledgePage').then((m) => ({ Component: m.KnowledgePage })),
  '/benchmarks': () => import('@/features/benchmarks/BenchmarksPage').then((m) => ({ Component: m.BenchmarksPage })),
  '/branches': () => import('@/features/branches/BranchesPage').then((m) => ({ Component: m.BranchesPage })),
  '/users': () => import('@/features/users/UsersPage').then((m) => ({ Component: m.UsersPage })),
  '/feedback': () => import('@/features/feedback/FeedbackPage').then((m) => ({ Component: m.FeedbackPage })),
  '/loyalty': () => import('@/features/loyalty/LoyaltyPage').then((m) => ({ Component: m.LoyaltyPage })),
  '/loyalty/cashier': () => import('@/features/loyalty/CashierPage').then((m) => ({ Component: m.CashierPage })),
  '/use-it-up': () => import('@/features/useItUp/UseItUpPage').then((m) => ({ Component: m.UseItUpPage })),
  '/portions': () => import('@/features/portions/PortionsPage').then((m) => ({ Component: m.PortionsPage })),
}

// Pages reached from another page rather than the navigation.
const extraRoutes: RouteObject[] = [
  { path: 'loyalty/members', lazy: () => import('@/features/loyalty/MembersPage').then((m) => ({ Component: m.MembersPage })) },
  { path: 'loyalty/rewards', lazy: () => import('@/features/loyalty/RewardsPage').then((m) => ({ Component: m.RewardsPage })) },
  { path: 'settings/import', lazy: () => import('@/features/settings/ImportPage').then((m) => ({ Component: m.ImportPage })) },
]

// Pages not built yet render a placeholder naming their plan task.
const pageRoutes: RouteObject[] = allNavItems
  .filter((item, i, all) => item.path !== '/' && all.findIndex((x) => x.path === item.path) === i)
  .map((item) => {
    if (!availableRoute(item.path)) return { path: item.path.slice(1), element: <Navigate to="/today" replace /> }
    const lazy = pages[item.path]
    return lazy ? { path: item.path.slice(1), lazy } : { path: item.path.slice(1), element: <PlaceholderPage item={item} /> }
  })

export const router = createBrowserRouter([
  // Full-screen pages outside the app shell.
  ...([
    { path: '/login', lazy: () => import('@/features/auth/LoginPage').then((m) => ({ Component: m.LoginPage })) },
    { path: '/rate', lazy: () => import('@/features/feedback/RatePage').then((m) => ({ Component: m.RatePage })) },
    { path: '/c', lazy: () => import('@/features/customer/CustomerApp').then((m) => ({ Component: m.CustomerApp })) },
  ] satisfies RouteObject[]).filter((route) => availableRoute(route.path)),
  { path: '/welcome', element: <Navigate to="/" replace /> },
  { path: '/', lazy: () => import('@/features/landing/LandingPage').then((m) => ({ Component: m.LandingPage })) },
  {
    path: '/',
    Component: AppShell,
    children: [
      { path: 'today', lazy: () => import('@/features/journey/TodayPage').then((m) => ({ Component: m.TodayPage })) },
      ...workflow.filter((section) => section.path !== '/today').map((section) => ({ path: section.path.slice(1), lazy: loadWorkflow })),
      ...pageRoutes,
      { path: 'investigate/:ingredient', lazy: loadInvestigation },
      ...extraRoutes.filter((route) => availableRoute('/' + route.path)),
      { path: '*', element: <Navigate to="/today" replace /> },
    ],
  },
])

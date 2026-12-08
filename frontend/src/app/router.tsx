import { createBrowserRouter, type RouteObject } from 'react-router'
import { PlaceholderPage } from '@/features/placeholder/PlaceholderPage'
import { AppShell } from './layout/AppShell'
import { allNavItems } from './nav'

// Built pages load on demand so charts and forms stay out of the first download.
const pages: Record<string, RouteObject['lazy']> = {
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
}

// Pages reached from another page rather than the navigation.
const extraRoutes: RouteObject[] = [
  { path: 'settings/import', lazy: () => import('@/features/settings/ImportPage').then((m) => ({ Component: m.ImportPage })) },
]

// Pages not built yet render a placeholder naming their plan task.
const pageRoutes: RouteObject[] = allNavItems
  .filter((item, i, all) => item.path !== '/' && all.findIndex((x) => x.path === item.path) === i)
  .map((item) => {
    const lazy = pages[item.path]
    return lazy ? { path: item.path.slice(1), lazy } : { path: item.path.slice(1), element: <PlaceholderPage item={item} /> }
  })

export const router = createBrowserRouter([
  {
    path: '/',
    Component: AppShell,
    children: [
      { index: true, lazy: () => import('@/features/dashboard/DashboardPage').then((m) => ({ Component: m.DashboardPage })) },
      ...pageRoutes,
      ...extraRoutes,
    ],
  },
])

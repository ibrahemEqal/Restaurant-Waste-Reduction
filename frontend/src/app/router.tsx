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
}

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
    ],
  },
])

import { createBrowserRouter } from 'react-router'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { PlaceholderPage } from '@/features/placeholder/PlaceholderPage'
import { AppShell } from './layout/AppShell'
import { allNavItems } from './nav'

// Pages not built yet render a placeholder naming their plan task.
const placeholderRoutes = allNavItems
  .filter((item, i, all) => item.path !== '/' && all.findIndex((x) => x.path === item.path) === i)
  .map((item) => ({ path: item.path.slice(1), element: <PlaceholderPage item={item} /> }))

export const router = createBrowserRouter([
  {
    path: '/',
    Component: AppShell,
    children: [{ index: true, Component: DashboardPage }, ...placeholderRoutes],
  },
])

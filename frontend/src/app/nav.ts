import {
  Bot,
  ChefHat,
  Clock,
  LayoutDashboard,
  Lightbulb,
  type LucideIcon,
  Package,
  Scale,
  Settings,
  ShoppingCart,
  SlidersHorizontal,
  TrendingUp,
  Trash2,
  UtensilsCrossed,
  Activity,
} from 'lucide-react'

export type NavItem = {
  path: string
  labelKey: string
  icon: LucideIcon
  /** Plan task that builds this page (docs/PLAN.md). */
  task: string
}

export type NavGroup = { labelKey: string; items: NavItem[] }

export const managerNav: NavGroup[] = [
  {
    labelKey: 'nav.groups.overview',
    items: [
      { path: '/', labelKey: 'nav.dashboard', icon: LayoutDashboard, task: 'FE-1.1' },
      { path: '/insights', labelKey: 'nav.insights', icon: Lightbulb, task: 'FE-2.2' },
    ],
  },
  {
    labelKey: 'nav.groups.operations',
    items: [
      { path: '/inventory', labelKey: 'nav.inventory', icon: Package, task: 'FE-1.2' },
      { path: '/waste', labelKey: 'nav.waste', icon: Trash2, task: 'FE-1.3' },
      { path: '/consumption', labelKey: 'nav.consumption', icon: Activity, task: 'FE-2.1' },
      { path: '/purchasing', labelKey: 'nav.purchasing', icon: ShoppingCart, task: 'FE-2.4' },
    ],
  },
  {
    labelKey: 'nav.groups.intelligence',
    items: [
      { path: '/forecast', labelKey: 'nav.forecast', icon: TrendingUp, task: 'FE-2.3' },
      { path: '/simulator', labelKey: 'nav.simulator', icon: SlidersHorizontal, task: 'FE-2.5' },
      { path: '/advisor', labelKey: 'nav.advisor', icon: Bot, task: 'FE-3.1' },
    ],
  },
  {
    labelKey: 'nav.groups.setup',
    items: [
      { path: '/menu', labelKey: 'nav.menu', icon: UtensilsCrossed, task: 'FE-X1' },
      { path: '/settings', labelKey: 'nav.settings', icon: Settings, task: 'FE-3.5' },
    ],
  },
]

export const kitchenNav: NavItem[] = [
  { path: '/kitchen', labelKey: 'nav.kitchen', icon: ChefHat, task: 'FE-3.2' },
  { path: '/kitchen/scale', labelKey: 'nav.scale', icon: Scale, task: 'FE-3.3' },
  { path: '/kitchen/expiring', labelKey: 'nav.expiring', icon: Clock, task: 'FE-1.2' },
  { path: '/settings', labelKey: 'nav.settings', icon: Settings, task: 'FE-3.5' },
]

export const allNavItems: NavItem[] = [...managerNav.flatMap((g) => g.items), ...kitchenNav]

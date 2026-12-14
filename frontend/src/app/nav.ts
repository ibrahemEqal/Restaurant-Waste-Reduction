import { API_MODE } from '@/api/client'
import {
  Bell,
  CalendarDays,
  Search,
  ListChecks,
  ChartNoAxesCombined,
  Bot,
  ClipboardPlus,
  FileText,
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
  BookOpen,
  HandHeart,
  Leaf,
  Target,
  Truck,
  Wallet,
  Building2,
  Camera,
  Users,
  Recycle,
  MessageSquareHeart,
  Award,
  CreditCard,
} from 'lucide-react'

export type NavItem = {
  path: string
  labelKey: string
  icon: LucideIcon
  /** Plan task that builds this page (docs/PLAN.md). */
  task: string
  /** Shown only to a signed-in owner (F29). */
  ownerOnly?: boolean
}

const managerTools: NavItem[] = [
  { path: '/investigate', labelKey: 'investigation.history', icon: ListChecks, task: 'UX-2' },
  { path: '/overview', labelKey: 'nav.dashboard', icon: LayoutDashboard, task: 'FE-1.1' },
  { path: '/alerts', labelKey: 'nav.alerts', icon: Bell, task: 'FE-5.5' },
  { path: '/insights', labelKey: 'nav.insights', icon: Lightbulb, task: 'FE-2.2' },
  { path: '/reports', labelKey: 'nav.reports', icon: FileText, task: 'FE-5.6' },
  { path: '/branches', labelKey: 'nav.branches', icon: Building2, task: 'FE-7.1' },
  { path: '/inventory', labelKey: 'nav.inventory', icon: Package, task: 'FE-1.2' },
  { path: '/entry', labelKey: 'nav.entry', icon: ClipboardPlus, task: 'FE-5.3' },
  { path: '/waste', labelKey: 'nav.waste', icon: Trash2, task: 'FE-1.3' },
  { path: '/consumption', labelKey: 'nav.consumption', icon: Activity, task: 'FE-2.1' },
  { path: '/use-it-up', labelKey: 'nav.useItUp', icon: Recycle, task: 'FE-8.1' },
  { path: '/purchasing', labelKey: 'nav.purchasing', icon: ShoppingCart, task: 'FE-2.4' },
  { path: '/suppliers', labelKey: 'nav.suppliers', icon: Truck, task: 'FE-6.1' },
  { path: '/budget', labelKey: 'nav.budget', icon: Wallet, task: 'FE-6.4' },
  { path: '/forecast', labelKey: 'nav.forecast', icon: TrendingUp, task: 'FE-2.3' },
  { path: '/simulator', labelKey: 'nav.simulator', icon: SlidersHorizontal, task: 'FE-2.5' },
  { path: '/advisor', labelKey: 'nav.advisor', icon: Bot, task: 'FE-3.1' },
  { path: '/feedback', labelKey: 'nav.feedback', icon: MessageSquareHeart, task: 'FE-9.1' },
  { path: '/loyalty', labelKey: 'nav.loyalty', icon: Award, task: 'FE-10.3' },
  { path: '/benchmarks', labelKey: 'nav.benchmarks', icon: Target, task: 'FE-6.6' },
  { path: '/portions', labelKey: 'nav.portions', icon: Camera, task: 'FE-7.3' },
  { path: '/impact', labelKey: 'nav.impact', icon: Leaf, task: 'FE-6.2' },
  { path: '/rescue', labelKey: 'nav.rescue', icon: HandHeart, task: 'FE-6.3' },
  { path: '/menu', labelKey: 'nav.menu', icon: UtensilsCrossed, task: 'FE-5.1' },
  { path: '/knowledge', labelKey: 'nav.knowledge', icon: BookOpen, task: 'FE-6.5' },
  { path: '/users', labelKey: 'nav.users', icon: Users, task: 'FE-7.2', ownerOnly: true },
  { path: '/settings', labelKey: 'nav.settings', icon: Settings, task: 'FE-3.5' },
]

export const kitchenNav: NavItem[] = [
  { path: '/kitchen', labelKey: 'nav.kitchen', icon: ChefHat, task: 'FE-3.2' },
  { path: '/kitchen/scale', labelKey: 'nav.scale', icon: Scale, task: 'FE-3.3' },
  { path: '/kitchen/expiring', labelKey: 'nav.expiring', icon: Clock, task: 'FE-1.2' },
  { path: '/loyalty/cashier', labelKey: 'nav.loyaltyCashier', icon: CreditCard, task: 'FE-10.2' },
  { path: '/portions', labelKey: 'nav.portionsShort', icon: Camera, task: 'FE-7.3' },
  { path: '/settings', labelKey: 'nav.settings', icon: Settings, task: 'FE-3.5' },
]

const demoRoutes = new Set([
  '/suppliers', '/budget', '/benchmarks', '/portions', '/impact', '/rescue',
  '/knowledge', '/users', '/settings/import', '/login', '/feedback', '/rate', '/c',
  '/loyalty', '/loyalty/cashier', '/loyalty/members', '/loyalty/rewards',
])
export const availableRoute = (path: string) => API_MODE === 'mock' || !demoRoutes.has(path)

export const allNavItems: NavItem[] = [...managerTools, ...kitchenNav]

export const workflow = [
  { path: '/today', key: 'today', icon: CalendarDays, groups: [] },
  {
    path: '/understand', key: 'understand', icon: Search,
    groups: [
      { key: 'evidence', paths: ['/consumption', '/investigate', '/waste', '/overview'] },
      { key: 'patterns', paths: ['/insights', '/forecast', '/feedback'] },
    ],
  },
  {
    path: '/act', key: 'act', icon: ListChecks,
    groups: [
      { key: 'priority', paths: ['/alerts', '/insights', '/use-it-up'] },
      { key: 'planning', paths: ['/purchasing', '/simulator', '/rescue', '/portions', '/knowledge'] },
    ],
  },
  {
    path: '/results', key: 'results', icon: ChartNoAxesCombined,
    groups: [
      { key: 'tracking', paths: ['/reports', '/insights', '/branches'] },
      { key: 'moreResults', paths: ['/budget', '/impact', '/benchmarks', '/loyalty'] },
    ],
  },
  {
    path: '/data', key: 'data', icon: Settings,
    groups: [
      { key: 'operations', paths: ['/entry', '/inventory', '/menu', '/suppliers'] },
      { key: 'settings', paths: ['/settings/import', '/users', '/settings', '/login'] },
    ],
  },
] as const

export const primaryWorkflow = workflow.filter((item) => item.key !== 'data')

const tools = [
  ...allNavItems,
  { path: '/settings/import', labelKey: 'import.title', icon: FileText },
  { path: '/login', labelKey: 'auth.signIn', icon: Users },
]

export function workflowTool(path: string) {
  return tools.find((item) => item.path === path)
}

export function workflowSection(path: string) {
  return workflow.find((section) => section.path === path ||
    section.groups.some((group) => group.paths.some((tool) => path === tool || path.startsWith(tool + '/'))))
}

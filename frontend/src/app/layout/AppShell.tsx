import { Bot, Settings } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { AlertsBell } from '@/components/common/AlertsBell'
import { BranchNotice } from '@/components/common/BranchNotice'
import { BranchSwitcher } from '@/components/common/BranchSwitcher'
import { API_MODE } from '@/api/client'
import { useSettings } from '@/api/hooks/meta'
import { Badge } from '@/components/ui/badge'
import { InstallHint } from '@/components/common/InstallHint'
import { LangToggle } from '@/components/common/LangToggle'
import { RoleSwitch } from '@/components/common/RoleSwitch'
import { UserMenu } from '@/components/common/UserMenu'
import { cn } from '@/lib/utils'
import { availableRoute, kitchenNav, primaryWorkflow, workflow, workflowSection } from '../nav'
import { useRole } from '../role'

function Brand({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation()
  return (
    <div className="flex items-center gap-3">
      <img src="/logo.png" alt="" className={cn('rounded-xl', compact ? 'size-9' : 'size-11')} />
      <div className="leading-tight">
        <div className="text-lg font-bold tracking-wide text-cream-500">{t('app.name')}</div>
        <div className="text-xs text-cream-300">{t('app.restaurant')}</div>
      </div>
    </div>
  )
}

function DataBadge() {
  const { t } = useTranslation()
  const { data, isError } = useSettings()
  if (API_MODE === 'mock' || data?.data_sources.seed) {
    const mixed = API_MODE === 'live' && (data?.data_sources.app || data?.data_sources.import)
    return <Badge className="bg-cream-100 text-brand-950">{t(mixed ? 'journey.mixed' : 'journey.demo')}</Badge>
  }
  if (isError || !data) return <Badge tone="neutral">{t('journey.sourceUnknown')}</Badge>
  return null
}

function WorkflowNav({ mobile = false }: { mobile?: boolean }) {
  const { t } = useTranslation()
  const { pathname, search } = useLocation()
  const context = new URLSearchParams(search).get('section')
  const linkedSection = workflow.find((section) => section.key === context &&
    section.groups.some((group) => group.paths.some((path) => path === pathname)))
  const activeSection = (linkedSection ?? workflowSection(pathname))?.path

  return (
    <nav aria-label={t('journey.navigation')} className={mobile
      ? 'safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface lg:hidden print:hidden'
      : 'hidden lg:block'}>
      <ul className={mobile ? 'grid grid-cols-4' : 'flex flex-col gap-2'}>
        {primaryWorkflow.map((item) => {
          const active = activeSection === item.path
          return (
            <li key={item.path}>
              <Link
                to={item.path}
                aria-current={active ? (pathname === item.path ? 'page' : 'location') : undefined}
                className={cn(
                  mobile ? 'mx-1 my-1 flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg px-1 text-xs sm:text-sm'
                    : 'flex min-h-12 items-center gap-3 rounded-lg px-3 text-base',
                  active
                    ? mobile ? 'bg-brand-100 font-semibold text-brand-900' : 'bg-brand-100 font-semibold text-brand-900'
                    : mobile ? 'text-muted hover:bg-cream-100' : 'text-muted hover:bg-brand-50',
                )}
              >
                <item.icon className="size-5 shrink-0" aria-hidden />
                {t(`journey.nav.${item.key}`)}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

function ManagerShell() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const utilityClass = 'inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-brand-800 hover:bg-brand-100'

  return (
    <div className="flex min-h-dvh">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-3">
        {t('journey.skip')}
      </a>
      <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col gap-8 border-e border-line bg-surface p-5 lg:flex print:hidden!">
        <Link to="/" className="inline-flex items-center gap-3 rounded-lg font-bold text-brand-900" aria-label={t('focused.home')}>
          <img src="/logo.png" alt="" className="size-10 rounded-lg" />
          <span>WASTE</span>
        </Link>
        <WorkflowNav />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-surface px-4 md:px-8 print:hidden">
          <div className="flex min-h-14 items-center gap-2">
            <Link to="/" className="flex min-h-11 shrink-0 items-center lg:hidden" aria-label={t('focused.home')}>
              <img src="/logo.png" alt="" className="size-8 rounded-lg" />
            </Link>
            <BranchSwitcher className="hidden w-44 md:flex" />
            <div className="ms-auto flex min-w-0 items-center gap-1">
              <span className="hidden md:inline-flex"><DataBadge /></span>
              <AlertsBell />
              <Account />
              <LangToggle className="min-h-11 shrink-0" />
            </div>
          </div>
          <div className="flex min-h-12 flex-wrap items-center gap-x-2 border-t border-line">
            <NavLink to="/advisor" className={utilityClass}>
              <Bot className="size-5" aria-hidden />
              {t('journey.ask')}
            </NavLink>
            <Link to="/data" aria-current={workflowSection(pathname)?.key === 'data' ? 'location' : undefined} className={utilityClass}>
              <Settings className="size-4" aria-hidden />
              {t('journey.nav.data')}
            </Link>

          </div>
          <div className="flex items-center justify-between gap-2 pb-2 has-[:only-child:empty]:hidden md:hidden">
            <BranchSwitcher className="min-w-0 flex-1" />
            <span className="shrink-0 empty:hidden"><DataBadge /></span>
          </div>
        </header>
        <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1280px] flex-1 p-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:px-8 lg:py-8 print:max-w-none print:p-0">
          <BranchNotice />
          <Outlet />
        </main>
      </div>
      <WorkflowNav mobile />
    </div>
  )
}

/** Signed in: the user menu. Demo mode: the role switch. */
function Account({ onBrand = false }: { onBrand?: boolean }) {
  const { locked } = useRole()
  return locked ? <UserMenu onBrand={onBrand} /> : <RoleSwitch onBrand={onBrand} />
}

function KitchenShell() {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-dvh flex-col bg-cream-100">
      <header className="sticky top-0 z-30 flex flex-wrap items-center gap-x-3 gap-y-2 bg-brand-800 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <Brand compact />
        <div className="ms-auto flex items-center gap-2">
          <Account onBrand />
          <LangToggle onBrand />
        </div>
        <div className="basis-full empty:hidden"><DataBadge /></div>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 p-4 pb-28">
        <Outlet />
      </main>
      <InstallHint />
      <nav
        aria-label={t('role.kitchen')}
        className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface"
      >
        <ul className="mx-auto flex max-w-2xl justify-evenly">
          {kitchenNav.filter((item) => availableRoute(item.path)).map((item) => (
            <li key={item.path}>
              <NavLink
                to={item.path}
                end
                className={({ isActive }) =>
                  cn(
                    'flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-xs',
                    isActive ? 'font-semibold text-brand-800' : 'text-muted',
                  )
                }
              >
                <item.icon className="size-6" aria-hidden />
                {t(item.labelKey)}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}

export function AppShell() {
  const { role } = useRole()
  return role === 'kitchen' ? <KitchenShell /> : <ManagerShell />
}

import { Menu, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { AlertsBell } from '@/components/common/AlertsBell'
import { BranchNotice } from '@/components/common/BranchNotice'
import { BranchSwitcher } from '@/components/common/BranchSwitcher'
import { ApiModeBadge } from '@/components/common/ApiModeBadge'
import { InstallHint } from '@/components/common/InstallHint'
import { LangToggle } from '@/components/common/LangToggle'
import { RoleSwitch } from '@/components/common/RoleSwitch'
import { UserMenu } from '@/components/common/UserMenu'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { availableRoute, kitchenNav, managerNav } from '../nav'
import { useRole } from '../role'

function Brand({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation()
  return (
    <Link to="/" aria-label={t('focused.home')} className="flex items-center gap-3 rounded-xl">
      <img src="/logo.png" alt="" className={cn('rounded-xl', compact ? 'size-9' : 'size-11')} />
      <div className="leading-tight">
        <div className="text-lg font-bold tracking-wide text-cream-500">{t('app.name')}</div>
        <div className="text-xs text-cream-300">{t('app.restaurant')}</div>
      </div>
    </Link>
  )
}

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation()
  const { isOwner } = useRole()
  const groups = managerNav.map((g) => ({ ...g, items: g.items.filter((item) => availableRoute(item.path) && (!item.ownerOnly || isOwner)) })).filter((g) => g.items.length > 0)
  return (
    <nav className="flex flex-col gap-6" aria-label={t('nav.dashboard')}>
      {groups.map((group) => (
        <div key={group.labelKey}>
          <div className="mb-2 px-3 text-xs font-semibold text-cream-600">{t(group.labelKey)}</div>
          <ul className="flex flex-col gap-1">
            {group.items.map((item) => (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  end={item.path === '/dashboard'}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 rounded-[var(--radius-control)] px-3 py-2 text-sm transition-colors',
                      isActive ? 'bg-brand-700 font-semibold text-cream-50' : 'text-cream-300 hover:bg-brand-700/60 hover:text-cream-50',
                    )
                  }
                >
                  <item.icon className="size-4 shrink-0" aria-hidden />
                  {t(item.labelKey)}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

function ManagerShell() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  // The drawer stays open only on the page it was opened from, so any navigation closes it.
  const [drawerPath, setDrawerPath] = useState<string | null>(null)
  const drawerOpen = drawerPath === pathname
  const setDrawerOpen = (open: boolean) => setDrawerPath(open ? pathname : null)

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh print:hidden! w-64 shrink-0 flex-col gap-8 overflow-y-auto bg-brand-800 p-5 lg:flex">
        <Brand />
        <SidebarNav />
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <button
            type="button"
            className="absolute inset-0 bg-brand-950/50"
            aria-label={t('common.close')}
            onClick={() => setDrawerOpen(false)}
          />
          <div className="absolute inset-y-0 start-0 flex w-72 max-w-[85vw] flex-col gap-8 overflow-y-auto bg-brand-800 p-5">
            <div className="flex items-center justify-between">
              <Brand />
              <Button variant="onBrand" size="icon" onClick={() => setDrawerOpen(false)} aria-label={t('common.close')}>
                <X className="size-5" aria-hidden />
              </Button>
            </div>
            <BranchSwitcher onBrand />
            <SidebarNav onNavigate={() => setDrawerOpen(false)} />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 print:hidden border-b border-line bg-cream-50/90 px-4 backdrop-blur md:px-8">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setDrawerOpen(true)} aria-label={t('common.openMenu')}>
            <Menu className="size-5" aria-hidden />
          </Button>
          <Link to="/" aria-label={t('focused.home')} className="rounded-lg lg:hidden">
            <img src="/logo.png" alt="" className="size-8 rounded-lg" />
          </Link>
          <BranchSwitcher className="hidden w-56 md:flex" />
          <div className="ms-auto flex items-center gap-2">
            <AlertsBell />
            {/* Settings shows the data mode too, so phones skip the badge to keep the header on one line. */}
            <span className="hidden sm:inline-flex">
              <ApiModeBadge />
            </span>
            <Account />
            <LangToggle />
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1280px] flex-1 p-4 md:p-8 print:max-w-none print:p-0">
          <BranchNotice />
          <Outlet />
        </main>
      </div>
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
      <header className="sticky top-0 z-30 flex items-center gap-3 bg-brand-800 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <Brand compact />
        <div className="ms-auto flex items-center gap-2">
          <Account onBrand />
          <LangToggle onBrand />
        </div>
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

import { Gift, History, IdCard, Star, Tag, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiClientError } from '@/api/client'
import { useCustomerCard, useCustomerSignOut } from '@/api/hooks/loyalty'
import { useSession } from '@/api/session'
import { LangToggle } from '@/components/common/LangToggle'
import { ErrorState } from '@/components/common/States'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { CardTab } from './CardTab'
import { HistoryTab, OffersTab, RateTab, RewardsTab } from './Tabs'
import { JoinScreen } from './JoinScreen'

type Tab = 'card' | 'rewards' | 'offers' | 'rate' | 'history'
const TABS: { key: Tab; icon: LucideIcon }[] = [
  { key: 'card', icon: IdCard },
  { key: 'rewards', icon: Gift },
  { key: 'offers', icon: Tag },
  { key: 'rate', icon: Star },
  { key: 'history', icon: History },
]

/** The customer's loyalty app (FE-10.1): mobile, no staff sign-in. */
export function CustomerApp() {
  const { t } = useTranslation()
  const { customerToken } = useSession()
  const card = useCustomerCard()
  const signOut = useCustomerSignOut()
  const [tab, setTab] = useState<Tab>('card')
  // A stale token (member removed, demo reset) sends the customer back to sign in.
  const expired = card.isError && card.error instanceof ApiClientError && (card.error.status === 401 || card.error.status === 404)

  return (
    <div className="flex min-h-dvh flex-col bg-cream-50">
      <header className="sticky top-0 z-10 bg-brand-800">
        <div className="mx-auto flex max-w-md items-center justify-between px-4 py-3">
          <span className="flex items-center gap-2">
            <img src="/logo.png" alt="" className="size-9 rounded-xl" />
            <span className="flex flex-col leading-tight">
              <span className="text-sm font-bold text-cream-500">{t('app.restaurant')}</span>
              <span className="text-xs text-cream-300">{t('customer.appName')}</span>
            </span>
          </span>
          <LangToggle onBrand />
        </div>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 px-4 pb-28 pt-5">
        {!customerToken || expired ? (
          <JoinScreen expired={expired} onDone={() => setTab('card')} />
        ) : card.isPending ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-52 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : card.isError ? (
          <ErrorState error={card.error} onRetry={() => void card.refetch()} />
        ) : tab === 'card' ? (
          <CardTab card={card.data} onSignOut={signOut} onGo={setTab} />
        ) : tab === 'rewards' ? (
          <RewardsTab card={card.data} />
        ) : tab === 'offers' ? (
          <OffersTab card={card.data} />
        ) : tab === 'rate' ? (
          <RateTab card={card.data} />
        ) : (
          <HistoryTab card={card.data} />
        )}
      </main>

      {customerToken && !expired && (
        <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]" aria-label={t('customer.appName')}>
          <ul className="mx-auto grid max-w-md grid-cols-5">
            {TABS.map(({ key, icon: Icon }) => (
              <li key={key}>
                <button
                  type="button"
                  onClick={() => setTab(key)}
                  aria-current={tab === key ? 'page' : undefined}
                  className={cn('flex w-full flex-col items-center gap-1 py-2.5 text-xs', tab === key ? 'font-semibold text-brand-800' : 'text-muted')}
                >
                  <Icon className="size-5" aria-hidden />
                  {t(`customer.tab.${key}`)}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  )
}

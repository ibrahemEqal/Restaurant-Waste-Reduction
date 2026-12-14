import { API_MODE } from '@/api/client'
import { FileUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { PageHeader } from '@/components/common/PageHeader'
import { StatusTabs } from '@/components/common/StatusTabs'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CountForm } from './CountForm'
import { IngredientForm } from './IngredientForm'
import { PurchaseForm } from './PurchaseForm'
import { SalesForm } from './SalesForm'

const TABS = ['purchase', 'count', 'sales', 'ingredient'] as const
type Tab = (typeof TABS)[number]

/** Day-to-day data entry for restaurants without integrations (FE-5.3). Bulk history goes through CSV import. */
export function EntryPage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab')
  const tab: Tab = (TABS as readonly string[]).includes(raw ?? '') ? (raw as Tab) : 'purchase'
  const setTab = (next: Tab) => setParams({ tab: next }, { replace: true })

  return (
    <>
      <PageHeader
        title={t('nav.entry')}
        description={t('entry.description')}
        actions={
          API_MODE === 'mock' && <Link to="/settings/import" className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] border border-line bg-surface px-4 text-sm font-medium hover:bg-cream-100">
            <FileUp className="size-4" aria-hidden />
            {t('entry.importCsv')}
          </Link>
        }
      />
      <div className="mb-5">
        <StatusTabs label={t('entry.view')} value={tab} onChange={setTab} options={TABS.map((v) => ({ value: v, label: t(`entry.tab.${v}`) }))} />
      </div>
      <Card className={tab === 'sales' ? '' : 'max-w-2xl'}>
        <CardHeader>
          <CardTitle>{t(`entry.tab.${tab}`)}</CardTitle>
          <p className="text-sm text-muted">{t(`entry.hint.${tab}`)}</p>
        </CardHeader>
        <CardContent>
          {tab === 'purchase' && <PurchaseForm />}
          {tab === 'count' && <CountForm />}
          {tab === 'sales' && <SalesForm />}
          {tab === 'ingredient' && <IngredientForm />}
        </CardContent>
      </Card>
    </>
  )
}

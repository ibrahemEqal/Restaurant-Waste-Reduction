import { API_MODE } from '@/api/client'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { PageHeader } from '@/components/common/PageHeader'
import { StatusTabs } from '@/components/common/StatusTabs'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { EngineeringTab } from './EngineeringTab'
import { MenuItemForm } from './MenuItemForm'
import { RecipesTab } from './RecipesTab'

type Tab = 'recipes' | 'engineering'

export function MenuPage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const tab: Tab = API_MODE === 'mock' && params.get('tab') === 'engineering' ? 'engineering' : 'recipes'
  const [adding, setAdding] = useState(false)
  const setTab = (next: Tab) =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        if (next === 'recipes') p.delete('tab')
        else p.set('tab', next)
        return p
      },
      { replace: true },
    )

  return (
    <>
      <PageHeader
        title={t('nav.menu')}
        description={t('menu.description')}
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus className="size-4" aria-hidden />
            {t('menu.addItem')}
          </Button>
        }
      />
      <div className="mb-5">
        <StatusTabs
          label={t('menu.view')}
          value={tab}
          onChange={setTab}
          options={[
            { value: 'recipes', label: t('menu.tabRecipes') },
            ...(API_MODE === 'mock' ? [{ value: 'engineering' as const, label: t('menu.tabEngineering') }] : []),
          ]}
        />
      </div>
      {tab === 'recipes' ? <RecipesTab /> : <EngineeringTab />}
      <Dialog open={adding} onClose={() => setAdding(false)} title={t('menu.addItem')}>
        <MenuItemForm onDone={() => setAdding(false)} />
      </Dialog>
    </>
  )
}

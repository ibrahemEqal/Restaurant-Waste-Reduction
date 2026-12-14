import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/common/PageHeader'
import { ExpiringSection } from '@/features/inventory/ExpiringSection'
import { KitchenSpecials } from './KitchenSpecials'

/** The kitchen's view of stock to use first: today's specials, then the list the manager sees on Inventory. */
export function KitchenExpiringPage() {
  const { t } = useTranslation()
  return (
    <>
      <PageHeader title={t('nav.expiring')} />
      <KitchenSpecials />
      <ExpiringSection />
    </>
  )
}

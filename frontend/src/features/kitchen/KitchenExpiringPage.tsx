import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/common/PageHeader'
import { ExpiringSection } from '@/features/inventory/ExpiringSection'

/** The kitchen's view of stock to use first: the same list the manager sees on Inventory. */
export function KitchenExpiringPage() {
  const { t } = useTranslation()
  return (
    <>
      <PageHeader title={t('nav.expiring')} />
      <ExpiringSection />
    </>
  )
}

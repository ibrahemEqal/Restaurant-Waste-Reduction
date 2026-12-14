import { ExpiringSection } from '@/features/inventory/ExpiringSection'
import { KitchenSpecials } from './KitchenSpecials'

/** The kitchen's view of stock to use first: today's specials, then the list the manager sees on Inventory. */
export function KitchenExpiringPage() {
  return (
    <>
      <KitchenSpecials />
      <ExpiringSection />
    </>
  )
}

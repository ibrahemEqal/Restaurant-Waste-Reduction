import type { LoyaltyTier } from '@/api/proposed'

/** Card colours per tier, shared by the customer card and the management charts. */
export const TIER_STYLE: Record<LoyaltyTier, string> = {
  bronze: 'from-[#7a4a26] to-[#b9783f]',
  silver: 'from-[#5b6670] to-[#9aa6b1]',
  gold: 'from-[#8a6a12] to-[#d4af37]',
}

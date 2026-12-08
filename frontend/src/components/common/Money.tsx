import type { Unit } from '@/api/types'
import { useLang } from '@/i18n'
import { formatMoney, formatQty } from '@/lib/format'
import { cn } from '@/lib/utils'

export function Money({ value, compact, className }: { value: number; compact?: boolean; className?: string }) {
  const lang = useLang()
  return <span className={cn('tabular whitespace-nowrap', className)}>{formatMoney(value, lang, { compact })}</span>
}

export function Qty({ value, unit, className }: { value: number; unit: Unit; className?: string }) {
  const lang = useLang()
  return <span className={cn('tabular whitespace-nowrap', className)}>{formatQty(value, unit, lang)}</span>
}

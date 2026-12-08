import { useTranslation } from 'react-i18next'
import type { BatchStatus, StockStatus } from '@/api/types'
import { Badge } from '@/components/ui/badge'

const STOCK_TONE = { ok: 'success', low: 'warning', out: 'danger' } as const
const BATCH_TONE = { ok: 'neutral', expiring: 'warning', expired: 'danger' } as const

export function StockStatusBadge({ status }: { status: StockStatus }) {
  const { t } = useTranslation()
  return (
    <Badge tone={STOCK_TONE[status]}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {t(`stockStatus.${status}`)}
    </Badge>
  )
}

export function BatchStatusBadge({ status }: { status: BatchStatus }) {
  const { t } = useTranslation()
  return <Badge tone={BATCH_TONE[status]}>{t(`batchStatus.${status}`)}</Badge>
}

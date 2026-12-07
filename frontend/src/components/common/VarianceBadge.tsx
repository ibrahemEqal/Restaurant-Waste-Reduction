import { useTranslation } from 'react-i18next'
import type { Severity, VarianceStatus } from '@/api/types'
import { Badge } from '@/components/ui/badge'

const VARIANCE_TONE = { ok: 'success', watch: 'warning', alert: 'danger' } as const
const SEVERITY_TONE = { low: 'info', medium: 'warning', high: 'danger' } as const

export function VarianceBadge({ status }: { status: VarianceStatus }) {
  const { t } = useTranslation()
  return (
    <Badge tone={VARIANCE_TONE[status]}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {t(`varianceStatus.${status}`)}
    </Badge>
  )
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  const { t } = useTranslation()
  return (
    <Badge tone={SEVERITY_TONE[severity]}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {t(`severity.${severity}`)}
    </Badge>
  )
}

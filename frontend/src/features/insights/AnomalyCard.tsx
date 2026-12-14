import { Link } from 'react-router'
import { Lightbulb, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ApiClientError } from '@/api/client'
import { useUpdateAnomaly } from '@/api/hooks/insights'
import type { Anomaly, AnomalyStatus } from '@/api/types'
import { SeverityBadge } from '@/components/common/VarianceBadge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useLang, type Lang } from '@/i18n'
import { formatDate, formatMoney, formatNumber, formatQty, localized } from '@/lib/format'

const NEXT: Record<AnomalyStatus, { status: AnomalyStatus; key: string; primary?: boolean }[]> = {
  open: [
    { status: 'acknowledged', key: 'insights.acknowledge', primary: true },
    { status: 'resolved', key: 'insights.resolve' },
  ],
  acknowledged: [{ status: 'resolved', key: 'insights.resolve', primary: true }],
  resolved: [{ status: 'open', key: 'insights.reopen' }],
}

function evidenceValue(value: number | string, unit: string | null, lang: Lang, perDay: string, days: (n: number) => string): string {
  if (typeof value === 'string') return value
  if (unit === '₪') return formatMoney(value, lang)
  if (unit === 'kg' || unit === 'l' || unit === 'pcs') return formatQty(value, unit, lang)
  if (unit === 'kg/day') return `${formatQty(value, 'kg', lang)} ${perDay}`
  if (unit === 'days') return days(value)
  return unit ? `${formatNumber(value, lang)} ${unit}` : formatNumber(value, lang)
}

export function AnomalyCard({ anomaly }: { anomaly: Anomaly }) {
  const { t } = useTranslation()
  const lang = useLang()
  const update = useUpdateAnomaly()
  const days = (n: number) => t('period.short', { count: n })

  return (
    <Card className="flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={anomaly.severity} />
        <Badge tone="neutral">{t(`anomalyType.${anomaly.type}`)}</Badge>
        {anomaly.status !== 'open' && <Badge tone="brand">{t(`anomalyStatus.${anomaly.status}`)}</Badge>}
        <span className="tabular ms-auto text-xs text-muted">{t('insights.detected', { date: formatDate(anomaly.detected_at, lang) })}</span>
      </div>

      <div>
        <h3 className="flex items-start gap-2 text-lg font-semibold text-ink">
          <TriangleAlert className="mt-1 size-5 shrink-0 text-warning" aria-hidden />
          {localized(anomaly.title, lang)}
        </h3>
        <p className="tabular mt-0.5 text-xs text-muted">
          {t('insights.period', { from: formatDate(anomaly.period.from, lang), to: formatDate(anomaly.period.to, lang) })}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-ink">{localized(anomaly.explanation, lang)}</p>
      </div>

      {anomaly.evidence.length > 0 && (
        <div>
          <h4 className="mb-2 text-xs font-semibold text-muted">{t('insights.evidence')}</h4>
          <dl className="grid gap-2 sm:grid-cols-2">
            {anomaly.evidence.map((e) => (
              <div key={e.label.en} className="rounded-[var(--radius-control)] bg-cream-50 px-3 py-2">
                <dt className="text-xs text-muted">{localized(e.label, lang)}</dt>
                <dd className="tabular font-semibold text-ink">
                  <bdi>{evidenceValue(e.value, e.unit, lang, t('insights.perDay'), days)}</bdi>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      <div className="flex gap-2 rounded-[var(--radius-control)] border border-brand-100 bg-brand-50 p-3 text-sm">
        <Lightbulb className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden />
        <div>
          <div className="text-xs font-semibold text-brand-700">{t('insights.action')}</div>
          <p className="text-ink">{localized(anomaly.suggested_action, lang)}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {NEXT[anomaly.status].map((n) => (
          <Button
            key={n.status}
            size="sm"
            variant={n.primary ? 'primary' : 'secondary'}
            disabled={update.isPending}
            onClick={() => update.mutate({ id: anomaly.id, status: n.status })}
          >
            {t(n.key)}
          </Button>
        ))}
        {anomaly.recommendation_id !== null && (
          <Link to={`/insights?section=act#rec-${anomaly.recommendation_id}`} className="ms-auto text-sm font-medium text-brand-600 underline-offset-2 hover:underline">
            {t('insights.linkedRec')}
          </Link>
        )}
      </div>
      {update.isError && (
        <p role="alert" className="text-sm text-danger">
          {update.error instanceof ApiClientError ? update.error.userMessage(lang) : t('common.error')}
        </p>
      )}
    </Card>
  )
}

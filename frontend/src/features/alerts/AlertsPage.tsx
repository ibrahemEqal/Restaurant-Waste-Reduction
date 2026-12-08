import { AlertTriangle, CalendarClock, CheckCheck, PackageX, ShoppingCart, TrendingDown, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useAlerts, useMarkAlert } from '@/api/hooks/operations'
import type { Alert, AlertType } from '@/api/proposed'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState } from '@/components/common/States'
import { StatusTabs } from '@/components/common/StatusTabs'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useLang } from '@/i18n'
import { formatDate, localized } from '@/lib/format'
import { cn } from '@/lib/utils'

const ICON: Record<AlertType, LucideIcon> = {
  expiring: CalendarClock,
  low_stock: TrendingDown,
  out_of_stock: PackageX,
  anomaly: AlertTriangle,
  forecast_shortfall: ShoppingCart,
}
const SEVERITY_TONE = { high: 'danger', medium: 'warning', low: 'neutral' } as const
type Filter = 'unread' | 'all' | AlertType

/** Everything that needs attention, from expiry, stock, anomalies and the forecast (FE-5.5). */
export function AlertsPage() {
  const { t } = useTranslation()
  const lang = useLang()
  const alerts = useAlerts()
  const mark = useMarkAlert()
  const [filter, setFilter] = useState<Filter>('unread')
  const all = alerts.data?.items ?? []
  const rows = all.filter((a) => (filter === 'all' ? true : filter === 'unread' ? !a.read : a.type === filter))
  const types = (Object.keys(ICON) as AlertType[]).filter((type) => all.some((a) => a.type === type))
  const markAll = () => Promise.all(all.filter((a) => !a.read).map((a) => mark.mutateAsync({ id: a.id, read: true }))).catch(() => undefined)

  return (
    <>
      <PageHeader
        title={t('nav.alerts')}
        description={t('alerts.description')}
        actions={
          <Button variant="secondary" onClick={() => void markAll()} disabled={!alerts.data?.unread || mark.isPending}>
            <CheckCheck className="size-4" aria-hidden />
            {t('alerts.markAll')}
          </Button>
        }
      />
      <div className="mb-5">
        <StatusTabs
          label={t('alerts.filter')}
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'unread' as Filter, label: t('alerts.unread'), count: alerts.data?.unread },
            { value: 'all' as Filter, label: t('alerts.all'), count: all.length },
            ...types.map((type) => ({ value: type as Filter, label: t(`alerts.type.${type}`), count: all.filter((a) => a.type === type).length })),
          ]}
        />
      </div>
      {alerts.isPending ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      ) : alerts.isError ? (
        <ErrorState error={alerts.error} onRetry={() => void alerts.refetch()} />
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState message={filter === 'unread' ? t('alerts.allRead') : t('alerts.none')} />
        </Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((a) => (
            <AlertRow key={a.id} alert={a} lang={lang} onRead={(read) => mark.mutate({ id: a.id, read })} />
          ))}
        </ul>
      )}
    </>
  )
}

function AlertRow({ alert, lang, onRead }: { alert: Alert; lang: 'ar' | 'en'; onRead: (read: boolean) => void }) {
  const { t } = useTranslation()
  const Icon = ICON[alert.type]
  return (
    <li>
      <Card className={cn('flex gap-3 p-4', !alert.read && 'border-s-4 border-s-brand-800')}>
        <Icon className={cn('mt-0.5 size-5 shrink-0', alert.severity === 'high' ? 'text-danger' : 'text-warning')} aria-hidden />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className={cn('text-sm', alert.read ? 'font-medium text-muted' : 'font-semibold')}>{localized(alert.title, lang)}</h2>
            <Badge tone={SEVERITY_TONE[alert.severity]}>{t(`severity.${alert.severity}`)}</Badge>
            <span className="text-xs text-muted">{t(`alerts.type.${alert.type}`)}</span>
          </div>
          <p className="text-sm text-muted">{localized(alert.body, lang)}</p>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-sm">
            <Link to={alert.link} onClick={() => !alert.read && onRead(true)} className="font-medium text-brand-700 underline-offset-2 hover:underline">
              {t('alerts.open')}
            </Link>
            <button type="button" onClick={() => onRead(!alert.read)} className="text-muted hover:text-ink">
              {alert.read ? t('alerts.markUnread') : t('alerts.markRead')}
            </button>
            <span className="tabular ms-auto text-xs text-muted">{formatDate(alert.created_at, lang)}</span>
          </div>
        </div>
      </Card>
    </li>
  )
}

import { Bell } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useAlerts } from '@/api/hooks/operations'
import { useLang } from '@/i18n'
import { formatNumber } from '@/lib/format'

/** Header bell with the unread alert count (FE-5.5). */
export function AlertsBell() {
  const { t } = useTranslation()
  const lang = useLang()
  const alerts = useAlerts()
  const unread = alerts.data?.unread ?? 0
  return (
    <Link
      to="/alerts"
      className="relative inline-flex size-10 items-center justify-center rounded-[var(--radius-control)] text-ink hover:bg-cream-100"
      aria-label={unread ? t('alerts.bellUnread', { count: unread }) : t('nav.alerts')}
    >
      <Bell className="size-5" aria-hidden />
      {unread > 0 && (
        <span className="tabular absolute -top-0.5 -end-0.5 min-w-5 rounded-full bg-danger px-1 text-center text-[11px] font-bold leading-5 text-white">
          {unread > 99 ? '99+' : formatNumber(unread, lang, 0)}
        </span>
      )}
    </Link>
  )
}

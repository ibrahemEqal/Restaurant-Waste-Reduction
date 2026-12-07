import { useTranslation } from 'react-i18next'
import { API_MODE } from '@/api/client'
import { Badge } from '@/components/ui/badge'

export function ApiModeBadge() {
  const { t } = useTranslation()
  return (
    <Badge tone={API_MODE === 'live' ? 'success' : 'warning'} title={t('api.modeHint')}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {t(`api.${API_MODE}`)}
    </Badge>
  )
}

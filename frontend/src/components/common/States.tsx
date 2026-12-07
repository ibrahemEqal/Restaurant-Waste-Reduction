import { AlertTriangle, Inbox } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ApiClientError } from '@/api/client'
import { Button } from '@/components/ui/button'
import { currentLang } from '@/i18n'

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useTranslation()
  const message = error instanceof ApiClientError ? error.userMessage(currentLang()) : t('common.error')
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-[var(--radius-card)] border border-danger/20 bg-danger/5 p-6 text-center">
      <AlertTriangle className="size-6 text-danger" aria-hidden />
      <p className="text-sm text-ink">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          {t('common.retry')}
        </Button>
      )}
    </div>
  )
}

export function EmptyState({ message }: { message?: string }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col items-center gap-2 p-8 text-center text-muted">
      <Inbox className="size-6" aria-hidden />
      <p className="text-sm">{message ?? t('common.empty')}</p>
    </div>
  )
}

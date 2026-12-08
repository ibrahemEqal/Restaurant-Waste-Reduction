import { CheckCircle2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ApiClientError } from '@/api/client'
import { useLang } from '@/i18n'

/** Success line or API error under a form. */
export function FormFeedback({ success, error }: { success: string | null; error: unknown }) {
  const { t } = useTranslation()
  const lang = useLang()
  if (error) {
    return (
      <p role="alert" className="text-sm text-danger">
        {error instanceof ApiClientError ? error.userMessage(lang) : t('common.error')}
      </p>
    )
  }
  return (
    <p role="status" className="min-h-5 text-sm text-success">
      {success && (
        <span className="inline-flex items-center gap-1.5">
          <CheckCircle2 className="size-4" aria-hidden />
          {success}
        </span>
      )}
    </p>
  )
}

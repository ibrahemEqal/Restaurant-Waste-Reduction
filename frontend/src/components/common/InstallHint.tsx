import { Share, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { isIosSafari, isStandalone } from '@/lib/pwa'

const DISMISS_KEY = 'waste.installHintDismissed'

/** iOS has no install prompt, so Safari users get a one-time "Add to Home Screen" hint. */
export function InstallHint() {
  const { t } = useTranslation()
  const [show, setShow] = useState(() => isIosSafari() && !isStandalone() && localStorage.getItem(DISMISS_KEY) !== '1')
  if (!show) return null

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, '1')
    setShow(false)
  }

  return (
    <div role="note" className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-md items-start gap-3 rounded-[var(--radius-card)] bg-brand-800 p-4 text-cream-50 shadow-xl">
      <img src="/icons/icon-192.png" alt="" className="size-10 rounded-lg" />
      <div className="flex-1 text-sm">
        <div className="font-semibold text-cream-500">{t('pwa.hintTitle')}</div>
        <p className="mt-0.5 text-cream-300">
          {t('pwa.hintBody', { share: t('pwa.share') })} <Share className="inline size-4 align-text-bottom" aria-hidden />
        </p>
      </div>
      <button type="button" onClick={dismiss} aria-label={t('pwa.dismiss')} className="rounded-full p-1 text-cream-300 hover:text-cream-50">
        <X className="size-4" aria-hidden />
      </button>
    </div>
  )
}

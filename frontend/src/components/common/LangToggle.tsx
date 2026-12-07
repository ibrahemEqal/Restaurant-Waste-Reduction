import { Languages } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export function LangToggle({ className, onBrand = false }: { className?: string; onBrand?: boolean }) {
  const { t, i18n } = useTranslation()
  const next = i18n.language === 'ar' ? 'en' : 'ar'
  return (
    <Button
      variant={onBrand ? 'onBrand' : 'ghost'}
      size="sm"
      className={cn('font-semibold', className)}
      onClick={() => void i18n.changeLanguage(next)}
      aria-label={t('lang.label')}
      title={t('lang.switch')}
    >
      <Languages className="size-4" aria-hidden />
      <span lang={next}>{t('lang.switchShort')}</span>
    </Button>
  )
}

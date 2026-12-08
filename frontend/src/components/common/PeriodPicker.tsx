import { useTranslation } from 'react-i18next'
import { PERIOD_PRESETS, type PeriodPreset } from '@/lib/period'
import { cn } from '@/lib/utils'

export function PeriodPicker({ value, onChange }: { value: PeriodPreset; onChange: (days: PeriodPreset) => void }) {
  const { t } = useTranslation()
  return (
    <div role="radiogroup" aria-label={t('period.label')} className="inline-flex rounded-full border border-line bg-surface p-0.5 text-sm">
      {PERIOD_PRESETS.map((days) => {
        const active = days === value
        return (
          <button
            key={days}
            type="button"
            role="radio"
            aria-checked={active}
            title={t('period.days', { count: days })}
            onClick={() => onChange(days)}
            className={cn(
              'whitespace-nowrap rounded-full px-3 py-1.5 font-medium tabular transition-colors',
              active ? 'bg-brand-800 text-cream-50' : 'text-muted hover:text-ink',
            )}
          >
            {t('period.short', { count: days })}
          </button>
        )
      })}
    </div>
  )
}

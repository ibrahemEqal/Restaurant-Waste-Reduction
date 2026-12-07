import { cn } from '@/lib/utils'

/** Pill radio group for filtering a list, with optional counts. */
export function StatusTabs<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { value: T; label: string; count?: number }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              'whitespace-nowrap rounded-full border px-3 py-1 text-sm transition-colors',
              active ? 'border-brand-800 bg-brand-800 text-cream-50' : 'border-line bg-surface text-muted hover:text-ink',
            )}
          >
            {o.label}
            {o.count !== undefined && <span className="tabular opacity-80"> {o.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { type Role, useRole } from '@/app/role'
import { cn } from '@/lib/utils'

const ROLES: Role[] = ['manager', 'kitchen']
const HOME: Record<Role, string> = { manager: '/dashboard', kitchen: '/kitchen' }

export function RoleSwitch({ onBrand = false }: { onBrand?: boolean }) {
  const { t } = useTranslation()
  const { role, setRole } = useRole()
  const navigate = useNavigate()

  return (
    <div
      role="radiogroup"
      aria-label={t('role.label')}
      className={cn('inline-flex rounded-full p-0.5 text-xs font-medium', onBrand ? 'bg-brand-900' : 'bg-cream-100')}
    >
      {ROLES.map((r) => {
        const active = r === role
        return (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => {
              setRole(r)
              void navigate(HOME[r])
            }}
            className={cn(
              'rounded-full px-3 py-1 transition-colors',
              active
                ? onBrand
                  ? 'bg-cream-500 text-brand-900'
                  : 'bg-brand-800 text-cream-50'
                : onBrand
                  ? 'text-cream-300 hover:text-cream-50'
                  : 'text-muted hover:text-ink',
            )}
          >
            {t(`role.${r}`)}
          </button>
        )
      })}
    </div>
  )
}

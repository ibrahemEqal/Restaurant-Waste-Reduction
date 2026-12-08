import { LogOut } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { useSignOut } from '@/api/hooks/organization'
import { useRole } from '@/app/role'
import { cn } from '@/lib/utils'

/** Replaces the role switch while someone is signed in: their initials, role and sign out. */
export function UserMenu({ onBrand = false }: { onBrand?: boolean }) {
  const { t } = useTranslation()
  const { user } = useRole()
  const signOut = useSignOut()
  const navigate = useNavigate()
  if (!user) return null
  const initials = user.name
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <details className="relative">
      <summary
        className={cn(
          'flex size-9 cursor-pointer list-none items-center justify-center rounded-full text-xs font-bold [&::-webkit-details-marker]:hidden',
          onBrand ? 'bg-cream-500 text-brand-900' : 'bg-brand-800 text-cream-50',
        )}
        aria-label={t('auth.account')}
      >
        {initials}
      </summary>
      <div className="absolute end-0 top-11 z-50 w-56 rounded-[var(--radius-card)] border border-line bg-surface p-3 text-sm shadow-[var(--shadow-soft)]">
        <div className="font-semibold text-ink">{user.name}</div>
        <div className="truncate text-xs text-muted">{user.email}</div>
        <div className="mt-1 text-xs text-brand-700">{t(`auth.role.${user.role}`)}</div>
        <button
          type="button"
          onClick={() => {
            signOut()
            void navigate('/login')
          }}
          className="mt-3 flex w-full items-center gap-2 rounded-[var(--radius-control)] px-2 py-1.5 text-ink hover:bg-cream-100"
        >
          <LogOut className="size-4" aria-hidden />
          {t('auth.signOut')}
        </button>
      </div>
    </details>
  )
}

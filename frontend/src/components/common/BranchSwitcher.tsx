import { Store } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useBranches, useSelectBranch } from '@/api/hooks/organization'
import { useSession } from '@/api/session'
import { useRole } from '@/app/role'
import { useLang } from '@/i18n'
import { localized } from '@/lib/format'
import { cn } from '@/lib/utils'

/** Which branch every page shows (F28). Hidden while there is only one branch. */
export function BranchSwitcher({ onBrand = false, className }: { onBrand?: boolean; className?: string }) {
  const { t } = useTranslation()
  const lang = useLang()
  const { branchId } = useSession()
  const { user } = useRole()
  const branches = useBranches()
  const select = useSelectBranch()
  // A user limited to some branches sees only those.
  const list = (branches.data ?? []).filter((b) => !user?.branch_ids || user.branch_ids.includes(b.id))
  if (list.length < 2) return null

  return (
    <label className={cn('relative flex items-center', className)}>
      <span className="sr-only">{t('branches.switcher')}</span>
      <Store className={cn('pointer-events-none absolute start-2.5 size-4', onBrand ? 'text-cream-300' : 'text-muted')} aria-hidden />
      <select
        value={branchId ?? ''}
        onChange={(e) => select(e.target.value ? Number(e.target.value) : null)}
        className={cn(
          'h-9 w-full min-w-0 rounded-[var(--radius-control)] border ps-8 pe-7 text-sm',
          onBrand ? 'border-brand-700 bg-brand-900 text-cream-50' : 'border-line bg-surface text-ink',
        )}
      >
        {!user?.branch_ids && <option value="">{t('branches.all')}</option>}
        {list.map((b) => (
          <option key={b.id} value={b.id}>
            {localized(b.name, lang)}
          </option>
        ))}
      </select>
    </label>
  )
}

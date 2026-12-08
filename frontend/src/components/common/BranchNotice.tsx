import { Info } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { API_MODE } from '@/api/client'
import { useBranches } from '@/api/hooks/organization'
import { useSession } from '@/api/session'

/** Mock mode has one set of data, so a demo branch says its pages mirror the main branch. */
export function BranchNotice() {
  const { t } = useTranslation()
  const { branchId } = useSession()
  const branches = useBranches()
  const branch = branches.data?.find((b) => b.id === branchId)
  if (API_MODE !== 'mock' || !branch?.is_demo) return null
  return (
    <p className="mb-4 flex gap-2 rounded-[var(--radius-control)] bg-info/10 p-3 text-xs text-ink print:hidden">
      <Info className="mt-0.5 size-3.5 shrink-0 text-info" aria-hidden />
      <span>
        {t('branches.mockNotice')}{' '}
        <Link to="/branches" className="font-medium text-brand-700 underline-offset-2 hover:underline">
          {t('nav.branches')}
        </Link>
      </span>
    </p>
  )
}

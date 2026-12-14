import { ChevronLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { availableRoute, workflowSection, workflowTool } from '@/app/nav'
import { useRole } from '@/app/role'
import { PageHeader } from '@/components/common/PageHeader'

export function WorkflowPage() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const { isOwner } = useRole()
  const section = workflowSection(pathname)
  if (!section) return null

  return (
    <>
      <PageHeader title={t(`journey.nav.${section.key}`)} description={t(`journey.intro.${section.key}`)} />
      <div className="grid gap-8">
        {section.groups.map((group) => {
          const items = group.paths.map(workflowTool).filter((item) => item !== undefined).filter((item) =>
            availableRoute(item.path) && (!('ownerOnly' in item && item.ownerOnly) || isOwner),
          )
          if (!items.length) return null
          return (
            <section key={group.key} aria-labelledby={`workflow-${group.key}`}>
              <h2 id={`workflow-${group.key}`} className="mb-3 text-lg font-semibold">{t(`journey.group.${group.key}`)}</h2>
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((item) => (
                  <li key={item.path}>
                    <Link
                      to={item.path === '/insights' ? `${item.path}?section=${section.key}` : item.path}
                      className="flex h-full min-h-24 items-start gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4 hover:border-brand-600 hover:bg-brand-50"
                    >
                      <item.icon className="mt-0.5 size-5 shrink-0 text-brand-700" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold">{item.path === '/insights' ? t('focused.insightsView.' + (section.key === 'understand' ? 'anomalies' : section.key === 'results' ? 'followUp' : 'recommendations')) : t(item.labelKey)}</div>
                        <p className="mt-1 text-sm text-muted">{t(`journey.tool.${item.path.slice(1)}`)}</p>
                      </div>
                      <ChevronLeft className="mt-1 size-4 shrink-0 text-brand-700 ltr:rotate-180" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
    </>
  )
}

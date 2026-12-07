import { Hammer } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/common/PageHeader'
import { Card } from '@/components/ui/card'
import type { NavItem } from '@/app/nav'

/** Temporary page for routes whose plan task hasn't started yet. */
export function PlaceholderPage({ item }: { item: NavItem }) {
  const { t } = useTranslation()
  return (
    <>
      <PageHeader title={t(item.labelKey)} />
      <Card className="flex flex-col items-center gap-3 p-10 text-center">
        <Hammer className="size-8 text-cream-600" aria-hidden />
        <p className="font-semibold">{t('common.comingSoon')}</p>
        <p className="text-sm text-muted">{t('common.comingSoonBody', { task: item.task })}</p>
      </Card>
    </>
  )
}

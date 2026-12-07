import { useTranslation } from 'react-i18next'
import { useHealth, useSettings } from '@/api/hooks/meta'
import { useMenuCategories } from '@/api/hooks/menu'
import { PageHeader } from '@/components/common/PageHeader'
import { ErrorState } from '@/components/common/States'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { currentLang } from '@/i18n'
import { formatDate, localized } from '@/lib/format'

/**
 * Phase 0: a system-check card proving the shell → hooks → API (mock or live) pipeline.
 * Replaced by the real dashboard in FE-1.1.
 */
export function DashboardPage() {
  const { t } = useTranslation()
  const lang = currentLang()
  const health = useHealth()
  const settings = useSettings()
  const categories = useMenuCategories()

  return (
    <>
      <PageHeader title={t('nav.dashboard')} description={t('app.tagline')} />
      <Card>
        <CardHeader>
          <CardTitle>{t('setup.title')}</CardTitle>
          <p className="text-sm text-muted">{t('setup.body')}</p>
        </CardHeader>
        <CardContent className="grid gap-5 md:grid-cols-3">
          <div>
            <div className="mb-1 text-xs text-muted">{t('setup.health')}</div>
            {health.isPending ? (
              <Skeleton className="h-6 w-20" />
            ) : (
              <Badge tone={health.isSuccess ? 'success' : 'danger'}>
                {health.isSuccess ? <>{t('setup.ok')} · <bdi dir="ltr">{health.data.version}</bdi></> : t('setup.down')}
              </Badge>
            )}
          </div>
          <div>
            <div className="mb-1 text-xs text-muted">{t('setup.dataRange')}</div>
            {settings.isPending ? (
              <Skeleton className="h-6 w-40" />
            ) : settings.isError ? (
              <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />
            ) : (
              <div className="tabular text-sm font-medium">
                {localized(settings.data.restaurant.name, lang)} ·{' '}
                {formatDate(settings.data.data_range.from, lang)} – {formatDate(settings.data.data_range.to, lang)}
              </div>
            )}
          </div>
          <div className="md:col-span-3">
            <div className="mb-2 text-xs text-muted">{t('setup.menu')}</div>
            {categories.isPending ? (
              <Skeleton className="h-16 w-full" />
            ) : categories.isError ? (
              <ErrorState error={categories.error} onRetry={() => void categories.refetch()} />
            ) : (
              <div className="flex flex-wrap gap-2">
                {categories.data.items.map((c) => (
                  <Badge key={c.key} tone={c.item_count ? 'brand' : 'neutral'}>
                    {localized(c.name, lang)} · {t('common.items', { count: c.item_count })}
                  </Badge>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </>
  )
}

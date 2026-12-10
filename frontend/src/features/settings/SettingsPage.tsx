import { CheckCircle2, Database, FileUp, LogIn, LogOut, RotateCcw, Smartphone, UserRound } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { API_BASE, API_MODE, ApiClientError } from '@/api/client'
import { useDemoReset, useHealth, useSettings } from '@/api/hooks/meta'
import { useSignOut } from '@/api/hooks/organization'
import { useRole, type Role } from '@/app/role'
import { ApiModeBadge } from '@/components/common/ApiModeBadge'
import { PageHeader } from '@/components/common/PageHeader'
import { StatusTabs } from '@/components/common/StatusTabs'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import i18n, { useLang, type Lang } from '@/i18n'
import { formatDate } from '@/lib/format'
import { isStandalone } from '@/lib/pwa'

function Section({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <Card className="flex flex-col gap-4 p-5">
      <h2 className="flex items-center gap-2 font-semibold text-ink">
        {icon}
        {title}
      </h2>
      {children}
    </Card>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2 text-sm last:border-0 last:pb-0">
      <dt className="text-muted">{label}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  )
}

export function SettingsPage() {
  const { t } = useTranslation()
  const lang = useLang()
  const { role, setRole, user, locked } = useRole()
  const signOut = useSignOut()
  const settings = useSettings()
  const health = useHealth()
  const reset = useDemoReset()
  const [confirming, setConfirming] = useState(false)
  const s = settings.data

  return (
    <>
      <PageHeader title={t('nav.settings')} description={t('settings.description')} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Section title={t('settings.language')}>
          <StatusTabs<Lang>
            label={t('settings.language')}
            value={lang}
            onChange={(l) => void i18n.changeLanguage(l)}
            options={[
              { value: 'ar', label: 'العربية' },
              { value: 'en', label: 'English' },
            ]}
          />
          {!locked && (
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium text-ink">{t('settings.role')}</span>
              <StatusTabs<Role>
                label={t('settings.role')}
                value={role}
                onChange={setRole}
                options={[
                  { value: 'manager', label: t('role.manager') },
                  { value: 'kitchen', label: t('role.kitchen') },
                ]}
              />
              <p className="text-xs text-muted">{t('settings.roleHint')}</p>
            </div>
          )}
        </Section>

        {API_MODE === 'mock' && <Section title={t('auth.account')} icon={<UserRound className="size-4 text-brand-700" aria-hidden />}>
          {user ? (
            <>
              <dl className="flex flex-col gap-2">
                <Row label={t('users.name')}>{user.name}</Row>
                <Row label={t('auth.email')}>
                  <bdi dir="ltr">{user.email}</bdi>
                </Row>
                <Row label={t('users.role')}>{t(`auth.role.${user.role}`)}</Row>
              </dl>
              <Button variant="secondary" className="self-start" onClick={signOut}>
                <LogOut className="size-4" aria-hidden />
                {t('auth.signOut')}
              </Button>
            </>
          ) : (
            <>
              <p className="text-sm text-muted">{t('auth.signedOutBody')}</p>
              <Link to="/login" className="inline-flex h-10 items-center gap-2 self-start rounded-[var(--radius-control)] bg-brand-800 px-4 text-sm font-medium text-cream-50 hover:bg-brand-700">
                <LogIn className="size-4" aria-hidden />
                {t('auth.signIn')}
              </Link>
            </>
          )}
        </Section>}

        <Section title={t('settings.data')} icon={<Database className="size-4 text-brand-700" aria-hidden />}>
          {settings.isPending ? (
            <Skeleton className="h-28 w-full" />
          ) : (
            <dl className="flex flex-col gap-2">
              <Row label={t('settings.mode')}>
                <ApiModeBadge />
              </Row>
              {API_MODE === 'live' && (
                <Row label={t('settings.server')}>
                  <bdi className="font-mono text-xs">{API_BASE}</bdi>
                </Row>
              )}
              {s && (
                <>
                  <Row label={t('settings.range')}>
                    <bdi className="tabular">
                      {formatDate(s.data_range.from, lang, { day: 'numeric', month: 'short', year: 'numeric' })} – {formatDate(s.data_range.to, lang, { day: 'numeric', month: 'short', year: 'numeric' })}
                    </bdi>
                  </Row>
                  <Row label={t('settings.sources')}>
                    <span className="flex flex-wrap gap-1">
                      {s.data_sources.seed && <Badge tone="warning">{t('settings.sourceSeed')}</Badge>}
                      {s.data_sources.import && <Badge tone="info">{t('settings.sourceImport')}</Badge>}
                      {s.data_sources.app && <Badge tone="success">{t('settings.sourceApp')}</Badge>}
                    </span>
                  </Row>
                </>
              )}
              <Row label={t('settings.db')}>
                {health.data ? <Badge tone={health.data.db === 'ok' ? 'success' : 'danger'}>{t(health.data.db === 'ok' ? 'settings.ok' : 'settings.down')}</Badge> : '—'}
              </Row>
              <Row label={t('settings.llm')}>
                {health.data ? <Badge tone={health.data.llm === 'ok' ? 'success' : 'warning'}>{t(health.data.llm === 'ok' ? 'settings.ok' : 'settings.unavailable')}</Badge> : '—'}
              </Row>
              {health.data && <p className="tabular text-xs text-muted">{t('settings.version', { version: health.data.version })}</p>}
            </dl>
          )}
          {API_MODE === 'mock' && <Link to="/settings/import" className="mt-4 inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] border border-line bg-surface px-4 text-sm font-medium hover:bg-cream-100">
            <FileUp className="size-4" aria-hidden />
            {t('settings.importLink')}
          </Link>}
        </Section>

        {(API_MODE === 'mock' || s?.demo_mode) && <Section title={t('settings.demo')} icon={<RotateCcw className="size-4 text-brand-700" aria-hidden />}>
          <p className="text-sm text-muted">{t('settings.demoBody')}</p>
          <Button variant="secondary" className="self-start" disabled={reset.isPending} onClick={() => setConfirming(true)}>
            <RotateCcw className="size-4" aria-hidden />
            {reset.isPending ? t('settings.resetting') : t('settings.reset')}
          </Button>
          {reset.isSuccess && (
            <p role="status" className="flex items-center gap-1.5 text-sm text-success">
              <CheckCircle2 className="size-4" aria-hidden />
              {t('settings.resetDone', { time: new Date(reset.data.seeded_at).toLocaleTimeString(lang === 'ar' ? 'ar-u-nu-latn' : 'en', { hour: 'numeric', minute: '2-digit' }) })}
            </p>
          )}
          {reset.isError && (
            <p role="alert" className="text-sm text-danger">
              {reset.error instanceof ApiClientError ? reset.error.userMessage(lang) : t('common.error')}
            </p>
          )}
        </Section>}

        <Section title={t('settings.install')} icon={<Smartphone className="size-4 text-brand-700" aria-hidden />}>
          <p className="text-sm text-muted">{isStandalone() ? t('settings.installed') : t('settings.installBody')}</p>
        </Section>
      </div>

      <Dialog open={confirming} onClose={() => setConfirming(false)} title={t('settings.reset')}>
        <p className="text-sm text-ink">{t('settings.resetConfirm')}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirming(false)}>
            {t('form.cancel')}
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              setConfirming(false)
              reset.mutate()
            }}
          >
            {t('settings.reset')}
          </Button>
        </div>
      </Dialog>
    </>
  )
}

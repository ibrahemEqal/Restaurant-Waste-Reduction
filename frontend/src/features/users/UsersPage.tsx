import { LogIn, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ApiClientError } from '@/api/client'
import { useBranches, useCreateUser, usePatchUser, useUsers } from '@/api/hooks/organization'
import type { User, UserRole } from '@/api/proposed'
import { useRole } from '@/app/role'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState } from '@/components/common/States'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input, Select } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { FormFeedback } from '@/features/entry/FormFeedback'
import { useLang } from '@/i18n'
import { formatDate, localized } from '@/lib/format'

const ROLES: UserRole[] = ['owner', 'manager', 'kitchen']
const STATUS_TONE = { active: 'success', invited: 'info', disabled: 'neutral' } as const

/** Owner manages who can sign in and with which role (FE-7.2). */
export function UsersPage() {
  const { t } = useTranslation()
  const { isOwner } = useRole()
  const users = useUsers(isOwner)
  const [adding, setAdding] = useState(false)

  if (!isOwner) {
    return (
      <>
        <PageHeader title={t('nav.users')} description={t('users.description')} />
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <p className="text-sm text-muted">{t('users.ownerOnly')}</p>
          <Link to="/login" className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] bg-brand-800 px-4 text-sm font-medium text-cream-50 hover:bg-brand-700">
            <LogIn className="size-4" aria-hidden />
            {t('auth.signIn')}
          </Link>
        </Card>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title={t('nav.users')}
        description={t('users.description')}
        actions={
          <Button onClick={() => setAdding(true)}>
            <UserPlus className="size-4" aria-hidden />
            {t('users.add')}
          </Button>
        }
      />
      {users.isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : users.isError ? (
        <ErrorState error={users.error} onRetry={() => void users.refetch()} />
      ) : !users.data.length ? (
        <Card>
          <EmptyState />
        </Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {users.data.map((u) => (
            <UserRow key={u.id} user={u} />
          ))}
        </ul>
      )}
      <Dialog open={adding} onClose={() => setAdding(false)} title={t('users.add')}>
        {adding && <UserForm onDone={() => setAdding(false)} />}
      </Dialog>
    </>
  )
}

function UserRow({ user }: { user: User }) {
  const { t } = useTranslation()
  const lang = useLang()
  const { user: me } = useRole()
  const branches = useBranches()
  const patch = usePatchUser()
  const self = me?.id === user.id
  const branchNames = user.branch_ids
    ? user.branch_ids.map((id) => localized(branches.data?.find((b) => b.id === id)?.name, lang)).join(lang === 'ar' ? '، ' : ', ')
    : t('branches.all')

  return (
    <li>
      <Card className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="font-semibold text-ink">
              {user.name} {self && <span className="text-xs font-normal text-muted">({t('users.you')})</span>}
            </div>
            <bdi dir="ltr" className="block truncate text-xs text-muted">
              {user.email}
            </bdi>
            <div className="mt-1 text-xs text-muted">
              {branchNames} ·{' '}
              {user.last_login_at ? t('users.lastLogin', { date: formatDate(user.last_login_at.slice(0, 10), lang) }) : t('users.neverSignedIn')}
            </div>
          </div>
          <Badge tone={STATUS_TONE[user.status]}>{t(`users.status.${user.status}`)}</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <Select
            aria-label={t('users.role')}
            value={user.role}
            disabled={self || patch.isPending}
            onChange={(e) => patch.mutate({ id: user.id, role: e.target.value as UserRole })}
            className="h-9 w-auto"
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {t(`auth.role.${r}`)}
              </option>
            ))}
          </Select>
          {!self && user.status !== 'invited' && (
            <Button size="sm" variant="secondary" disabled={patch.isPending} onClick={() => patch.mutate({ id: user.id, status: user.status === 'disabled' ? 'active' : 'disabled' })}>
              {user.status === 'disabled' ? t('users.enable') : t('users.disable')}
            </Button>
          )}
        </div>
        {patch.isError && (
          <p role="alert" className="text-sm text-danger">
            {patch.error instanceof ApiClientError ? patch.error.userMessage(lang) : t('common.error')}
          </p>
        )}
      </Card>
    </li>
  )
}

function UserForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation()
  const lang = useLang()
  const branches = useBranches()
  const create = useCreateUser()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<UserRole>('kitchen')
  const [branchIds, setBranchIds] = useState<number[]>([])
  const [tried, setTried] = useState(false)
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  const valid = name.trim() !== '' && emailOk

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        setTried(true)
        if (!valid) return
        create.mutate({ name: name.trim(), email: email.trim(), role, branch_ids: branchIds.length ? branchIds : null }, { onSuccess: onDone })
      }}
    >
      <Field id="user-name" label={t('users.name')} error={tried && !name.trim() ? t('form.errors.required') : undefined}>
        <Input id="user-name" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field id="user-email" label={t('auth.email')} error={tried && !emailOk ? t('users.emailInvalid') : undefined}>
        <Input id="user-email" type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field id="user-role" label={t('users.role')}>
        <Select id="user-role" value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {t(`auth.role.${r}`)}
            </option>
          ))}
        </Select>
      </Field>
      {(branches.data?.length ?? 0) > 1 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium text-ink">{t('users.branches')}</legend>
          {branches.data?.map((b) => (
            <label key={b.id} className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                className="size-4 accent-brand-800"
                checked={branchIds.includes(b.id)}
                onChange={(e) => setBranchIds((prev) => (e.target.checked ? [...prev, b.id] : prev.filter((id) => id !== b.id)))}
              />
              {localized(b.name, lang)}
            </label>
          ))}
          <p className="text-xs text-muted">{t('users.branchesHint')}</p>
        </fieldset>
      )}
      <p className="text-xs text-muted">{t('users.inviteNote')}</p>
      <FormFeedback success={null} error={create.error} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>
          {t('form.cancel')}
        </Button>
        <Button type="submit" disabled={create.isPending}>
          {t('users.invite')}
        </Button>
      </div>
    </form>
  )
}

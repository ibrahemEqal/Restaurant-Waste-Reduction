import { ChefHat, Crown, LogIn, UserCog } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { API_MODE, ApiClientError } from '@/api/client'
import { useLogin } from '@/api/hooks/organization'
import type { UserRole } from '@/api/proposed'
import { LangToggle } from '@/components/common/LangToggle'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, Input } from '@/components/ui/field'
import { useLang } from '@/i18n'

// Fictional demo accounts that exist only in mock mode (src/mocks/organization.ts).
const DEMO_ACCOUNTS: { role: UserRole; email: string; icon: typeof Crown }[] = [
  { role: 'owner', email: 'owner@demo.local', icon: Crown },
  { role: 'manager', email: 'manager@demo.local', icon: UserCog },
  { role: 'kitchen', email: 'kitchen@demo.local', icon: ChefHat },
]
const MOCK_PASSWORD = 'demo'

/** Sign in (F29). The role of the account decides which app opens. */
export function LoginPage() {
  const { t } = useTranslation()
  const lang = useLang()
  const navigate = useNavigate()
  const login = useLogin()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [tried, setTried] = useState(false)
  const valid = email.trim() !== '' && password !== ''

  const signIn = (creds: { email: string; password: string }) =>
    login.mutate(creds, { onSuccess: (res) => void navigate(res.user.role === 'kitchen' ? '/kitchen' : '/dashboard') })

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-brand-800 p-4">
      <div className="absolute end-4 top-4">
        <LangToggle onBrand />
      </div>
      <div className="mb-6 flex flex-col items-center gap-2 text-center">
        <img src="/logo.png" alt="" className="size-16 rounded-2xl" />
        <h1 className="text-2xl font-bold text-cream-500">{t('app.name')}</h1>
        <p className="text-sm text-cream-300">{t('app.restaurant')}</p>
      </div>
      <Card className="flex w-full max-w-sm flex-col gap-5 p-6">
        <h2 className="text-lg font-semibold text-ink">{t('auth.title')}</h2>
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            setTried(true)
            if (valid) signIn({ email: email.trim(), password })
          }}
        >
          <Field id="login-email" label={t('auth.email')} error={tried && !email.trim() ? t('form.errors.required') : undefined}>
            <Input id="login-email" type="email" autoComplete="username" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field id="login-password" label={t('auth.password')} error={tried && !password ? t('form.errors.required') : undefined}>
            <Input id="login-password" type="password" autoComplete="current-password" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {login.isError && (
            <p role="alert" className="text-sm text-danger">
              {login.error instanceof ApiClientError ? login.error.userMessage(lang) : t('common.error')}
            </p>
          )}
          <Button type="submit" disabled={login.isPending}>
            <LogIn className="size-4" aria-hidden />
            {login.isPending ? t('auth.signingIn') : t('auth.signIn')}
          </Button>
        </form>

        {API_MODE === 'mock' && (
          <div className="flex flex-col gap-2 border-t border-line pt-4">
            <span className="text-xs font-medium text-muted">{t('auth.demoAccounts')}</span>
            <div className="grid grid-cols-3 gap-2">
              {DEMO_ACCOUNTS.map((a) => (
                <Button key={a.role} variant="secondary" size="sm" className="h-auto flex-col gap-1 py-2" disabled={login.isPending} onClick={() => signIn({ email: a.email, password: MOCK_PASSWORD })}>
                  <a.icon className="size-4" aria-hidden />
                  {t(`auth.role.${a.role}`)}
                </Button>
              ))}
            </div>
          </div>
        )}
        <Link to="/dashboard" className="text-center text-xs text-muted underline-offset-2 hover:text-ink hover:underline">
          {t('auth.skip')}
        </Link>
      </Card>
    </div>
  )
}

import { Gift, Star, Tag } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { API_MODE } from '@/api/client'
import { useCustomerLogin, useJoinLoyalty } from '@/api/hooks/loyalty'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, Input } from '@/components/ui/field'
import { FormFeedback } from '@/features/entry/FormFeedback'

const PHONE_RE = /^05\d{8}$/
// Mock only: member 1 has this fictional number (src/mocks/loyalty.ts).
const DEMO_PHONE = '0590000001'
const digits = (v: string) => v.replace(/\D/g, '')

/** Join the loyalty program, or sign back in with a phone number (FE-10.1). */
export function JoinScreen({ expired, onDone }: { expired: boolean; onDone: () => void }) {
  const { t } = useTranslation()
  const [mode, setMode] = useState<'join' | 'login'>('join')

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-3 rounded-[var(--radius-hero)] bg-brand-800 p-6 text-cream-50">
        <h1 className="text-2xl font-bold text-cream-500">{t('customer.welcomeTitle')}</h1>
        <p className="text-sm text-cream-300">{t('customer.welcomeBody')}</p>
        <ul className="flex flex-col gap-2 text-sm">
          {[
            { icon: Gift, key: 'perkPoints' },
            { icon: Tag, key: 'perkSpecials' },
            { icon: Star, key: 'perkRate' },
          ].map(({ icon: Icon, key }) => (
            <li key={key} className="flex items-center gap-2">
              <Icon className="size-4 shrink-0 text-cream-500" aria-hidden />
              {t(`customer.${key}`)}
            </li>
          ))}
        </ul>
      </section>

      {expired && <p className="rounded-[var(--radius-control)] bg-warning/10 p-3 text-sm text-ink">{t('customer.expired')}</p>}

      <Card className="flex flex-col gap-4 p-5">
        {mode === 'join' ? <JoinForm onDone={onDone} /> : <LoginForm onDone={onDone} />}
        <Button variant="ghost" size="sm" className="self-center text-brand-700" onClick={() => setMode(mode === 'join' ? 'login' : 'join')}>
          {mode === 'join' ? t('customer.haveCard') : t('customer.newMember')}
        </Button>
      </Card>
    </div>
  )
}

function JoinForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation()
  const join = useJoinLoyalty()
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [consent, setConsent] = useState(false)
  const [tried, setTried] = useState(false)
  const phoneOk = PHONE_RE.test(digits(phone))

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        setTried(true)
        if (!name.trim() || !phoneOk || !consent) return
        join.mutate({ name: name.trim(), phone: digits(phone), consent }, { onSuccess: onDone })
      }}
    >
      <h2 className="text-lg font-semibold text-ink">{t('customer.joinTitle')}</h2>
      <Field id="join-name" label={t('customer.name')} error={tried && !name.trim() ? t('form.errors.required') : undefined}>
        <Input id="join-name" autoComplete="given-name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field id="join-phone" label={t('customer.phone')} error={tried && !phoneOk ? t('customer.phoneInvalid') : undefined}>
        <Input id="join-phone" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" placeholder="05XXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </Field>
      <label className="flex items-start gap-2 text-sm text-ink">
        <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-brand-800" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>{t('customer.consent')}</span>
      </label>
      {tried && !consent && (
        <p role="alert" className="text-xs text-danger">
          {t('customer.consentRequired')}
        </p>
      )}
      <FormFeedback success={null} error={join.error} />
      <Button type="submit" size="lg" disabled={join.isPending}>
        {join.isPending ? t('customer.joining') : t('customer.join')}
      </Button>
    </form>
  )
}

function LoginForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation()
  const login = useCustomerLogin()
  const [phone, setPhone] = useState('')
  const [tried, setTried] = useState(false)
  const phoneOk = PHONE_RE.test(digits(phone))

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        setTried(true)
        if (phoneOk) login.mutate({ phone: digits(phone) }, { onSuccess: onDone })
      }}
    >
      <h2 className="text-lg font-semibold text-ink">{t('customer.loginTitle')}</h2>
      <Field id="login-phone" label={t('customer.phone')} error={tried && !phoneOk ? t('customer.phoneInvalid') : undefined}>
        <Input id="login-phone" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" placeholder="05XXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </Field>
      <p className="text-xs text-muted">{t('customer.noOtp')}</p>
      <FormFeedback success={null} error={login.error} />
      <Button type="submit" size="lg" disabled={login.isPending}>
        {t('customer.login')}
      </Button>
      {API_MODE === 'mock' && (
        <Button variant="secondary" disabled={login.isPending} onClick={() => login.mutate({ phone: DEMO_PHONE }, { onSuccess: onDone })}>
          {t('customer.demoMember')}
        </Button>
      )}
    </form>
  )
}

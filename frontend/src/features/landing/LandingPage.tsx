import { ArrowLeft, ClipboardList, PackageSearch, UtensilsCrossed } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { API_MODE } from '@/api/client'
import { useRole } from '@/app/role'
import { LangToggle } from '@/components/common/LangToggle'

const steps = [
  { key: 'record', icon: ClipboardList },
  { key: 'understand', icon: PackageSearch },
  { key: 'act', icon: UtensilsCrossed },
] as const

export function LandingPage() {
  const { t } = useTranslation()
  const { role, locked, setRole } = useRole()
  const home = locked && role === 'kitchen' ? '/kitchen' : '/dashboard'

  return (
    <div className="min-h-dvh bg-cream-50 text-ink">
      <header className="border-b border-line bg-cream-50">
        <div className="mx-auto flex min-h-18 max-w-6xl flex-wrap items-center justify-between gap-2 px-5 sm:px-8">
          <Link to="/" aria-label={t('focused.home')} className="inline-flex items-center gap-2 rounded-lg text-lg font-bold text-brand-900">
            <img src="/logo.png" alt="" className="size-9 rounded-lg" />
            WASTE
          </Link>
          <div className="flex items-center gap-1 sm:gap-4">
            <a href="#how-it-works" className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-brand-800">{t('focused.how')}</a>
            <LangToggle className="min-h-11" />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 sm:px-8">
        <section className="grid items-center gap-7 py-9 sm:py-14 lg:grid-cols-[1fr_1fr] lg:gap-14 lg:py-20" aria-labelledby="welcome-title">
          <div>
            <h1 id="welcome-title" className="max-w-[15ch] text-[clamp(2.45rem,5.6vw,4.45rem)] font-bold leading-[1.13] tracking-tight text-brand-950">{t('focused.hero')}</h1>
            <p className="mt-5 max-w-[50ch] text-base leading-relaxed text-muted sm:text-lg">{t('focused.intro')}</p>
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <Link to={home} onClick={() => !locked && setRole('manager')} className="inline-flex min-h-13 items-center gap-2 rounded-xl bg-brand-800 px-5 font-bold text-cream-50 hover:bg-brand-700">
                {t(API_MODE === 'mock' ? 'focused.demo' : 'focused.open')}
                <ArrowLeft className="size-4 ltr:rotate-180" aria-hidden />
              </Link>
              {API_MODE === 'mock' && <Link to="/login" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-800 underline-offset-4 hover:underline">{t('auth.signIn')}</Link>}
            </div>
            {API_MODE === 'mock' && <p className="mt-3 text-sm text-muted">{t('focused.demoNote')}</p>}
          </div>
          <img src="/kitchen-prep.webp" alt="" width={960} height={720} fetchPriority="high" className="aspect-[4/3] w-full rounded-[1.6rem] bg-brand-100 object-cover" />
        </section>

        <section id="how-it-works" className="scroll-mt-6 border-t border-line py-10 sm:py-14">
          <h2 className="text-2xl font-bold text-brand-950 sm:text-3xl">{t('focused.how')}</h2>
          <ol className="mt-5 grid gap-3 md:grid-cols-3">
            {steps.map(({ key, icon: Icon }) => (
              <li key={key} className="rounded-2xl border border-line bg-surface p-5">
                <Icon className="size-6 text-brand-700" aria-hidden />
                <h3 className="mt-3 text-lg font-bold text-brand-950">{t(`focused.steps.${key}.title`)}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{t(`focused.steps.${key}.body`)}</p>
              </li>
            ))}
          </ol>
          <div className="mt-5 rounded-2xl bg-brand-50 px-5 py-4">
            <h3 className="font-bold text-brand-950">{t('focused.exampleTitle')}</h3>
            <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted">{t('focused.example')}</p>
          </div>
        </section>
      </main>
    </div>
  )
}

import { API_MODE } from '@/api/client'
import { Bot, ChefHat, HandHeart, LineChart, Scale, ShieldCheck, ShoppingCart, Trash2, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useRole } from '@/app/role'
import { LangToggle } from '@/components/common/LangToggle'

const FEATURES: { key: string; icon: LucideIcon }[] = [
  { key: 'track', icon: Trash2 },
  { key: 'variance', icon: Scale },
  { key: 'forecast', icon: LineChart },
  { key: 'purchasing', icon: ShoppingCart },
  { key: 'advisor', icon: Bot },
  { key: 'kitchen', icon: ChefHat },
  { key: 'rescue', icon: HandHeart },
  { key: 'honest', icon: ShieldCheck },
]
const STEPS = ['record', 'understand', 'act'] as const

/** Product page for the submission (FE-7.5): what WASTE does and a way into the demo. */
export function LandingPage() {
  const { t } = useTranslation()
  const { locked, setRole } = useRole()
  return (
    <div className="min-h-dvh bg-cream-50 text-ink">
      <header className="bg-brand-800">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="" className="size-10 rounded-xl" />
            <span className="text-lg font-bold tracking-wide text-cream-500">{t('app.name')}</span>
          </div>
          <div className="flex items-center gap-2">
            {API_MODE === 'mock' && <Link to="/login" className="rounded-full px-3 py-1.5 text-sm font-medium text-cream-300 hover:text-cream-50">
              {t('auth.signIn')}
            </Link>}
            <LangToggle onBrand />
          </div>
        </div>
        <section className="mx-auto flex max-w-5xl flex-col items-start gap-5 px-4 pb-16 pt-10">
          <span className="rounded-full bg-brand-700 px-3 py-1 text-xs font-medium text-cream-300">{t('landing.badge')}</span>
          <h1 className="max-w-3xl text-3xl font-bold leading-tight text-cream-50 md:text-5xl">{t('landing.title')}</h1>
          <p className="max-w-2xl text-base text-cream-300 md:text-lg">{t('landing.subtitle')}</p>
          <div className="flex flex-wrap gap-3">
            <Link to="/" onClick={() => !locked && setRole('manager')} className="inline-flex h-12 items-center rounded-[var(--radius-control)] bg-cream-500 px-6 font-semibold text-brand-900 hover:bg-cream-300">
              {t('landing.openDemo')}
            </Link>
            <Link to="/kitchen" onClick={() => !locked && setRole('kitchen')} className="inline-flex h-12 items-center rounded-[var(--radius-control)] border border-brand-600 px-6 font-medium text-cream-50 hover:bg-brand-700">
              {t('landing.openKitchen')}
            </Link>
          </div>
        </section>
      </header>

      <main className="mx-auto flex max-w-5xl flex-col gap-16 px-4 py-14">
        <section className="flex flex-col gap-3">
          <h2 className="text-2xl font-bold">{t('landing.problemTitle')}</h2>
          <p className="max-w-3xl text-muted">{t('landing.problemBody')}</p>
        </section>

        <section className="flex flex-col gap-6">
          <h2 className="text-2xl font-bold">{t('landing.featuresTitle')}</h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <li key={f.key} className="flex flex-col gap-2 rounded-[var(--radius-card)] border border-line bg-surface p-5">
                <f.icon className="size-6 text-brand-700" aria-hidden />
                <h3 className="font-semibold">{t(`landing.features.${f.key}.title`)}</h3>
                <p className="text-sm text-muted">{t(`landing.features.${f.key}.body`)}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="flex flex-col gap-6">
          <h2 className="text-2xl font-bold">{t('landing.howTitle')}</h2>
          <ol className="grid gap-4 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s} className="flex flex-col gap-2 rounded-[var(--radius-card)] bg-brand-50 p-5">
                <span className="flex size-8 items-center justify-center rounded-full bg-brand-800 text-sm font-bold text-cream-50">{i + 1}</span>
                <h3 className="font-semibold">{t(`landing.steps.${s}.title`)}</h3>
                <p className="text-sm text-muted">{t(`landing.steps.${s}.body`)}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="flex flex-col items-start gap-4 rounded-[var(--radius-hero)] bg-brand-800 p-8 text-cream-50">
          <h2 className="text-2xl font-bold text-cream-500">{t('landing.ctaTitle')}</h2>
          <p className="max-w-2xl text-cream-300">{t('landing.ctaBody')}</p>
          <Link to="/" className="inline-flex h-12 items-center rounded-[var(--radius-control)] bg-cream-500 px-6 font-semibold text-brand-900 hover:bg-cream-300">
            {t('landing.openDemo')}
          </Link>
        </section>
      </main>

      <footer className="border-t border-line py-6 text-center text-xs text-muted">{t('landing.footer')}</footer>
    </div>
  )
}

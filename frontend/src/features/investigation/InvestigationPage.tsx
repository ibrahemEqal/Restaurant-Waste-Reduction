import { CheckCircle2, ChevronLeft, ClipboardCheck } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useParams, useSearchParams } from 'react-router'
import { useConsumptionDetail } from '@/api/hooks/analytics'
import type { ConsumptionDetail, Period } from '@/api/types'
import { useRole } from '@/app/role'
import { Money, Qty } from '@/components/common/Money'
import { PageHeader } from '@/components/common/PageHeader'
import { ErrorState } from '@/components/common/States'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, Select, Textarea } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { useLang } from '@/i18n'
import { formatDate, localized } from '@/lib/format'
import { canInvestigate, caseId, checks, investigationDays, investigationLink, investigationPeriod, outcomes, readCases, saveCase, useInvestigationContext, type Check, type Investigation, type Outcome, type Source } from './cases'

export function InvestigationPage() {
  const { t } = useTranslation()
  const { role } = useRole()
  const { settings, source, scope } = useInvestigationContext()
  const { ingredient } = useParams()
  const [params] = useSearchParams()
  const focus = useRef<HTMLDivElement>(null)
  const period = investigationPeriod(params)
  const from = period?.from
  const to = period?.to
  const id = Number(ingredient)

  useEffect(() => {
    focus.current?.focus()
  }, [ingredient, from, to])

  if (role === 'kitchen') return <Navigate to="/kitchen" replace />

  const invalid = ingredient && (!Number.isSafeInteger(id) || id <= 0 || !period)

  return (
    <div ref={focus} tabIndex={-1} className="max-w-3xl outline-none">
      <PageHeader title={t(ingredient ? 'investigation.title' : 'investigation.history')} />
      {invalid ? (
        <Card className="p-5">
          <p>{t('investigation.invalid')}</p>
          <CaseLinks />
        </Card>
      ) : settings.isPending ? (
        <Skeleton className="h-36" role="status" aria-label={t('common.loading')} />
      ) : settings.isError && !settings.data ? (
        <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />
      ) : ingredient && period ? (
        <ActiveCase key={`${scope}/${caseId(id, period)}`} id={id} period={period} scope={scope} source={source} />
      ) : (
        <History scope={scope} />
      )}
    </div>
  )
}

function CaseLinks({ evidence }: { evidence?: string }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-wrap gap-x-5">
      <Link className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-800 underline underline-offset-4" to={evidence ?? '/consumption'}>
        {t('investigation.evidence')}
      </Link>
      <Link className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-800 underline underline-offset-4" to="/investigate">
        {t('investigation.history')}
      </Link>
    </div>
  )
}

function History({ scope }: { scope: string }) {
  const { t } = useTranslation()
  const lang = useLang()
  const saved = readCases(scope)

  return (
    <>
      <p className="mb-4 text-sm text-muted">{t('investigation.local')}</p>
      <Card className="p-5">
        {saved.length ? (
          <ul className="divide-y divide-line">
            {saved.map((review) => (
              <li key={caseId(review.ingredient.id, review.period)}>
                <Link to={investigationLink(review.ingredient.id, review.period)} className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 hover:text-brand-700">
                  <span>
                    <span className="block font-semibold">{localized(review.ingredient.name, lang)}</span>
                    <span className="text-sm text-muted">{formatDate(review.period.from, lang)} – {formatDate(review.period.to, lang)}</span>
                  </span>
                  <Badge tone={review.completed ? 'success' : 'neutral'}>{t(review.completed ? 'investigation.complete' : 'investigation.inProgress')}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p>{t('investigation.noCases')}</p>
        )}
        <Link to="/consumption" className="mt-2 inline-flex min-h-11 items-center gap-2 font-semibold text-brand-800 underline underline-offset-4">
          {t('investigation.evidence')}
          <ChevronLeft className="size-4 ltr:rotate-180" aria-hidden />
        </Link>
      </Card>
    </>
  )
}

function ActiveCase({ id, period, scope, source }: { id: number; period: Period; scope: string; source: Source }) {
  const { t } = useTranslation()
  const query = useConsumptionDetail(id, period)
  const [saved, setSaved] = useState(() => readCases(scope).find((item) => caseId(item.ingredient.id, item.period) === caseId(id, period)))
  const evidence = `/consumption?${new URLSearchParams({
    ...period, days: String(investigationDays(period)), ingredient: String(id),
  })}`
  const detail = query.data
  const eligible = detail && canInvestigate(detail.summary)

  return (
    <div className="grid gap-4">
      {query.isPending ? (
        <Skeleton className="h-36" role="status" aria-label={t('common.loading')} />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : eligible ? (
        <CaseEvidence detail={detail} />
      ) : (
        <Card className="p-5"><p>{t('investigation.noEvidence')}</p></Card>
      )}

      {saved?.completed ? (
        <OutcomeCard review={saved} />
      ) : eligible ? (
        <Checklist detail={detail} source={source} scope={scope} saved={saved} onSave={setSaved} />
      ) : saved ? (
        <OutcomeCard review={saved} />
      ) : null}
      <CaseLinks evidence={evidence} />
    </div>
  )
}

function CaseEvidence({ detail }: { detail: ConsumptionDetail }) {
  const { t } = useTranslation()
  const lang = useLang()
  const { ingredient, period, summary } = detail

  return (
    <section aria-labelledby="case-evidence" className="rounded-[var(--radius-hero)] bg-brand-800 p-5 text-cream-50 sm:p-7">
      <h2 id="case-evidence" className="text-xl font-bold">{localized(ingredient.name, lang)}</h2>
      <p className="mt-1 text-sm text-cream-300">{formatDate(period.from, lang)} – {formatDate(period.to, lang)}</p>
      <p className="mt-3 flex flex-wrap items-baseline gap-2">
        <Qty value={summary.unexplained_qty} unit={ingredient.unit} className="text-3xl font-bold" />
        <span>{t('investigation.unexplained')}</span>
      </p>
      <p className="mt-1 text-sm text-cream-300">
        {t('investigation.value')} <Money value={summary.unexplained_cost} />
      </p>
      <p className="mt-2 text-sm text-cream-300">{t('investigation.hypothesis')}</p>
    </section>
  )
}

function Checklist({ detail, source, scope, saved, onSave }: { detail: ConsumptionDetail; source: Source; scope: string; saved?: Investigation; onSave: (review: Investigation) => void }) {
  const { t } = useTranslation()
  const [checked, setChecked] = useState<Check[]>(saved?.checked ?? [])
  const [outcome, setOutcome] = useState<Outcome | ''>(saved?.outcome ?? '')
  const [note, setNote] = useState(saved?.note ?? '')
  const [feedback, setFeedback] = useState<'saved' | 'saveError' | 'required'>()
  const next = checks.find((check) => !checked.includes(check))

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const button = (event.nativeEvent as SubmitEvent).submitter
    const completed = button?.getAttribute('value') === 'complete'
    if (completed && (!checked.length || !outcome)) {
      setFeedback('required')
      return
    }
    const review: Investigation = {
      ingredient: detail.ingredient, period: detail.period, source, checked,
      outcome: outcome || null, note: note.trim(), completed, updatedAt: new Date().toISOString(),
    }
    try {
      saveCase(scope, review)
      setFeedback('saved')
      onSave(review)
    } catch {
      setFeedback('saveError')
    }
  }

  return (
    <form onSubmit={submit} onChange={() => setFeedback(undefined)} className="grid gap-4">
      <Card className="p-5">
        <fieldset>
          <legend className="text-lg font-bold">{t('investigation.checklist')}</legend>
          <ol className="mt-3 grid gap-2">
            {checks.map((check) => (
              <li key={check}>
                <label className="flex min-h-14 cursor-pointer items-start gap-3 rounded-lg border border-line p-3 hover:bg-brand-50">
                  <input type="checkbox" checked={checked.includes(check)} className="mt-1 size-5 shrink-0 accent-brand-800"
                    onChange={(event) => {
                      const isChecked = event.currentTarget.checked
                      setChecked((current) => isChecked ? [...current, check] : current.filter((item) => item !== check))
                    }} />
                  <span>
                    <span className="flex flex-wrap items-center gap-2 font-semibold">
                      {t(`investigation.check.${check}`)}
                      {next === check && <Badge tone="brand">{t('investigation.next')}</Badge>}
                    </span>
                    <span className="mt-1 block text-sm text-muted">{t(`investigation.hint.${check}`)}</span>
                  </span>
                </label>
              </li>
            ))}
          </ol>
        </fieldset>
      </Card>
      <Card className="grid gap-4 p-5">
        <h2 className="text-lg font-bold">{t('investigation.result')}</h2>
        <Field id="case-outcome" label={t('investigation.finding')}>
          <Select id="case-outcome" value={outcome} onChange={(event) => setOutcome(event.target.value as Outcome | '')} className="min-h-11">
            <option value="">{t('investigation.choose')}</option>
            {outcomes.map((item) => <option value={item} key={item}>{t(`investigation.outcome.${item}`)}</option>)}
          </Select>
        </Field>
        <Field id="case-note" label={t('investigation.note')}>
          <Textarea id="case-note" value={note} maxLength={1000} onChange={(event) => setNote(event.target.value)} />
        </Field>
        <p className="text-sm text-muted">{t('investigation.local')}</p>
        {feedback && <p role={feedback === 'saved' ? 'status' : 'alert'} className={feedback !== 'saved' ? 'text-danger' : 'text-brand-800'}>{t(`investigation.${feedback}`)}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" value="complete" className="min-h-11">{t('investigation.finish')}</Button>
          <Button type="submit" value="draft" variant="secondary" className="min-h-11">{t('investigation.save')}</Button>
        </div>
      </Card>
    </form>
  )
}

function OutcomeCard({ review }: { review: Investigation }) {
  const { t } = useTranslation()
  const lang = useLang()
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (review.completed) title.current?.focus()
  }, [review.completed])
  const Icon = review.completed ? CheckCircle2 : ClipboardCheck
  return (
    <Card className="grid gap-2 p-5">
      <h2 ref={title} tabIndex={-1} className="flex items-center gap-2 text-lg font-bold text-brand-800">
        <Icon className="size-5" aria-hidden />
        {t(review.completed ? 'investigation.complete' : 'investigation.inProgress')}
      </h2>
      {review.outcome && <p className="font-semibold">{t(`investigation.outcome.${review.outcome}`)}</p>}
      {review.note && <p className="whitespace-pre-wrap break-words text-sm">{review.note}</p>}
      {review.checked.length > 0 && <ul className="list-disc ps-5 text-sm text-muted">
        {review.checked.map((check) => <li key={check}>{t(`investigation.check.${check}`)}</li>)}
      </ul>}
      <p className="text-sm text-muted">{formatDate(review.updatedAt, lang)} · {t('investigation.local')}</p>
      {review.source !== 'operational' && <span className="justify-self-start"><Badge>{t(review.source === 'unknown' ? 'journey.sourceUnknown' : `journey.${review.source}`)}</Badge></span>}
    </Card>
  )
}

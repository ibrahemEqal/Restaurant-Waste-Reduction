import { BookOpen, Bot, Info, Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { useKnowledge, useKnowledgeDoc } from '@/api/hooks/business'
import { Markdown } from '@/components/common/Markdown'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState } from '@/components/common/States'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { useLang } from '@/i18n'
import { formatDate, localized } from '@/lib/format'
import { cn } from '@/lib/utils'

/** The restaurant's own procedures, which the advisor cites as document sources (FE-6.5). */
export function KnowledgePage() {
  const { t } = useTranslation()
  const lang = useLang()
  const list = useKnowledge()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const docs = list.data?.items ?? []
  const selectedId = params.get('doc') ?? docs[0]?.id ?? null
  const doc = useKnowledgeDoc(selectedId)
  const needle = q.trim().toLowerCase()
  const shown = needle ? docs.filter((d) => [d.title.ar, d.title.en, d.summary.ar, d.summary.en, ...d.tags].some((s) => s.toLowerCase().includes(needle))) : docs
  const select = (id: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.set('doc', id)
        return next
      },
      { replace: true },
    )

  return (
    <>
      <PageHeader title={t('nav.knowledge')} description={t('knowledge.description')} />
      <div className="grid gap-6 lg:grid-cols-3 [&>*]:min-w-0">
        <div className="flex flex-col gap-3">
          <label className="relative">
            <span className="sr-only">{t('knowledge.search')}</span>
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('knowledge.search')} className="ps-9" />
          </label>
          {list.isPending ? (
            <Skeleton className="h-64 w-full" />
          ) : list.isError ? (
            <ErrorState error={list.error} onRetry={() => void list.refetch()} />
          ) : shown.length === 0 ? (
            <Card>
              <EmptyState message={t('knowledge.none')} />
            </Card>
          ) : (
            <ul className="flex flex-col gap-2">
              {shown.map((d) => (
                <li key={d.id}>
                  <button
                    type="button"
                    onClick={() => select(d.id)}
                    aria-current={d.id === selectedId ? 'true' : undefined}
                    className={cn(
                      'flex w-full flex-col gap-0.5 rounded-[var(--radius-card)] border p-3 text-start transition-colors',
                      d.id === selectedId ? 'border-brand-600 bg-brand-50' : 'border-line bg-surface hover:bg-cream-50',
                    )}
                  >
                    <span className="font-medium text-ink">{localized(d.title, lang)}</span>
                    <span className="text-xs text-muted">{localized(d.summary, lang)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <Card className="flex flex-col gap-4 p-5 lg:col-span-2">
          {!selectedId ? (
            <EmptyState message={t('knowledge.none')} />
          ) : doc.isPending ? (
            <Skeleton className="h-72 w-full" />
          ) : doc.isError ? (
            <ErrorState error={doc.error} onRetry={() => void doc.refetch()} />
          ) : (
            <article className="flex flex-col gap-4">
              <header className="flex flex-col gap-1 border-b border-line pb-3">
                <h2 className="flex items-center gap-2 text-xl font-bold text-ink">
                  <BookOpen className="size-5 text-brand-700" aria-hidden />
                  {localized(doc.data.title, lang)}
                </h2>
                <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  {t('knowledge.updated', { date: formatDate(doc.data.updated_at.slice(0, 10), lang, { day: 'numeric', month: 'short', year: 'numeric' }) })}
                  <Badge tone="warning">{t('knowledge.draft')}</Badge>
                </span>
              </header>
              <div className="flex flex-col gap-3 text-sm leading-relaxed text-ink">
                <Markdown text={localized(doc.data.body, lang)} />
              </div>
              <p className="flex gap-2 rounded-[var(--radius-control)] bg-cream-100 p-3 text-xs text-ink">
                <Info className="mt-0.5 size-3.5 shrink-0 text-cream-600" aria-hidden />
                {t('knowledge.reviewNote')}
              </p>
              <Link to="/advisor" className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-brand-700 underline-offset-2 hover:underline">
                <Bot className="size-4" aria-hidden />
                {t('knowledge.askAdvisor')}
              </Link>
            </article>
          )}
        </Card>
      </div>
    </>
  )
}

import { Bot, Plus, Send, ShieldCheck, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiClientError } from '@/api/client'
import { useAdvisorChat, useAdvisorSuggestions } from '@/api/hooks/advisor'
import type { AdvisorResponse } from '@/api/types'
import { Markdown } from '@/components/common/Markdown'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Textarea } from '@/components/ui/field'
import { useLang } from '@/i18n'
import { cn } from '@/lib/utils'
import { DataBlock } from './DataBlock'
import { SourceChips } from './SourceChips'

type Message = { id: number; role: 'user'; text: string } | { id: number; role: 'assistant'; reply: AdvisorResponse } | { id: number; role: 'error'; text: string }

function QuestionChips({ questions, onPick, disabled }: { questions: string[]; onPick: (q: string) => void; disabled: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {questions.map((q) => (
        <button
          key={q}
          type="button"
          disabled={disabled}
          onClick={() => onPick(q)}
          className="rounded-full border border-brand-100 bg-surface px-3 py-1.5 text-start text-sm text-brand-800 transition-colors hover:border-brand-600 hover:bg-brand-50 disabled:opacity-50"
        >
          {q}
        </button>
      ))}
    </div>
  )
}

export function AdvisorPage() {
  const { t } = useTranslation()
  const lang = useLang()
  const chat = useAdvisorChat()
  const starters = useAdvisorSuggestions(lang)
  const [messages, setMessages] = useState<Message[]>([])
  const [conversationId, setConversationId] = useState<number | undefined>()
  const [draft, setDraft] = useState('')
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, chat.isPending])

  const ask = (text: string) => {
    const message = text.trim()
    if (!message || chat.isPending) return
    setDraft('')
    setMessages((m) => [...m, { id: m.length, role: 'user', text: message }])
    chat.mutate(
      { message, lang, conversation_id: conversationId },
      {
        onSuccess: (reply) => {
          setConversationId(reply.conversation_id)
          setMessages((m) => [...m, { id: m.length, role: 'assistant', reply }])
        },
        onError: (error) => {
          const text = error instanceof ApiClientError ? error.userMessage(lang) : t('common.error')
          setMessages((m) => [...m, { id: m.length, role: 'error', text }])
        },
      },
    )
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    ask(draft)
  }

  const reset = () => {
    setMessages([])
    setConversationId(undefined)
    chat.reset()
  }

  const last = messages.at(-1)
  const followUps = last?.role === 'assistant' ? last.reply.suggested_questions : []

  return (
    <div className="flex min-h-[calc(100dvh-8rem)] flex-col">
      <PageHeader
        title={t('nav.advisor')}
        description={t('advisor.description')}
        actions={
          messages.length > 0 && (
            <Button variant="secondary" size="sm" onClick={reset} disabled={chat.isPending}>
              <Plus className="size-4" aria-hidden />
              {t('advisor.newChat')}
            </Button>
          )
        }
      />

      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4">
        {messages.length === 0 && (
          <Card className="flex flex-col gap-4 p-6">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-full bg-brand-800 text-cream-500">
                <Sparkles className="size-5" aria-hidden />
              </span>
              <h2 className="font-semibold text-ink">{t('advisor.starters')}</h2>
            </div>
            <QuestionChips questions={starters.data?.questions ?? []} onPick={ask} disabled={chat.isPending} />
          </Card>
        )}

        <ol className="flex flex-col gap-4" aria-live="polite">
          {messages.map((m) =>
            m.role === 'user' ? (
              <li key={m.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-ee-sm bg-brand-800 px-4 py-2.5 text-cream-50">
                  <span className="sr-only">{t('advisor.you')}: </span>
                  {m.text}
                </div>
              </li>
            ) : m.role === 'error' ? (
              <li key={m.id} role="alert" className="rounded-[var(--radius-control)] border border-danger/30 bg-danger/5 p-3 text-sm text-danger">
                {m.text}
              </li>
            ) : (
              <li key={m.id} className="flex gap-2">
                <span className="mt-1 grid size-8 shrink-0 place-items-center rounded-full bg-cream-100 text-brand-800">
                  <Bot className="size-4" aria-hidden />
                </span>
                <div className="min-w-0 max-w-[92%] flex-1 rounded-2xl rounded-ss-sm border border-line bg-surface px-4 py-3 text-sm text-ink shadow-[var(--shadow-soft)]">
                  <span className="sr-only">{t('advisor.assistant')}: </span>
                  <Markdown text={m.reply.answer} />
                  {m.reply.data && <DataBlock data={m.reply.data} />}
                  <SourceChips sources={m.reply.sources} />
                </div>
              </li>
            ),
          )}
          {chat.isPending && (
            <li className="flex items-center gap-2 text-sm text-muted">
              <span className="grid size-8 place-items-center rounded-full bg-cream-100 text-brand-800">
                <Bot className="size-4 animate-pulse" aria-hidden />
              </span>
              {t('advisor.thinking')}
            </li>
          )}
        </ol>

        {followUps.length > 0 && !chat.isPending && (
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-muted">{t('advisor.followUps')}</span>
            <QuestionChips questions={followUps} onPick={ask} disabled={chat.isPending} />
          </div>
        )}
        <div ref={endRef} />

        <form onSubmit={submit} className="sticky bottom-0 mt-auto flex flex-col gap-2 bg-cream-50/95 pb-2 pt-3 backdrop-blur">
          <div className="flex items-end gap-2">
            <Textarea
              aria-label={t('advisor.placeholder')}
              placeholder={t('advisor.placeholder')}
              value={draft}
              rows={1}
              maxLength={500}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  ask(draft)
                }
              }}
              className="min-h-11 resize-none"
            />
            <Button type="submit" size="icon" className={cn('size-11 shrink-0')} disabled={!draft.trim() || chat.isPending} aria-label={t('advisor.send')}>
              <Send className="size-4 rtl:-scale-x-100" aria-hidden />
            </Button>
          </div>
          <p className="flex items-center gap-1.5 text-xs text-muted">
            <ShieldCheck className="size-3.5 shrink-0" aria-hidden />
            {t('advisor.honest')}
          </p>
        </form>
      </div>
    </div>
  )
}

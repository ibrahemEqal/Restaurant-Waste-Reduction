import { Info } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useBenchmarks } from '@/api/hooks/business'
import type { Benchmark } from '@/api/proposed'
import { PageHeader } from '@/components/common/PageHeader'
import { PeriodPicker } from '@/components/common/PeriodPicker'
import { EmptyState, ErrorState } from '@/components/common/States'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useLang, type Lang } from '@/i18n'
import { formatMoney, formatPct, localized } from '@/lib/format'
import { usePeriod } from '@/lib/period'

const POSITION_TONE = { better: 'success', within: 'info', worse: 'danger' } as const

const fmt = (b: Benchmark, v: number, lang: Lang) => (b.unit === 'pct' ? formatPct(v, lang) : formatMoney(v, lang))

/** Our numbers against a reference range for similar restaurants (FE-6.6). */
export function BenchmarksPage() {
  const { t } = useTranslation()
  const lang = useLang()
  const { preset, period, setPreset } = usePeriod()
  const data = useBenchmarks(period)
  const d = data.data

  return (
    <>
      <PageHeader title={t('nav.benchmarks')} description={t('benchmarks.description')} actions={<PeriodPicker value={preset} onChange={setPreset} />} />
      {d && (
        <p className="mb-4 text-sm text-muted">
          {t('benchmarks.segment')} <span className="font-medium text-ink">{localized(d.segment, lang)}</span>
        </p>
      )}
      {data.isPending ? (
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-40 w-full" />
          ))}
        </div>
      ) : data.isError ? (
        <ErrorState error={data.error} onRetry={() => void data.refetch()} />
      ) : !d?.items.length ? (
        <Card>
          <EmptyState />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {d.items.map((b) => (
            <BenchmarkCard key={b.metric} b={b} lang={lang} />
          ))}
        </div>
      )}
      {d?.items.some((b) => !b.cited) && (
        <p className="mt-5 flex gap-2 rounded-[var(--radius-control)] bg-cream-100 p-3 text-xs text-ink">
          <Info className="mt-0.5 size-3.5 shrink-0 text-cream-600" aria-hidden />
          {t('benchmarks.uncitedNote')}
        </p>
      )}
    </>
  )
}

function BenchmarkCard({ b, lang }: { b: Benchmark; lang: Lang }) {
  const { t } = useTranslation()
  // Scale from 0 to a little past the larger of our value and the range's top.
  const max = Math.max(b.range_high * 1.5, b.ours * 1.15, 0.0001)
  const at = (v: number) => `${Math.min((v / max) * 100, 100)}%`

  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold text-ink">{t(`benchmarks.metric.${b.metric}`)}</h2>
          <p className="text-xs text-muted">{t(b.better === 'lower' ? 'benchmarks.lowerBetter' : 'benchmarks.higherBetter')}</p>
        </div>
        <Badge tone={POSITION_TONE[b.position]}>{t(`benchmarks.position.${b.position}`)}</Badge>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="tabular text-3xl font-bold text-ink">{fmt(b, b.ours, lang)}</span>
        <span className="text-sm text-muted">
          {t('benchmarks.range', { low: fmt(b, b.range_low, lang), high: fmt(b, b.range_high, lang) })}
        </span>
      </div>
      <div className="relative h-3 rounded-full bg-cream-100" role="img" aria-label={t('benchmarks.barLabel', { ours: fmt(b, b.ours, lang), low: fmt(b, b.range_low, lang), high: fmt(b, b.range_high, lang) })}>
        <div className="absolute inset-y-0 rounded-full bg-info/25" style={{ insetInlineStart: at(b.range_low), inlineSize: `calc(${at(b.range_high)} - ${at(b.range_low)})` }} />
        <div className="absolute -top-1 h-5 w-1 -translate-x-1/2 rounded-full bg-brand-800 rtl:translate-x-1/2" style={{ insetInlineStart: at(b.ours) }} />
      </div>
      <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
        {localized(b.source, lang)}
        {!b.cited && <Badge tone="warning">{t('benchmarks.uncited')}</Badge>}
      </p>
    </Card>
  )
}

import { ArrowLeft, ArrowRight, Download, Trash2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ApiClientError } from '@/api/client'
import { useClearSeed, useImportCsv } from '@/api/hooks/catalog'
import { useSettings } from '@/api/hooks/meta'
import type { ImportKind, ImportResult } from '@/api/types'
import { PageHeader } from '@/components/common/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Field, Select } from '@/components/ui/field'
import { useLang } from '@/i18n'
import { formatNumber, localized } from '@/lib/format'
import { IMPORT_KINDS, importTemplate } from '@/lib/importTemplates'

function downloadTemplate(kind: ImportKind) {
  const url = URL.createObjectURL(new Blob(['﻿', importTemplate(kind)], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${kind}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

/** Upload real data per kind and clear the demo data (FE-5.4, contract §13). */
export function ImportPage() {
  const { t } = useTranslation()
  const lang = useLang()
  const settings = useSettings()
  const upload = useImportCsv()
  const clear = useClearSeed()
  const fileRef = useRef<HTMLInputElement>(null)
  const [kind, setKind] = useState<ImportKind>('ingredients')
  const [file, setFile] = useState<File | null>(null)
  const [partial, setPartial] = useState(false)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const [cleared, setCleared] = useState<Record<string, number> | null>(null)
  const Back = lang === 'ar' ? ArrowRight : ArrowLeft
  const hasSeed = settings.data?.data_sources.seed ?? true

  const submit = async () => {
    if (!file) return
    setResult(null)
    const r = await upload.mutateAsync({ kind, file, partial })
    setResult(r)
    if (r.committed) {
      setFile(null)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <>
      <Link to="/settings" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <Back className="size-4" aria-hidden />
        {t('nav.settings')}
      </Link>
      <PageHeader title={t('import.title')} description={t('import.description')} />
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr] [&>*]:min-w-0">
        <Card>
          <CardHeader>
            <CardTitle>{t('import.upload')}</CardTitle>
            <p className="text-sm text-muted">{t('import.order')}</p>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Field id="kind" label={t('import.kind')}>
              <Select
                id="kind"
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value as ImportKind)
                  setResult(null)
                }}
              >
                {IMPORT_KINDS.map((k, i) => (
                  <option key={k} value={k}>
                    {i + 1}. {t(`import.kinds.${k}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] bg-cream-100 px-3 py-2 text-xs">
              <span className="text-muted">{t('import.columns')}:</span>
              <code dir="ltr" className="break-all text-ink">
                {importTemplate(kind).split(/\r?\n/)[0]}
              </code>
              <Button variant="ghost" size="sm" className="ms-auto" onClick={() => downloadTemplate(kind)}>
                <Download className="size-4" aria-hidden />
                {t('import.template')}
              </Button>
            </div>
            <Field id="file" label={t('import.file')}>
              <input
                ref={fileRef}
                id="file"
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null)
                  setResult(null)
                }}
                className="w-full min-w-0 text-sm file:me-3 file:rounded-[var(--radius-control)] file:border file:border-line file:bg-surface file:px-3 file:py-2 file:text-sm"
              />
            </Field>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={partial} onChange={(e) => setPartial(e.target.checked)} className="mt-0.5 size-4 accent-brand-800" />
              <span>
                {t('import.partial')}
                <span className="block text-xs text-muted">{t('import.partialHint')}</span>
              </span>
            </label>
            {upload.isError && (
              <p role="alert" className="text-sm text-danger">
                {upload.error instanceof ApiClientError ? upload.error.userMessage(lang) : t('common.error')}
              </p>
            )}
            <div className="flex justify-end">
              <Button onClick={() => void submit().catch(() => undefined)} disabled={!file || upload.isPending}>
                <Upload className="size-4" aria-hidden />
                {upload.isPending ? t('import.uploading') : t('import.submit')}
              </Button>
            </div>

            {result && (
              <section aria-live="polite" className="flex flex-col gap-3 border-t border-line pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={result.committed ? (result.errors.length ? 'warning' : 'success') : 'danger'}>
                    {result.committed ? t('import.committed') : t('import.notCommitted')}
                  </Badge>
                  <span className="text-sm">
                    {t('import.counts', { inserted: formatNumber(result.inserted, lang, 0), skipped: formatNumber(result.skipped, lang, 0) })}
                  </span>
                </div>
                {!result.committed && <p className="text-sm text-muted">{t('import.fixAndRetry')}</p>}
                {result.errors.length > 0 && (
                  <div className="max-h-72 overflow-auto rounded-[var(--radius-control)] border border-line">
                    <table className="w-full text-sm">
                      <caption className="sr-only">{t('import.errors')}</caption>
                      <thead className="sticky top-0 bg-cream-100 text-xs text-muted">
                        <tr>
                          <th scope="col" className="px-3 py-2 text-start font-medium">{t('import.row')}</th>
                          <th scope="col" className="px-3 py-2 text-start font-medium">{t('import.column')}</th>
                          <th scope="col" className="px-3 py-2 text-start font-medium">{t('import.problem')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.errors.map((e, i) => (
                          <tr key={i} className="border-t border-line/60">
                            <td className="tabular px-3 py-1.5">{e.row}</td>
                            <td className="px-3 py-1.5" dir="ltr">
                              <code>{e.column ?? '—'}</code>
                            </td>
                            <td className="px-3 py-1.5">{localized(e.message, lang)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}
          </CardContent>
        </Card>

        <Card className="h-fit border-danger/30">
          <CardHeader>
            <CardTitle>{t('import.clearTitle')}</CardTitle>
            <p className="text-sm text-muted">{t('import.clearBody')}</p>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {cleared && (
              <p role="status" className="text-sm text-success">
                {t('import.cleared', { sales: cleared.sales ?? 0, waste: cleared.waste_entries ?? 0, batches: cleared.inventory_batches ?? 0 })}
              </p>
            )}
            <Button variant="danger" onClick={() => setConfirmClear(true)} disabled={!hasSeed || clear.isPending}>
              <Trash2 className="size-4" aria-hidden />
              {t('import.clear')}
            </Button>
            {!hasSeed && <p className="text-xs text-muted">{t('import.noSeed')}</p>}
          </CardContent>
        </Card>
      </div>

      <Dialog open={confirmClear} onClose={() => setConfirmClear(false)} title={t('import.clearTitle')}>
        <p className="text-sm">{t('import.clearConfirm')}</p>
        {clear.isError && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {clear.error instanceof ApiClientError ? clear.error.userMessage(lang) : t('common.error')}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmClear(false)}>
            {t('form.cancel')}
          </Button>
          <Button
            variant="danger"
            disabled={clear.isPending}
            onClick={() =>
              void clear.mutateAsync().then((r) => {
                setCleared(r.deleted)
                setConfirmClear(false)
              }, () => undefined)
            }
          >
            {t('import.clearYes')}
          </Button>
        </div>
      </Dialog>
    </>
  )
}

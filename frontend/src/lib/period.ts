import { useSearchParams } from 'react-router'
import { useSettings } from '@/api/hooks/meta'
import type { Period } from '@/api/types'

/** Period presets in days. Every preset ends yesterday, the last complete day (contract default). */
export const PERIOD_PRESETS = [7, 30, 90] as const
export type PeriodPreset = (typeof PERIOD_PRESETS)[number]
const DEFAULT_PRESET: PeriodPreset = 30

const pad = (n: number) => String(n).padStart(2, '0')

export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function shiftDays(iso: string, n: number): string {
  const [y = 1970, m = 1, d = 1] = iso.split('-').map(Number)
  return isoDate(new Date(y, m - 1, d + n))
}

export function today(): string {
  return isoDate(new Date())
}

export function presetPeriod(days: PeriodPreset, end = shiftDays(today(), -1)): Period {
  return { from: shiftDays(end, -(days - 1)), to: end }
}

/** End at the restaurant's last completed day when the server date is known. */
export function usePresetPeriod(days: PeriodPreset): Period {
  const { data } = useSettings()
  return presetPeriod(days, data?.today ? shiftDays(data.today, -1) : undefined)
}

/** The page's period, kept in the URL (`?days=7`) so it survives reloads and is shared across pages. */
export function usePeriod() {
  const [params, setParams] = useSearchParams()
  const raw = Number(params.get('days'))
  const preset: PeriodPreset = (PERIOD_PRESETS as readonly number[]).includes(raw) ? (raw as PeriodPreset) : DEFAULT_PRESET
  const setPreset = (days: PeriodPreset) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (days === DEFAULT_PRESET) next.delete('days')
        else next.set('days', String(days))
        return next
      },
      { replace: true },
    )
  return { preset, period: usePresetPeriod(preset), setPreset }
}

/** Value for <input type="datetime-local">: "2026-12-07T13:20". */
export function localDateTimeValue(d = new Date()): string {
  return `${isoDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** "2026-12-07T13:20" (local) → "2026-12-07T13:20:00+02:00" (contract timestamp with offset). */
export function toOffsetTimestamp(local: string): string {
  const offset = -new Date(local).getTimezoneOffset()
  const sign = offset >= 0 ? '+' : '-'
  const abs = Math.abs(offset)
  return `${local}:00${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
}

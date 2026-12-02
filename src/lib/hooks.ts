import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { getDb } from './db'
import { getSettings, sortTx } from './repo'
import type { ResolvedTheme, Settings, Theme, Transaction } from './types'
import { DEFAULT_CATEGORIES } from './types'

export function useSettings(): Settings | undefined {
  return useLiveQuery(() => getSettings(), [])
}

export function useTransactions(): Transaction[] | undefined {
  return useLiveQuery(async () => sortTx(await getDb().transactions.toArray()), [])
}

export function allCategories(s: Settings | undefined): string[] {
  return [...DEFAULT_CATEGORIES, ...(s?.customCategories ?? [])]
}

const pad = (n: number) => String(n).padStart(2, '0')

/** epoch ms -> value for <input type="datetime-local"> (local time) */
export function toLocalInput(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function fromLocalInput(v: string): number {
  if (!v) return NaN
  const t = new Date(v).getTime()
  return isNaN(t) ? NaN : t
}

export function toDateInput(ts: number): string {
  return toLocalInput(ts).slice(0, 10)
}

export function fromDateInput(v: string, end = false): number | undefined {
  if (!v) return undefined
  const [y, m, d] = v.split('-').map(Number)
  const dt = end ? new Date(y, m - 1, d, 23, 59, 59, 999) : new Date(y, m - 1, d)
  return dt.getTime()
}

export function fmtDateTime(ts: number): string {
  return new Date(ts).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export function fmtTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}

export function fmtDayHeading(ts: number): string {
  const d = new Date(ts)
  const today = new Date()
  const y = new Date()
  y.setDate(y.getDate() - 1)
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString()
  if (same(d, today)) return 'Today'
  if (same(d, y)) return 'Yesterday'
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

export function fmtShortDate(ts: number): string {
  return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

/** Save a file: Web Share sheet on iPhone where available, download otherwise. */
export async function saveFile(name: string, content: string, mime: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const blob = new Blob([content], { type: mime })
  try {
    const file = new File([blob], name, { type: mime })
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
    const isTouch = matchMedia('(pointer: coarse)').matches
    if (isTouch && nav.share && nav.canShare?.({ files: [file] })) {
      await nav.share({ files: [file], title: name })
      return 'shared'
    }
  } catch (e) {
    if ((e as DOMException)?.name === 'AbortError') return 'cancelled'
    // NotAllowedError etc. -> fall back to download
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'downloaded'
}

export function errorMessage(e: unknown): string {
  if (e instanceof Error) {
    if (e.name === 'QuotaExceededError' || /quota/i.test(e.message)) return 'Your device storage is full. Free up space and try again.'
    if (e.name === 'LedgerError') return e.message
    if (/Dexie|IndexedDB|DatabaseClosed|InvalidState/i.test(e.name + e.message))
      return 'Could not access local storage. Close and reopen the app. Your saved data is not affected.'
    return e.message
  }
  return String(e)
}

const darkQuery = () => (typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null)

/** The theme actually shown: 'auto' becomes forest (dark) or light per the phone setting. */
export function useResolvedTheme(theme: Theme | undefined): ResolvedTheme {
  const [dark, setDark] = useState(() => darkQuery()?.matches ?? true)
  useEffect(() => {
    const q = darkQuery()
    if (!q) return
    const on = (e: MediaQueryListEvent) => setDark(e.matches)
    q.addEventListener('change', on)
    return () => q.removeEventListener('change', on)
  }, [])
  const t = theme ?? 'auto'
  return t === 'auto' ? (dark ? 'forest' : 'light') : t
}

/**
 * Activate a downloaded app update and reload. Tells the waiting service worker
 * to take over, reloads as soon as it controls the page, and reloads anyway after
 * a short timeout (iOS doesn't always deliver the events). App data lives in
 * IndexedDB and is not touched.
 */
export async function applyAppUpdate(reg?: ServiceWorkerRegistration): Promise<void> {
  let done = false
  const reload = () => {
    if (done) return
    done = true
    window.location.reload()
  }
  try {
    const r = reg ?? (await navigator.serviceWorker?.getRegistration())
    navigator.serviceWorker?.addEventListener('controllerchange', reload)
    const waiting = r?.waiting
    if (waiting) {
      waiting.addEventListener('statechange', () => waiting.state === 'activated' && reload())
      waiting.postMessage({ type: 'SKIP_WAITING' })
    }
  } catch {
    /* fall through to reload */
  }
  setTimeout(reload, 2500)
}

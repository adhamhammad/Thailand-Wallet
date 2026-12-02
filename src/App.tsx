import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { applyAppUpdate, useResolvedTheme, useSettings, useTransactions } from './lib/hooks'
import { setHomeCurrency } from './lib/money'
import type { Transaction } from './lib/types'
import { Home } from './screens/Home'
import { Transactions } from './screens/Transactions'
import { Settings } from './screens/Settings'
import { Onboarding } from './screens/Onboarding'
import { kindOf, TxFormSheet, type FormKind } from './forms/TxForms'
import { TxDetailSheet } from './components/TxViews'
import { Button, cx, useToast } from './components/ui'
import { IconChart, IconHome, IconList, IconPlus, IconSettings } from './components/icons'

const Analytics = lazy(() => import('./screens/Analytics').then((m) => ({ default: m.Analytics })))

type Tab = 'home' | 'transactions' | 'analytics' | 'settings'
const THEME_COLOR = { forest: '#0b0d0c', midnight: '#000000', light: '#f3f5f3' } as const

export default function App() {
  const settings = useSettings()
  const txs = useTransactions()
  const toast = useToast()
  const [tab, setTabState] = useState<Tab>(() => (sessionStorage.getItem('tw-tab') as Tab) || 'home')
  const [form, setForm] = useState<{ kind: FormKind; editing?: Transaction } | null>(null)
  const [detailId, setDetailId] = useState<string | null>(null)
  const regRef = useRef<ServiceWorkerRegistration | undefined>(undefined)

  const [updating, setUpdating] = useState(false)
  const {
    needRefresh: [needRefresh],
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      regRef.current = reg
      if (reg) setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000)
    },
  })

  const setTab = (t: Tab) => {
    setTabState(t)
    sessionStorage.setItem('tw-tab', t)
    window.scrollTo({ top: 0 })
  }

  // After onboarding or restoring a backup, always land on Home
  useEffect(() => {
    if (settings && !settings.onboarded) {
      setTabState('home')
      sessionStorage.setItem('tw-tab', 'home')
    }
  }, [settings])

  // Theme ('auto' follows the phone's light/dark appearance)
  const theme = useResolvedTheme(settings?.theme)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('tw-theme', settings?.theme ?? 'auto')
    } catch {
      /* ignore */
    }
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme])
  }, [theme, settings?.theme])

  // Check for app updates when returning to the app
  useEffect(() => {
    const onVis = () => document.visibilityState === 'visible' && regRef.current?.update().catch(() => {})
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  const checkUpdate = useCallback(async () => {
    if (!navigator.onLine) return toast('You are offline – connect to check for updates', 'error')
    try {
      await regRef.current?.update()
      setTimeout(() => {
        if (!regRef.current?.waiting) toast(`You're on the latest version (${__APP_VERSION__})`)
      }, 1200)
    } catch {
      toast('Could not check for updates right now', 'error')
    }
  }, [toast])

  const open = useCallback((kind: FormKind) => setForm({ kind }), [])
  const openTx = useCallback((t: Transaction) => setDetailId(t.id), [])

  // Must run before children render so every label/format uses the right currency
  if (settings) setHomeCurrency(settings.homeCurrency)

  if (!settings || !txs) {
    return <div className="flex min-h-[100dvh] items-center justify-center text-muted">Loading…</div>
  }
  if (!settings.onboarded) return <Onboarding />

  const detail = detailId ? txs.find((t) => t.id === detailId) ?? null : null

  return (
    <div className="pt-safe pb-nav mx-auto min-h-[100dvh] max-w-lg">
      {needRefresh && (
        <div className="mx-4 mb-3 flex items-center gap-3 rounded-2xl border border-accent/30 bg-accent-soft px-4 py-3 text-[14px]">
          <span className="flex-1">A new version is ready. Your data stays safe on this device.</span>
          <Button
            className="min-h-[40px] px-4 text-[14px]"
            disabled={updating}
            onClick={() => {
              setUpdating(true)
              applyAppUpdate(regRef.current)
            }}
          >
            {updating ? 'Updating…' : 'Update'}
          </Button>
        </div>
      )}

      {tab === 'home' && <Home settings={settings} txs={txs} open={open} openTx={openTx} goTo={setTab} />}
      {tab === 'transactions' && <Transactions settings={settings} txs={txs} openTx={openTx} />}
      {tab === 'analytics' && (
        <Suspense fallback={<div className="p-10 text-center text-muted">Loading charts…</div>}>
          <Analytics settings={settings} txs={txs} />
        </Suspense>
      )}
      {tab === 'settings' && <Settings settings={settings} txs={txs} open={open} checkUpdate={checkUpdate} />}

      {/* Floating add button on non-home tabs for quick entry */}
      {(tab === 'transactions' || tab === 'analytics') && (
        <button
          type="button"
          aria-label="Add expense"
          onClick={() => open('expense')}
          className="press fixed right-5 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-accent text-accent-ink shadow-[0_10px_30px_-8px_rgba(70,185,127,0.7)]"
          style={{ bottom: 'calc(env(safe-area-inset-bottom) + 84px)' }}
        >
          <IconPlus size={26} />
        </button>
      )}

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-[color-mix(in_srgb,var(--bg)_82%,transparent)] backdrop-blur-xl" aria-label="Main">
        <div className="mx-auto flex max-w-lg">
          {(
            [
              ['home', 'Home', IconHome],
              ['transactions', 'Transactions', IconList],
              ['analytics', 'Analytics', IconChart],
              ['settings', 'Settings', IconSettings],
            ] as const
          ).map(([k, label, Icon]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              aria-current={tab === k ? 'page' : undefined}
              className={cx('press flex min-h-[62px] flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium', tab === k ? 'text-accent' : 'text-faint')}
            >
              <Icon size={24} strokeWidth={tab === k ? 2.1 : 1.7} />
              {label}
            </button>
          ))}
        </div>
      </nav>

      <TxFormSheet kind={form?.kind ?? null} editing={form?.editing} settings={settings} txs={txs}
        onClose={() => {
          if (form?.editing) setDetailId(null)
          setForm(null)
        }}
      />
      <TxDetailSheet
        t={form ? null : detail}
        onClose={() => setDetailId(null)}
        onEdit={(t) => {
          setForm({ kind: kindOf(t), editing: t })
        }}
      />
    </div>
  )
}

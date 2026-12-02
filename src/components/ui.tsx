import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { IconCheck, IconClose, IconWarn } from './icons'
import { DEFAULT_CATEGORIES } from '../lib/types'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

// ------------------------------------------------------------------ Card
export function Card({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  const C = onClick ? 'button' : 'div'
  return (
    <C
      onClick={onClick}
      className={cx('rounded-3xl border border-line bg-surface text-left', onClick && 'press w-full', className)}
    >
      {children}
    </C>
  )
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2.5 mt-7 flex items-center justify-between px-1">
      <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{children}</h2>
      {action}
    </div>
  )
}

// ------------------------------------------------------------------ Button
type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export function Button({
  children,
  variant = 'primary',
  className,
  ...p
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant }) {
  const v: Record<BtnVariant, string> = {
    primary: 'bg-accent text-accent-ink font-semibold disabled:opacity-40',
    secondary: 'bg-surface-3 text-text font-medium border border-line disabled:opacity-40',
    ghost: 'text-muted font-medium',
    danger: 'bg-danger-soft text-danger font-semibold border border-danger/20',
  }
  return (
    <button
      type="button"
      className={cx('press flex min-h-[52px] items-center justify-center gap-2 rounded-2xl px-5 text-[16px]', v[variant], className)}
      {...p}
    >
      {children}
    </button>
  )
}

// ------------------------------------------------------------------ Sheet
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  children: ReactNode
  footer?: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}>
      <div className="animate-fade absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} />
      <div className="animate-sheet relative mx-auto flex max-h-[94dvh] w-full max-w-lg flex-col rounded-t-[28px] border-t border-line-strong bg-surface">
        <div className="flex items-center justify-between px-5 pb-2 pt-4">
          <h2 className="text-[19px] font-semibold tracking-tight">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="press -mr-2 flex h-11 w-11 items-center justify-center rounded-full bg-surface-3 text-muted"
          >
            <IconClose size={20} />
          </button>
        </div>
        <div className="hide-scrollbar flex-1 overflow-y-auto overscroll-contain px-5 pb-4">{children}</div>
        {footer && <div className="border-t border-line px-5 pb-[max(env(safe-area-inset-bottom),16px)] pt-3">{footer}</div>}
        {!footer && <div className="pb-[max(env(safe-area-inset-bottom),12px)]" />}
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ Inputs
export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode }) {
  return (
    <label className="mt-4 block">
      <span className="mb-1.5 block text-[13px] font-medium text-muted">{label}</span>
      {children}
      {error ? <span className="mt-1.5 block text-[13px] text-danger">{error}</span> : hint ? <span className="mt-1.5 block text-[13px] text-faint">{hint}</span> : null}
    </label>
  )
}

export const inputCls =
  'w-full min-h-[50px] rounded-2xl border border-line bg-surface-2 px-4 text-[16px] text-text placeholder:text-faint outline-none focus:border-accent/60 focus:bg-surface-3 transition-colors'

export function TextInput(p: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cx(inputCls, p.className)} />
}

export function NumberInput({
  value,
  onChange,
  prefix,
  suffix,
  className,
  ...p
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & {
  value: string
  onChange: (v: string) => void
  prefix?: string
  suffix?: string
}) {
  return (
    <div className={cx('flex items-center rounded-2xl border border-line bg-surface-2 px-4 focus-within:border-accent/60 focus-within:bg-surface-3 transition-colors', className)}>
      {prefix && <span className="mr-1.5 text-muted">{prefix}</span>}
      <input
        {...p}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        enterKeyHint="done"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ''))}
        className="num min-h-[50px] w-full min-w-0 bg-transparent text-[16px] text-text outline-none placeholder:text-faint"
      />
      {suffix && <span className="ml-2 whitespace-nowrap text-[14px] text-muted">{suffix}</span>}
    </div>
  )
}

/** The big hero amount input used at the top of entry forms. */
export function BigAmount({
  value,
  onChange,
  symbol,
  autoFocus,
  label,
}: {
  value: string
  onChange: (v: string) => void
  symbol: string
  autoFocus?: boolean
  label: string
}) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <div className="mt-1 rounded-3xl border border-line bg-surface-2 px-5 pb-4 pt-3" onClick={() => ref.current?.focus()}>
      <div className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">{label}</div>
      <div className="mt-1 flex items-baseline gap-1">
        <span className="text-[34px] font-light text-muted">{symbol}</span>
        <input
          ref={ref}
          autoFocus={autoFocus}
          aria-label={label}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          placeholder="0"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ''))}
          className="num w-full min-w-0 bg-transparent text-[44px] font-semibold tracking-tight text-text outline-none placeholder:text-faint"
        />
      </div>
    </div>
  )
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode }[]
}) {
  return (
    <div className="flex rounded-2xl border border-line bg-surface-2 p-1" role="radiogroup">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'press flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl px-2 text-[15px] font-medium',
            value === o.value ? 'bg-surface-3 text-text shadow-[0_1px_0_rgba(255,255,255,0.06)_inset] ring-1 ring-line-strong' : 'text-muted',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ------------------------------------------------------------------ Categories
const CAT_EMOJI: Record<string, string> = {
  Food: '🍜',
  Nightlife: '🍸',
  Shopping: '🛍️',
  Transport: '🛺',
  Accommodation: '🏨',
  Activities: '🏝️',
  Groceries: '🛒',
  Other: '📦',
}

export const catEmoji = (c?: string) => (c ? CAT_EMOJI[c] ?? '🏷️' : '•')

/** Category colours follow the entity in a fixed order – never their rank. */
export function catColor(c?: string): string {
  const i = DEFAULT_CATEGORIES.indexOf((c ?? 'Other') as (typeof DEFAULT_CATEGORIES)[number])
  return i >= 0 ? `var(--series-${i + 1})` : 'var(--muted)'
}

// ------------------------------------------------------------------ Toasts
type Toast = { id: number; msg: string; kind: 'ok' | 'error' }
const ToastCtx = createContext<(msg: string, kind?: Toast['kind']) => void>(() => {})
export const useToast = () => useContext(ToastCtx)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const show = useCallback((msg: string, kind: Toast['kind'] = 'ok') => {
    const id = Date.now() + Math.random()
    setToasts([{ id, msg, kind }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 5000 : 2400)
  }, [])
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[70] flex flex-col items-center gap-2 px-4 pt-[max(env(safe-area-inset-top),12px)]" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.kind === 'error' ? 'alert' : 'status'}
            className={cx(
              'animate-toast pointer-events-auto flex max-w-md items-start gap-2.5 rounded-2xl border px-4 py-3 text-[15px] shadow-2xl backdrop-blur-xl',
              t.kind === 'error' ? 'border-danger/30 bg-[#2a1413]/95 text-[#ffd9d6]' : 'border-line-strong bg-surface-3/95 text-text',
            )}
          >
            <span className={cx('mt-0.5 shrink-0', t.kind === 'error' ? 'text-danger' : 'text-accent')}>
              {t.kind === 'error' ? <IconWarn size={18} /> : <IconCheck size={18} />}
            </span>
            <span>{t.msg}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}

// ------------------------------------------------------------------ Confirm
export function ConfirmSheet({
  open,
  title,
  message,
  confirmLabel,
  danger,
  requireText,
  onConfirm,
  onClose,
}: {
  open: boolean
  title: string
  message: ReactNode
  confirmLabel: string
  danger?: boolean
  requireText?: string
  onConfirm: () => void | Promise<void>
  onClose: () => void
}) {
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (open) setTyped('')
  }, [open])
  const ok = !requireText || typed.trim().toUpperCase() === requireText
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <div className="flex gap-3">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            className="flex-1"
            disabled={!ok || busy}
            onClick={async () => {
              setBusy(true)
              try {
                await onConfirm()
              } finally {
                setBusy(false)
              }
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <div className="text-[15px] leading-relaxed text-muted">{message}</div>
      {requireText && (
        <Field label={`Type ${requireText} to confirm`}>
          <TextInput value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="characters" autoComplete="off" placeholder={requireText} />
        </Field>
      )}
    </Sheet>
  )
}

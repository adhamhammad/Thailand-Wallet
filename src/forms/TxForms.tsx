import { useMemo, useState, type ReactNode } from 'react'
import { applyChange, buildTransaction, cardUsdEstimate, computeBalances, exchangeThbReceived, transactionToInput } from '../lib/ledger'
import { fmtRate, fmtTHB, fmtHome, homeCode, homeSym, parseAmount, round2 } from '../lib/money'
import { addTransaction, updateTransaction } from '../lib/repo'
import { allCategories, errorMessage, fromLocalInput, toLocalInput } from '../lib/hooks'
import type { Balances, ExpenseInput, PaymentMethod, Settings, Transaction, TxInput, WalletKey } from '../lib/types'
import { WALLET_CURRENCY, walletLabel } from '../lib/types'
import { BigAmount, Button, catEmoji, cx, Field, NumberInput, Segmented, Sheet, TextInput, useToast } from '../components/ui'
import { IconArrowRight, IconCard, IconCash, IconMinus, IconPlus } from '../components/icons'

export type FormKind = 'expense' | 'exchange' | 'topup' | 'adjust'

const kindTitle = (k: FormKind, editing: boolean): string =>
  ({
    expense: ['Add Expense', 'Edit Expense'],
    exchange: [`Exchange ${homeCode()} → THB`, 'Edit Exchange'],
    topup: [`Add ${homeCode()} Cash`, `Edit ${homeCode()} Top-up`],
    adjust: ['Adjust Balance', 'Edit Adjustment'],
  })[k][editing ? 1 : 0]

export function kindOf(t: Transaction): FormKind {
  return t.type === 'expense' ? 'expense' : t.type === 'exchange' ? 'exchange' : t.type === 'usd_topup' ? 'topup' : 'adjust'
}

interface FormProps {
  settings: Settings
  txs: Transaction[]
  editing?: Transaction
}

/** Runs the exact same ledger code the database uses, so the preview is what you get. */
function usePreview(input: TxInput | null, settings: Settings, txs: Transaction[], editing?: Transaction) {
  return useMemo(() => {
    const before = computeBalances(settings, txs)
    if (!input) return { before, after: null as Balances | null, tx: null as Transaction | null, error: null as string | null }
    try {
      const tx = buildTransaction(input, editing)
      const after = computeBalances(settings, applyChange(settings, txs, { upsert: tx }))
      return { before, after, tx, error: null }
    } catch (e) {
      return { before, after: null, tx: null, error: errorMessage(e) }
    }
  }, [input, settings, txs, editing])
}

const fmtW = (w: WalletKey, n: number) => (WALLET_CURRENCY[w] === 'USD' ? fmtHome(n) : fmtTHB(n))

function Impact({ before, after }: { before: Balances; after: Balances | null }) {
  if (!after) return null
  const rows = (Object.keys(after) as WalletKey[]).filter((w) => round2(after[w]) !== round2(before[w]))
  if (!rows.length) return null
  return (
    <div className="mt-4 rounded-2xl border border-line bg-surface-2 px-4 py-3">
      <div className="mb-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">Balance after</div>
      {rows.map((w) => (
        <div key={w} className="flex items-center justify-between py-1.5 text-[15px]">
          <span className="text-muted">{walletLabel(w)}</span>
          <span className="num flex items-center gap-2">
            <span className="text-faint">{fmtW(w, before[w])}</span>
            <IconArrowRight />
            <span className={cx('font-semibold', after[w] > before[w] ? 'text-accent' : 'text-text')}>{fmtW(w, after[w])}</span>
          </span>
        </div>
      ))}
    </div>
  )
}

function DateField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field label="Date & time">
      <input
        type="datetime-local"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full min-h-[50px] rounded-2xl border border-line bg-surface-2 px-4 text-[16px] text-text outline-none focus:border-accent/60"
      />
    </Field>
  )
}

function useSubmit(editing: Transaction | undefined, onClose: () => void) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const submit = async (input: TxInput | null, okMsg: string) => {
    if (!input || busy) return
    setBusy(true)
    try {
      if (editing) await updateTransaction(editing.id, input)
      else await addTransaction(input)
      toast(editing ? 'Transaction updated' : okMsg)
      onClose()
    } catch (e) {
      toast(errorMessage(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  return { busy, submit }
}

const has = (s: string) => s.trim() !== ''

// ======================================================================== Expense
function ExpenseForm({ settings, txs, editing, onClose }: FormProps & { onClose: () => void }) {
  const init = editing ? (transactionToInput(editing) as ExpenseInput) : undefined
  const [amount, setAmount] = useState(init ? String(init.thb) : '')
  const [method, setMethod] = useState<PaymentMethod>(init?.method ?? settings.defaultMethod)
  const [category, setCategory] = useState(init?.category ?? '')
  const [desc, setDesc] = useState(init?.description ?? '')
  const [rate, setRate] = useState(String(init?.rate ?? settings.cardRate ?? settings.defaultRate))
  const wasOverridden = init?.method === 'card' && init.usdCharged != null && init.rate && round2(init.usdCharged) !== cardUsdEstimate(init.thb, init.rate)
  const [usdActual, setUsdActual] = useState(wasOverridden ? String(init!.usdCharged) : '')
  const [date, setDate] = useState(toLocalInput(editing?.date ?? Date.now()))
  const { busy, submit } = useSubmit(editing, onClose)

  const thb = parseAmount(amount)
  const r = parseAmount(rate)
  const estimate = thb > 0 && r > 0 ? cardUsdEstimate(thb, r) : null
  const input: TxInput | null =
    has(amount) && category
      ? {
          type: 'expense',
          date: fromLocalInput(date),
          thb,
          method,
          category,
          description: desc,
          rate: method === 'card' ? r : undefined,
          usdCharged: method === 'card' && has(usdActual) ? parseAmount(usdActual) : null,
        }
      : null
  const p = usePreview(input, settings, txs, editing)
  const cats = allCategories(settings)

  return (
    <SheetBody
      onSubmit={() => submit(input, `Expense saved · ${fmtTHB(thb)}`)}
      disabled={!input || !!p.error || busy}
      label={editing ? 'Save changes' : 'Save expense'}
    >
      <BigAmount label="Amount (THB)" symbol="฿" value={amount} onChange={setAmount} autoFocus={!editing} />

      <div className="mt-4">
        <Segmented
          value={method}
          onChange={setMethod}
          options={[
            { value: 'cash', label: <><IconCash size={18} /> Cash <span className="num text-[13px] text-faint">{fmtTHB(p.before.thbCash)}</span></> },
            { value: 'card', label: <><IconCard size={18} /> Card <span className="num text-[13px] text-faint">{fmtHome(p.before.usdCard)}</span></> },
          ]}
        />
      </div>

      <div className="mt-4 grid grid-cols-4 gap-2">
        {cats.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategory(c)}
            aria-pressed={category === c}
            className={cx(
              'press flex min-h-[68px] flex-col items-center justify-center gap-1 rounded-2xl border px-0.5 text-[11px] font-medium tracking-[-0.01em]',
              category === c ? 'border-accent bg-accent-soft text-text' : 'border-line bg-surface-2 text-muted',
            )}
          >
            <span className="text-[22px] leading-none">{catEmoji(c)}</span>
            <span lang="en" className="w-full hyphens-auto break-words text-center leading-tight">{c}</span>
          </button>
        ))}
      </div>

      {method === 'card' && (
        <div className="mt-1 grid grid-cols-2 gap-3">
          <Field label={`Rate (THB per ${homeCode()})`}>
            <NumberInput value={rate} onChange={setRate} placeholder="33.50" />
          </Field>
          <Field label={`Actual ${homeCode()} charged`} hint={estimate != null ? `Estimate ${fmtHome(estimate)}` : 'Optional'}>
            <NumberInput value={usdActual} onChange={setUsdActual} prefix={homeSym()} placeholder={estimate != null ? estimate.toFixed(2) : 'Optional'} />
          </Field>
        </div>
      )}

      <Field label="Description (optional)">
        <TextInput value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="e.g. Pad thai at night market" maxLength={120} />
      </Field>
      <DateField value={date} onChange={setDate} />

      {p.error && has(amount) && <ErrorBox>{p.error}</ErrorBox>}
      {!category && has(amount) && <p className="mt-3 text-[13px] text-faint">Choose a category to save.</p>}
      <Impact before={p.before} after={p.after} />
    </SheetBody>
  )
}

// ======================================================================== Exchange
function ExchangeForm({ settings, txs, editing, onClose }: FormProps & { onClose: () => void }) {
  const [usd, setUsd] = useState(editing ? String(editing.amount) : '')
  const [rate, setRate] = useState(String(editing?.rate ?? settings.defaultRate))
  const [fee, setFee] = useState(editing?.feeThb ? String(editing.feeThb) : '')
  const [desc, setDesc] = useState(editing?.description ?? '')
  const [date, setDate] = useState(toLocalInput(editing?.date ?? Date.now()))
  const { busy, submit } = useSubmit(editing, onClose)

  const u = parseAmount(usd)
  const r = parseAmount(rate)
  const f = has(fee) ? parseAmount(fee) : 0
  const input: TxInput | null = has(usd) && has(rate) ? { type: 'exchange', date: fromLocalInput(date), usd: u, rate: r, feeThb: f, description: desc } : null
  const p = usePreview(input, settings, txs, editing)
  const gross = u > 0 && r > 0 ? round2(u * r) : 0
  const received = u > 0 && r > 0 ? exchangeThbReceived(u, r, f || 0) : 0

  return (
    <SheetBody onSubmit={() => submit(input, `Exchanged ${fmtHome(u)} → ${fmtTHB(received)}`)} disabled={!input || !!p.error || busy} label={editing ? 'Save changes' : 'Confirm exchange'}>
      <BigAmount label={`${homeCode()} exchanged`} symbol={homeSym()} value={usd} onChange={setUsd} autoFocus={!editing} />
      <p className="mt-2 px-1 text-[13px] text-faint">Available {homeCode()} cash: <span className="num text-muted">{fmtHome(p.before.usdCash + (editing ? editing.amount : 0))}</span></p>
      <div className="grid grid-cols-2 gap-3">
        <Field label={`Rate (THB per ${homeCode()})`}>
          <NumberInput value={rate} onChange={setRate} placeholder="33.50" />
        </Field>
        <Field label="Fee (THB, optional)">
          <NumberInput value={fee} onChange={setFee} prefix="฿" placeholder="0" />
        </Field>
      </div>

      <div className="mt-5 overflow-hidden rounded-3xl border border-accent/25 bg-gradient-to-br from-[var(--hero-a)] to-[var(--hero-b)] p-5">
        <div className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#9fd8b9]">Preview · You receive</div>
        <div className="num mt-1 text-[38px] font-semibold tracking-tight text-white">{fmtTHB(received > 0 ? received : 0)}</div>
        <div className="mt-3 space-y-1.5 text-[14px] text-[#cfe3d7]">
          <Row k={`${fmtHome(u > 0 ? u : 0)} × ${fmtRate(r > 0 ? r : undefined)}`} v={fmtTHB(gross, { decimals: !Number.isInteger(gross) })} />
          <Row k="Exchange fee" v={`−${fmtTHB(f > 0 ? f : 0)}`} />
          <Row k="Effective rate" v={u > 0 && received > 0 ? fmtRate(received / u) : '—'} />
        </div>
      </div>

      <Field label="Location / note (optional)">
        <TextInput value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="e.g. SuperRich, Bangkok" maxLength={120} />
      </Field>
      <DateField value={date} onChange={setDate} />
      {p.error && has(usd) && <ErrorBox>{p.error}</ErrorBox>}
      <Impact before={p.before} after={p.after} />
    </SheetBody>
  )
}

// ======================================================================== Top-up
function TopUpForm({ settings, txs, editing, onClose }: FormProps & { onClose: () => void }) {
  const [usd, setUsd] = useState(editing ? String(editing.amount) : '')
  const [desc, setDesc] = useState(editing?.description ?? '')
  const [date, setDate] = useState(toLocalInput(editing?.date ?? Date.now()))
  const { busy, submit } = useSubmit(editing, onClose)
  const u = parseAmount(usd)
  const input: TxInput | null = has(usd) ? { type: 'usd_topup', date: fromLocalInput(date), usd: u, description: desc } : null
  const p = usePreview(input, settings, txs, editing)
  return (
    <SheetBody onSubmit={() => submit(input, `Added ${fmtHome(u)} ${homeCode()} cash`)} disabled={!input || !!p.error || busy} label={editing ? 'Save changes' : `Add ${homeCode()} cash`}>
      <BigAmount label={`${homeCode()} received`} symbol={homeSym()} value={usd} onChange={setUsd} autoFocus={!editing} />
      <p className="mt-2 px-1 text-[13px] leading-relaxed text-faint">
        Use this when you get more {homeCode()} cash – for example after exchanging another currency you carry or withdrawing from an ATM. Enter the exact amount you received.
      </p>
      <Field label="Description (optional)">
        <TextInput value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="e.g. Exchanged leftover currency" maxLength={120} />
      </Field>
      <DateField value={date} onChange={setDate} />
      {p.error && has(usd) && <ErrorBox>{p.error}</ErrorBox>}
      <Impact before={p.before} after={p.after} />
    </SheetBody>
  )
}

// ======================================================================== Adjustment
function AdjustForm({ settings, txs, editing, onClose }: FormProps & { onClose: () => void }) {
  const [wallet, setWallet] = useState<WalletKey>(editing?.wallet ?? 'thbCash')
  const [dir, setDir] = useState<'in' | 'out'>(editing && editing.amount > 0 ? 'in' : 'out')
  const [amt, setAmt] = useState(editing ? String(Math.abs(editing.amount)) : '')
  const [desc, setDesc] = useState(editing?.description ?? '')
  const [date, setDate] = useState(toLocalInput(editing?.date ?? Date.now()))
  const { busy, submit } = useSubmit(editing, onClose)
  const a = parseAmount(amt)
  const input: TxInput | null = has(amt) ? { type: 'adjustment', date: fromLocalInput(date), wallet, amount: dir === 'in' ? a : -a, description: desc } : null
  const p = usePreview(input, settings, txs, editing)
  const sym = WALLET_CURRENCY[wallet] === 'USD' ? homeSym() : '฿'
  return (
    <SheetBody onSubmit={() => submit(input, 'Balance adjusted')} disabled={!input || !!p.error || busy} label={editing ? 'Save changes' : 'Save adjustment'}>
      <p className="mb-3 text-[14px] leading-relaxed text-muted">
        Correct a balance when your physical cash or card balance doesn't match – e.g. lost money, a refund or a bank fee.
      </p>
      <Segmented
        value={wallet}
        onChange={setWallet}
        options={(['usdCash', 'usdCard', 'thbCash'] as WalletKey[]).map((w) => ({ value: w, label: walletLabel(w) }))}
      />
      <div className="mt-3">
        <Segmented
          value={dir}
          onChange={setDir}
          options={[
            { value: 'out', label: <><IconMinus size={18} /> Decrease</> },
            { value: 'in', label: <><IconPlus size={18} /> Increase</> },
          ]}
        />
      </div>
      <div className="mt-3">
        <BigAmount label={`Amount (${WALLET_CURRENCY[wallet] === 'USD' ? homeCode() : 'THB'})`} symbol={sym} value={amt} onChange={setAmt} />
      </div>
      <Field label="Reason">
        <TextInput value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="e.g. Counted cash, ฿200 missing" maxLength={120} />
      </Field>
      <DateField value={date} onChange={setDate} />
      {p.error && has(amt) && <ErrorBox>{p.error}</ErrorBox>}
      <Impact before={p.before} after={p.after} />
    </SheetBody>
  )
}

// ======================================================================== Shared bits
function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="opacity-80">{k}</span>
      <span className="num font-medium">{v}</span>
    </div>
  )
}

function ErrorBox({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="mt-4 rounded-2xl border border-danger/25 bg-danger-soft px-4 py-3 text-[14px] text-danger">
      {children}
    </div>
  )
}

// Footer + body glue: forms render their body and a sticky submit button.
function SheetBody({ children, onSubmit, disabled, label }: { children: ReactNode; onSubmit: () => void; disabled: boolean; label: string }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!disabled) onSubmit()
      }}
    >
      {children}
      <div className="sticky bottom-0 -mx-5 mt-5 bg-gradient-to-t from-surface via-surface to-surface/0 px-5 pb-1 pt-4">
        <Button type="submit" className="w-full" disabled={disabled}>
          {label}
        </Button>
      </div>
    </form>
  )
}

export function TxFormSheet({
  kind,
  editing,
  settings,
  txs,
  onClose,
}: {
  kind: FormKind | null
  editing?: Transaction
  settings: Settings
  txs: Transaction[]
  onClose: () => void
}) {
  const open = kind !== null
  const k = kind ?? 'expense'
  const props = { settings, txs, editing, onClose }
  return (
    <Sheet open={open} onClose={onClose} title={kindTitle(k, !!editing)}>
      {open && k === 'expense' && <ExpenseForm key={editing?.id ?? 'new'} {...props} />}
      {open && k === 'exchange' && <ExchangeForm key={editing?.id ?? 'new'} {...props} />}
      {open && k === 'topup' && <TopUpForm key={editing?.id ?? 'new'} {...props} />}
      {open && k === 'adjust' && <AdjustForm key={editing?.id ?? 'new'} {...props} />}
    </Sheet>
  )
}

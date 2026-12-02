import { useState, type ReactNode } from 'react'
import { fmtRate, fmtSigned, fmtTHB, fmtHome, homeCode } from '../lib/money'
import { deleteTransaction } from '../lib/repo'
import { errorMessage, fmtDateTime, fmtTime } from '../lib/hooks'
import type { Transaction } from '../lib/types'
import { currencyCode, TYPE_LABEL, walletLabel } from '../lib/types'
import { Button, catEmoji, ConfirmSheet, cx, Sheet, useToast } from './ui'
import { IconDollar, IconEdit, IconExchange, IconSliders, IconTrash } from './icons'

export function txTitle(t: Transaction): string {
  if (t.description) return t.description
  switch (t.type) {
    case 'expense':
      return t.category ?? 'Expense'
    case 'exchange':
      return `${homeCode()} → THB exchange`
    case 'usd_topup':
      return `${homeCode()} cash added`
    case 'adjustment':
      return `${walletLabel(t.wallet ?? 'thbCash')} adjustment`
  }
}

function TxIcon({ t }: { t: Transaction }) {
  const cls = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl'
  if (t.type === 'expense') return <div className={cx(cls, 'bg-surface-3 text-[21px]')}>{catEmoji(t.category)}</div>
  if (t.type === 'exchange') return <div className={cx(cls, 'bg-accent-soft text-accent')}><IconExchange size={20} /></div>
  if (t.type === 'usd_topup') return <div className={cx(cls, 'bg-accent-soft text-accent')}><IconDollar size={20} /></div>
  return <div className={cx(cls, 'bg-surface-3 text-muted')}><IconSliders size={20} /></div>
}

/** Primary amount and secondary line for a transaction row. */
function amounts(t: Transaction): { main: string; sub: string; positive: boolean } {
  switch (t.type) {
    case 'expense':
      return {
        main: `−${fmtTHB(t.amount)}`,
        sub: t.method === 'card' ? `Card · ${fmtHome(-t.usdCardDelta)}` : 'Cash',
        positive: false,
      }
    case 'exchange':
      return { main: `+${fmtTHB(t.thbCashDelta)}`, sub: `−${fmtHome(t.amount)} @ ${fmtRate(t.rate)}`, positive: true }
    case 'usd_topup':
      return { main: `+${fmtHome(t.amount)}`, sub: `${homeCode()} cash`, positive: true }
    case 'adjustment':
      return { main: fmtSigned(t.amount, t.currency), sub: walletLabel(t.wallet ?? 'thbCash'), positive: t.amount > 0 }
  }
}

export function TxRow({ t, onClick }: { t: Transaction; onClick: () => void }) {
  const a = amounts(t)
  return (
    <button type="button" onClick={onClick} className="press flex w-full items-center gap-3 px-4 py-3 text-left active:bg-surface-2">
      <TxIcon t={t} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-medium">{txTitle(t)}</div>
        <div className="truncate text-[13px] text-muted">
          {fmtTime(t.date)} · {t.type === 'expense' ? t.category : TYPE_LABEL[t.type]}
        </div>
      </div>
      <div className="shrink-0 text-right">
        <div className={cx('num text-[15px] font-semibold', a.positive ? 'text-accent' : 'text-text')}>{a.main}</div>
        <div className="num text-[12px] text-muted">{a.sub}</div>
      </div>
    </button>
  )
}

function D({ k, v, mono }: { k: string; v: ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line py-3 last:border-0">
      <span className="shrink-0 text-[14px] text-muted">{k}</span>
      <span className={cx('text-right text-[15px]', mono && 'num break-all font-mono text-[12px] text-muted')}>{v}</span>
    </div>
  )
}

export function TxDetailSheet({ t, onClose, onEdit }: { t: Transaction | null; onClose: () => void; onEdit: (t: Transaction) => void }) {
  const toast = useToast()
  const [confirm, setConfirm] = useState(false)
  if (!t) return null
  const a = amounts(t)
  const usdImpact = t.usdCashDelta + t.usdCardDelta
  return (
    <>
      <Sheet
        open={!!t && !confirm}
        onClose={onClose}
        title={TYPE_LABEL[t.type]}
        footer={
          <div className="flex gap-3">
            <Button variant="danger" className="flex-1" onClick={() => setConfirm(true)}>
              <IconTrash size={18} /> Delete
            </Button>
            <Button className="flex-1" onClick={() => onEdit(t)}>
              <IconEdit size={18} /> Edit
            </Button>
          </div>
        }
      >
        <div className="flex flex-col items-center pb-2 pt-3 text-center">
          <TxIcon t={t} />
          <div className="mt-3 text-[15px] text-muted">{txTitle(t)}</div>
          <div className={cx('num mt-1 text-[34px] font-semibold tracking-tight', a.positive && 'text-accent')}>{a.main}</div>
          <div className="num text-[14px] text-muted">{a.sub}</div>
        </div>
        <div className="mt-3 rounded-2xl border border-line bg-surface-2 px-4">
          <D k="Date & time" v={fmtDateTime(t.date)} />
          <D k="Type" v={TYPE_LABEL[t.type]} />
          {t.description && <D k="Description" v={t.description} />}
          {t.category && <D k="Category" v={`${catEmoji(t.category)} ${t.category}`} />}
          {t.method && <D k="Payment method" v={t.method === 'card' ? `Card (${homeCode()})` : 'Cash (THB)'} />}
          <D k="Original amount" v={<span className="num">{t.currency === 'USD' ? fmtHome(t.amount) : fmtTHB(t.amount)} {currencyCode(t.currency)}</span>} />
          {t.rate !== undefined && <D k="Exchange rate" v={<span className="num">{fmtRate(t.rate)} THB/{homeCode()}</span>} />}
          {t.feeThb !== undefined && t.type === 'exchange' && <D k="Fee" v={<span className="num">{fmtTHB(t.feeThb)}</span>} />}
          {t.usdEstimate !== undefined && <D k={`Estimated ${homeCode()}`} v={<span className="num">{fmtHome(t.usdEstimate)}</span>} />}
          <D k={`${homeCode()} impact`} v={<span className="num">{fmtSigned(usdImpact, 'USD')}{t.usdCashDelta && t.usdCardDelta ? '' : t.usdCashDelta ? ' (cash)' : t.usdCardDelta ? ' (card)' : ''}</span>} />
          <D k="THB impact" v={<span className="num">{fmtSigned(t.thbCashDelta, 'THB')}</span>} />
          <D k="Transaction ID" v={t.id} mono />
        </div>
      </Sheet>
      <ConfirmSheet
        open={confirm}
        title="Delete transaction?"
        danger
        confirmLabel="Delete"
        message={<>This permanently removes the transaction and reverses its effect on your balances.</>}
        onClose={() => setConfirm(false)}
        onConfirm={async () => {
          try {
            await deleteTransaction(t.id)
            toast('Transaction deleted')
            setConfirm(false)
            onClose()
          } catch (e) {
            toast(errorMessage(e), 'error')
            setConfirm(false)
          }
        }}
      />
    </>
  )
}

import { useMemo, useState } from 'react'
import { fmtTHB, sumMoney } from '../lib/money'
import { allCategories, fmtDayHeading, fromDateInput } from '../lib/hooks'
import { dayKey } from '../lib/stats'
import type { Settings, Transaction, TxType } from '../lib/types'
import { TYPE_LABEL } from '../lib/types'
import { Card, cx, inputCls } from '../components/ui'
import { IconClose, IconSearch } from '../components/icons'
import { TxRow, txTitle } from '../components/TxViews'
import { Empty } from './Home'

type MethodF = 'all' | 'cash' | 'card'

export function Transactions({ settings, txs, openTx }: { settings: Settings; txs: Transaction[]; openTx: (t: Transaction) => void }) {
  const [q, setQ] = useState('')
  const [type, setType] = useState<'all' | TxType>('all')
  const [method, setMethod] = useState<MethodF>('all')
  const [cat, setCat] = useState('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const filtered = useMemo(() => {
    const f = fromDateInput(from)
    const t = fromDateInput(to, true)
    const s = q.trim().toLowerCase()
    return txs.filter(
      (x) =>
        (type === 'all' || x.type === type) &&
        (method === 'all' || x.method === method) &&
        (cat === 'all' || x.category === cat) &&
        (f == null || x.date >= f) &&
        (t == null || x.date <= t) &&
        (!s || [txTitle(x), x.description, x.category, x.id].some((v) => v?.toLowerCase().includes(s))),
    )
  }, [txs, q, type, method, cat, from, to])

  const groups = useMemo(() => {
    const m = new Map<string, Transaction[]>()
    for (const t of filtered) {
      const k = dayKey(t.date)
      m.set(k, [...(m.get(k) ?? []), t])
    }
    return [...m.entries()]
  }, [filtered])

  const active = type !== 'all' || method !== 'all' || cat !== 'all' || from || to || q
  const clear = () => {
    setQ('')
    setType('all')
    setMethod('all')
    setCat('all')
    setFrom('')
    setTo('')
  }
  const spent = sumMoney(filtered.filter((t) => t.type === 'expense').map((t) => t.amount))
  const sel = 'min-h-[42px] shrink-0 rounded-full border border-line bg-surface px-3.5 text-[14px] text-text outline-none appearance-none'

  return (
    <div className="px-4">
      <header className="px-1 pb-3 pt-2">
        <h1 className="text-[28px] font-semibold tracking-tight">Transactions</h1>
      </header>

      <div className="relative">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-faint">
          <IconSearch size={18} />
        </span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search descriptions" className={cx(inputCls, 'pl-11')} aria-label="Search transactions" />
      </div>

      <div className="hide-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
        <select value={type} onChange={(e) => setType(e.target.value as 'all' | TxType)} className={cx(sel, type !== 'all' && 'border-accent/50 text-accent')} aria-label="Filter by type">
          <option value="all">All types</option>
          {(Object.keys(TYPE_LABEL) as TxType[]).map((t) => (
            <option key={t} value={t}>{TYPE_LABEL[t]}</option>
          ))}
        </select>
        <select value={method} onChange={(e) => setMethod(e.target.value as MethodF)} className={cx(sel, method !== 'all' && 'border-accent/50 text-accent')} aria-label="Filter by payment method">
          <option value="all">Cash & card</option>
          <option value="cash">Cash</option>
          <option value="card">Card</option>
        </select>
        <select value={cat} onChange={(e) => setCat(e.target.value)} className={cx(sel, cat !== 'all' && 'border-accent/50 text-accent')} aria-label="Filter by category">
          <option value="all">All categories</option>
          {allCategories(settings).map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <label className="flex items-center gap-2 rounded-2xl border border-line bg-surface px-3">
          <span className="text-[12px] text-faint">From</span>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="min-h-[42px] w-full bg-transparent text-[15px] text-text outline-none" aria-label="From date" />
        </label>
        <label className="flex items-center gap-2 rounded-2xl border border-line bg-surface px-3">
          <span className="text-[12px] text-faint">To</span>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="min-h-[42px] w-full bg-transparent text-[15px] text-text outline-none" aria-label="To date" />
        </label>
      </div>

      <div className="mt-3 flex items-center justify-between px-1 text-[13px] text-muted">
        <span>
          {filtered.length} transaction{filtered.length === 1 ? '' : 's'} · spent <span className="num text-text">{fmtTHB(spent)}</span>
        </span>
        {active && (
          <button type="button" onClick={clear} className="press flex min-h-[36px] items-center gap-1 font-medium text-accent">
            <IconClose size={14} /> Clear
          </button>
        )}
      </div>

      {groups.length === 0 ? (
        <Card className="mt-3">
          <Empty text={txs.length ? 'No transactions match your filters.' : 'No transactions yet.'} />
        </Card>
      ) : (
        groups.map(([k, list]) => {
          const daySpend = sumMoney(list.filter((t) => t.type === 'expense').map((t) => t.amount))
          return (
            <section key={k} className="mt-4">
              <div className="mb-1.5 flex items-center justify-between px-1">
                <h3 className="text-[13px] font-semibold text-muted">{fmtDayHeading(list[0].date)}</h3>
                {daySpend > 0 && <span className="num text-[13px] text-faint">−{fmtTHB(daySpend)}</span>}
              </div>
              <Card className="divide-y divide-line overflow-hidden py-0.5">
                {list.map((t) => (
                  <TxRow key={t.id} t={t} onClick={() => openTx(t)} />
                ))}
              </Card>
            </section>
          )
        })
      )}
    </div>
  )
}

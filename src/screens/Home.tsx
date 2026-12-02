import { useMemo } from 'react'
import { fmtRate, fmtTHB, fmtHome, homeCode, homeSym } from '../lib/money'
import { overview } from '../lib/stats'
import type { Settings, Transaction } from '../lib/types'
import { catColor, catEmoji, Card, cx, SectionTitle } from '../components/ui'
import { IconCard, IconCash, IconChevron, IconExchange, IconPlus } from '../components/icons'
import { TxRow } from '../components/TxViews'
import type { FormKind } from '../forms/TxForms'

export function Home({
  settings,
  txs,
  open,
  openTx,
  goTo,
}: {
  settings: Settings
  txs: Transaction[]
  open: (k: FormKind) => void
  openTx: (t: Transaction) => void
  goTo: (tab: 'transactions' | 'analytics') => void
}) {
  const o = useMemo(() => overview(settings, txs), [settings, txs])
  const b = o.balances
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="px-4">
      <header className="flex items-end justify-between px-1 pb-4 pt-2">
        <div>
          <div className="text-[13px] text-muted">{today}</div>
          <h1 className="text-[28px] font-semibold tracking-tight">Thailand Wallet</h1>
        </div>
        <div className="mb-1 rounded-full border border-line bg-surface px-3 py-1 text-[12px] text-muted">🇹🇭 {o.spend.days > 0 ? `Day ${o.spend.days}` : 'Ready'}</div>
      </header>

      {/* THB hero card */}
      <div className="relative overflow-hidden rounded-[28px] border border-accent/20 bg-gradient-to-br from-[var(--hero-a)] to-[var(--hero-b)] p-5 shadow-[0_20px_60px_-30px_rgba(46,154,100,0.6)]">
        <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-[#46b97f]/15 blur-2xl" />
        <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.1em] text-[#9fd8b9]">
          <IconCash size={16} /> THB Cash
        </div>
        <div className="num mt-2 text-[42px] font-semibold leading-none tracking-tight text-white" data-testid="bal-thb">
          {fmtTHB(b.thbCash)}
        </div>
        <div className="num mt-2 text-[14px] text-[#b9d9c7]">≈ {fmtHome(b.thbCash / o.refRate)} at {fmtRate(o.refRate)}</div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <BalanceCard label={`${homeCode()} Cash`} icon={<span className="text-[14px] leading-none">{homeSym()}</span>} value={fmtHome(b.usdCash)} testId="bal-usd-cash" sub={`≈ ${fmtTHB(b.usdCash * o.refRate)}`} />
        <BalanceCard label={`${homeCode()} Card`} icon={<IconCard size={16} />} value={fmtHome(b.usdCard)} testId="bal-usd-card" sub={`≈ ${fmtTHB(b.usdCard * o.refRate)}`} />
      </div>

      {/* Quick actions */}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Action primary label="Add Expense" icon={<IconPlus size={24} />} onClick={() => open('expense')} />
        <Action label={`Exchange ${homeCode()}`} icon={<IconExchange size={22} />} onClick={() => open('exchange')} />
      </div>

      {/* Remaining funds + budget */}
      <Card className="mt-4 p-5">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[13px] text-muted">Remaining available funds</div>
            <div className="num mt-1 text-[26px] font-semibold tracking-tight">{fmtTHB(o.remainingThb)}</div>
            <div className="num text-[13px] text-muted">≈ {fmtHome(o.remainingUsd)}</div>
          </div>
          <div className="text-right">
            <div className="num text-[22px] font-semibold text-accent">{Math.round(o.budgetPct * 100)}%</div>
            <div className="text-[12px] text-muted">of budget left</div>
          </div>
        </div>
        <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-valuenow={Math.round(o.budgetPct * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Budget remaining">
          <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${o.budgetPct * 100}%` }} />
        </div>
        <div className="num mt-2 text-[12px] text-faint">Budget {fmtHome(o.budgetUsd)} (starting funds + additions)</div>
      </Card>

      {/* Stats */}
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Stat label="Total spent" value={fmtTHB(o.spend.total)} sub={`≈ ${fmtHome(o.spend.total / o.refRate)}`} testId="stat-total" />
        <Stat label="Today" value={fmtTHB(o.spend.today)} sub={`≈ ${fmtHome(o.spend.today / o.refRate)}`} />
        <Stat label="Daily average" value={fmtTHB(o.spend.avgDaily)} sub={o.spend.days ? `over ${o.spend.days} day${o.spend.days > 1 ? 's' : ''}` : 'no spending yet'} />
        <Stat label="Total exchanged" value={fmtHome(o.exchange.usd)} sub={`→ ${fmtTHB(o.exchange.thb)}`} />
        <Stat label="Avg exchange rate" value={o.exchange.weightedRate ? fmtRate(o.exchange.weightedRate) : '—'} sub={o.exchange.effectiveRate ? `effective ${fmtRate(o.exchange.effectiveRate)}` : `THB per ${homeCode()}`} />
        <Stat label="Transactions" value={String(o.txCount)} sub={`${o.spend.count} expense${o.spend.count === 1 ? '' : 's'}`} />
      </div>

      {/* Categories */}
      <SectionTitle
        action={
          o.spend.byCategory.length > 0 && (
            <button type="button" onClick={() => goTo('analytics')} className="press flex items-center text-[14px] font-medium text-accent">
              Analytics <IconChevron size={16} />
            </button>
          )
        }
      >
        Where your money goes
      </SectionTitle>
      <Card className="p-4">
        {o.spend.byCategory.length === 0 ? (
          <Empty text="Your spending breakdown appears here after your first expense." />
        ) : (
          <>
            <div className="flex h-3 gap-[2px] overflow-hidden rounded-full" aria-hidden>
              {o.spend.byCategory.map((c) => (
                <div key={c.name} style={{ width: `${c.pct * 100}%`, background: catColor(c.name) }} className="first:rounded-l-full last:rounded-r-full" />
              ))}
            </div>
            <ul className="mt-3">
              {o.spend.byCategory.map((c) => (
                <li key={c.name} className="flex items-center gap-3 py-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: catColor(c.name) }} />
                  <span className="text-[17px] leading-none">{catEmoji(c.name)}</span>
                  <span className="flex-1 text-[15px]">{c.name}</span>
                  <span className="num text-[13px] text-muted">{Math.round(c.pct * 100)}%</span>
                  <span className="num w-24 text-right text-[15px] font-medium">{fmtTHB(c.value)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      {/* Recent */}
      <SectionTitle
        action={
          txs.length > 0 && (
            <button type="button" onClick={() => goTo('transactions')} className="press flex items-center text-[14px] font-medium text-accent">
              See all <IconChevron size={16} />
            </button>
          )
        }
      >
        Recent activity
      </SectionTitle>
      <Card className="overflow-hidden py-1">
        {txs.length === 0 ? (
          <Empty text={`No transactions yet. Start by exchanging some ${homeCode()} or adding an expense.`} />
        ) : (
          <div className="divide-y divide-line">
            {txs.slice(0, 5).map((t) => (
              <TxRow key={t.id} t={t} onClick={() => openTx(t)} />
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}

function BalanceCard({ label, icon, value, sub, testId }: { label: string; icon: React.ReactNode; value: string; sub: string; testId: string }) {
  return (
    <div className="rounded-3xl border border-line bg-surface p-4">
      <div className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.1em] text-muted">
        {icon} {label}
      </div>
      <div className="num mt-2 truncate text-[24px] font-semibold tracking-tight" data-testid={testId}>
        {value}
      </div>
      <div className="num mt-0.5 truncate text-[12px] text-faint">{sub}</div>
    </div>
  )
}

function Action({ label, icon, onClick, primary }: { label: string; icon: React.ReactNode; onClick: () => void; primary?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        'press flex min-h-[72px] items-center justify-center gap-2.5 whitespace-nowrap rounded-3xl border px-3 text-[15px] font-semibold',
        primary ? 'border-transparent bg-accent text-accent-ink' : 'border-line bg-surface text-text',
      )}
    >
      <span className={cx('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', primary ? 'bg-black/10' : 'bg-accent-soft text-accent')}>{icon}</span>
      {label}
    </button>
  )
}

function Stat({ label, value, sub, testId }: { label: string; value: string; sub?: string; testId?: string }) {
  return (
    <div className="rounded-3xl border border-line bg-surface p-4">
      <div className="text-[13px] text-muted">{label}</div>
      <div className="num mt-1 truncate text-[20px] font-semibold tracking-tight" data-testid={testId}>
        {value}
      </div>
      {sub && <div className="num mt-0.5 truncate text-[12px] text-faint">{sub}</div>}
    </div>
  )
}

export function Empty({ text }: { text: string }) {
  return <p className="px-2 py-6 text-center text-[14px] leading-relaxed text-muted">{text}</p>
}

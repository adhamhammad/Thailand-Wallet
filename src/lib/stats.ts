import { computeBalances } from './ledger'
import { round2, sumMoney } from './money'
import type { Settings, Transaction } from './types'

export const DAY_MS = 86_400_000

export function dayKey(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function startOfDay(ts: number): number {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

export function endOfDay(ts: number): number {
  const d = new Date(ts)
  d.setHours(23, 59, 59, 999)
  return d.getTime()
}

/** Inclusive number of calendar days between two timestamps. */
export function daysBetween(a: number, b: number): number {
  const s = new Date(startOfDay(a))
  const e = new Date(startOfDay(b))
  // Use UTC date diff so DST changes don't skew results
  const su = Date.UTC(s.getFullYear(), s.getMonth(), s.getDate())
  const eu = Date.UTC(e.getFullYear(), e.getMonth(), e.getDate())
  return Math.round((eu - su) / DAY_MS) + 1
}

export interface Range {
  from?: number
  to?: number
}

export const inRange = (t: Transaction, r: Range) => (r.from == null || t.date >= r.from) && (r.to == null || t.date <= r.to)

/** Weighted average exchange rates over a set of exchange transactions. */
export function exchangeStats(txs: readonly Transaction[]) {
  const ex = txs.filter((t) => t.type === 'exchange')
  const usd = sumMoney(ex.map((t) => t.amount))
  const thb = sumMoney(ex.map((t) => t.thbCashDelta))
  const fees = sumMoney(ex.map((t) => t.feeThb ?? 0))
  const gross = ex.reduce((a, t) => a + t.amount * (t.rate ?? 0), 0)
  return {
    count: ex.length,
    usd,
    thb,
    fees,
    /** Σ(usd × rate) / Σusd – the average quoted rate */
    weightedRate: usd > 0 ? gross / usd : undefined,
    /** ΣTHB received / ΣUSD – the effective rate after fees */
    effectiveRate: usd > 0 ? thb / usd : undefined,
    history: [...ex]
      .sort((a, b) => a.date - b.date)
      .map((t) => ({ date: t.date, rate: t.rate ?? 0, effective: round2(t.thbCashDelta / t.amount), usd: t.amount })),
  }
}

export function spendingStats(txs: readonly Transaction[], range: Range = {}, now = Date.now(), extraCategories: string[] = []) {
  const ex = txs.filter((t) => t.type === 'expense' && inRange(t, range))
  const total = sumMoney(ex.map((t) => t.amount))
  const cash = sumMoney(ex.filter((t) => t.method === 'cash').map((t) => t.amount))
  const card = sumMoney(ex.filter((t) => t.method === 'card').map((t) => t.amount))
  const cardUsd = sumMoney(ex.filter((t) => t.method === 'card').map((t) => -t.usdCardDelta))
  const today = sumMoney(ex.filter((t) => dayKey(t.date) === dayKey(now)).map((t) => t.amount))

  // Period for averages: from range start (or first expense) to range end (or today)
  const firstDate = ex.length ? Math.min(...ex.map((t) => t.date)) : now
  const lastDate = ex.length ? Math.max(...ex.map((t) => t.date)) : now
  const from = range.from ?? firstDate
  const to = range.to != null ? Math.min(range.to, Math.max(now, lastDate)) : Math.max(now, lastDate)
  const days = ex.length || range.from != null ? Math.max(1, daysBetween(from, to)) : 0
  const avgDaily = days > 0 ? round2(total / days) : 0

  const catMap = new Map<string, number>()
  for (const c of extraCategories) catMap.set(c, 0)
  for (const t of ex) catMap.set(t.category ?? 'Other', round2((catMap.get(t.category ?? 'Other') ?? 0) + t.amount))
  const byCategory = [...catMap.entries()]
    .filter(([, v]) => v > 0)
    .map(([name, value]) => ({ name, value, pct: total > 0 ? value / total : 0 }))
    .sort((a, b) => b.value - a.value)

  // Daily series with zero-filled gaps
  const daily: { key: string; ts: number; cash: number; card: number; total: number; cumulative: number }[] = []
  if (days > 0) {
    const map = new Map<string, { cash: number; card: number }>()
    for (const t of ex) {
      const k = dayKey(t.date)
      const e = map.get(k) ?? { cash: 0, card: 0 }
      if (t.method === 'card') e.card = round2(e.card + t.amount)
      else e.cash = round2(e.cash + t.amount)
      map.set(k, e)
    }
    let cum = 0
    const start = startOfDay(from)
    for (let i = 0; i < Math.min(days, 400); i++) {
      const d = new Date(start)
      d.setDate(d.getDate() + i)
      const k = dayKey(d.getTime())
      const e = map.get(k) ?? { cash: 0, card: 0 }
      const tot = round2(e.cash + e.card)
      cum = round2(cum + tot)
      daily.push({ key: k, ts: d.getTime(), cash: e.cash, card: e.card, total: tot, cumulative: cum })
    }
  }

  return { count: ex.length, total, cash, card, cardUsd, today, days, avgDaily, byCategory, daily }
}

/** Overview numbers for the dashboard. */
export function overview(settings: Settings, txs: readonly Transaction[], now = Date.now()) {
  const balances = computeBalances(settings, txs)
  const exs = exchangeStats(txs)
  const spend = spendingStats(txs, {}, now)
  const refRate = exs.effectiveRate ?? settings.defaultRate
  const topUps = sumMoney(txs.filter((t) => t.type === 'usd_topup').map((t) => t.amount))
  const adjUsd = sumMoney(txs.filter((t) => t.type === 'adjustment').map((t) => t.usdCashDelta + t.usdCardDelta))
  const adjThb = sumMoney(txs.filter((t) => t.type === 'adjustment').map((t) => t.thbCashDelta))
  const usdTotal = round2(balances.usdCash + balances.usdCard)
  const remainingThb = round2(balances.thbCash + usdTotal * refRate)
  const remainingUsd = round2(usdTotal + balances.thbCash / refRate)
  // Budget = starting funds + all money added (top-ups / positive adjustments)
  const budgetUsd = round2(
    settings.startUsdCash + settings.startUsdCard + topUps + adjUsd + (settings.startThbCash + adjThb) / refRate,
  )
  return {
    balances,
    exchange: exs,
    spend,
    refRate,
    remainingThb,
    remainingUsd,
    budgetUsd,
    budgetPct: budgetUsd > 0 ? Math.max(0, Math.min(1, remainingUsd / budgetUsd)) : 0,
    txCount: txs.length,
  }
}

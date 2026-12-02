import { round2, sumMoney, toCents, fmtHome, fmtTHB, homeCode } from './money'
import type { Balances, Settings, Transaction, TxInput, WalletKey } from './types'
import { WALLET_CURRENCY, walletLabel } from './types'

export class LedgerError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'LedgerError'
  }
}

const isPos = (n: unknown): n is number => typeof n === 'number' && isFinite(n) && n > 0
const isNonNeg = (n: unknown): n is number => typeof n === 'number' && isFinite(n) && n >= 0

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return 'tx-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)
}

/** THB received for an exchange: (USD × rate) − fee */
export function exchangeThbReceived(usd: number, rate: number, feeThb = 0): number {
  return round2(usd * rate - (feeThb || 0))
}

/** USD estimate for a card purchase entered in THB. */
export function cardUsdEstimate(thb: number, rate: number): number {
  return round2(thb / rate)
}

/**
 * Turn validated user input into a ledger transaction, computing the exact
 * impact on each wallet. If `existing` is passed, its id and createdAt are kept.
 */
export function buildTransaction(input: TxInput, existing?: Pick<Transaction, 'id' | 'createdAt'>): Transaction {
  const now = Date.now()
  if (typeof input.date !== 'number' || !isFinite(input.date)) throw new LedgerError('Please enter a valid date and time.')
  const base = {
    id: existing?.id ?? newId(),
    date: input.date,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    description: (input.description ?? '').trim(),
    usdCashDelta: 0,
    usdCardDelta: 0,
    thbCashDelta: 0,
  }

  switch (input.type) {
    case 'exchange': {
      if (!isPos(input.usd)) throw new LedgerError(`Enter the ${homeCode()} amount you exchanged.`)
      if (!isPos(input.rate)) throw new LedgerError('Enter a valid exchange rate.')
      const fee = input.feeThb || 0
      if (!isNonNeg(fee)) throw new LedgerError('Fee cannot be negative.')
      const usd = round2(input.usd)
      const thb = exchangeThbReceived(usd, input.rate, fee)
      if (thb <= 0) throw new LedgerError('The fee is larger than the amount exchanged.')
      return {
        ...base,
        type: 'exchange',
        amount: usd,
        currency: 'USD',
        rate: input.rate,
        feeThb: round2(fee),
        usdCashDelta: -usd,
        thbCashDelta: thb,
      }
    }
    case 'expense': {
      if (!isPos(input.thb)) throw new LedgerError('Enter the amount in THB.')
      if (!input.category) throw new LedgerError('Choose a category.')
      const thb = round2(input.thb)
      if (input.method === 'cash') {
        return {
          ...base,
          type: 'expense',
          method: 'cash',
          category: input.category,
          amount: thb,
          currency: 'THB',
          thbCashDelta: -thb,
        }
      }
      if (input.method !== 'card') throw new LedgerError('Choose a payment method.')
      if (!isPos(input.rate)) throw new LedgerError(`Enter the card conversion rate (THB per ${homeCode()}).`)
      const estimate = cardUsdEstimate(thb, input.rate)
      const charged = input.usdCharged == null ? estimate : input.usdCharged
      if (!isPos(charged)) throw new LedgerError(`Enter the ${homeCode()} amount charged by your bank.`)
      return {
        ...base,
        type: 'expense',
        method: 'card',
        category: input.category,
        amount: thb,
        currency: 'THB',
        rate: input.rate,
        usdEstimate: estimate,
        usdCardDelta: -round2(charged),
      }
    }
    case 'usd_topup': {
      if (!isPos(input.usd)) throw new LedgerError(`Enter the ${homeCode()} amount to add.`)
      const usd = round2(input.usd)
      return { ...base, type: 'usd_topup', amount: usd, currency: 'USD', usdCashDelta: usd }
    }
    case 'adjustment': {
      const amt = round2(input.amount)
      if (!isFinite(amt) || amt === 0) throw new LedgerError('Enter a non-zero adjustment amount.')
      if (!(['usdCash', 'usdCard', 'thbCash'] as string[]).includes(input.wallet)) throw new LedgerError('Choose a wallet.')
      const t: Transaction = {
        ...base,
        type: 'adjustment',
        wallet: input.wallet,
        amount: amt,
        currency: WALLET_CURRENCY[input.wallet],
      }
      t[`${input.wallet}Delta` as const] = amt
      return t
    }
  }
}

/** Convert a stored transaction back into editable input. */
export function transactionToInput(t: Transaction): TxInput {
  switch (t.type) {
    case 'exchange':
      return { type: 'exchange', date: t.date, usd: t.amount, rate: t.rate ?? 0, feeThb: t.feeThb ?? 0, description: t.description }
    case 'expense':
      return {
        type: 'expense',
        date: t.date,
        thb: t.amount,
        method: t.method ?? 'cash',
        category: t.category ?? 'Other',
        description: t.description,
        rate: t.rate,
        usdCharged: t.method === 'card' ? -t.usdCardDelta : undefined,
      }
    case 'usd_topup':
      return { type: 'usd_topup', date: t.date, usd: t.amount, description: t.description }
    case 'adjustment':
      return { type: 'adjustment', date: t.date, wallet: t.wallet ?? 'thbCash', amount: t.amount, description: t.description }
  }
}

type StartBalances = Pick<Settings, 'startUsdCash' | 'startUsdCard' | 'startThbCash'>

export function computeBalances(start: StartBalances, txs: readonly Transaction[]): Balances {
  let usdCash = toCents(start.startUsdCash || 0)
  let usdCard = toCents(start.startUsdCard || 0)
  let thbCash = toCents(start.startThbCash || 0)
  for (const t of txs) {
    usdCash += toCents(t.usdCashDelta)
    usdCard += toCents(t.usdCardDelta)
    thbCash += toCents(t.thbCashDelta)
  }
  return { usdCash: usdCash / 100, usdCard: usdCard / 100, thbCash: thbCash / 100 }
}

const fmtWallet = (w: WalletKey, n: number) => (WALLET_CURRENCY[w] === 'USD' ? fmtHome(n) : fmtTHB(n))

/**
 * Throws if moving from `before` to `after` would push a wallet below zero
 * (only wallets that actually decrease are checked).
 */
export function assertNoNegative(before: Balances, after: Balances): void {
  for (const w of Object.keys(after) as WalletKey[]) {
    if (toCents(after[w]) < 0 && toCents(after[w]) < toCents(before[w])) {
      const available = Math.max(0, before[w])
      throw new LedgerError(
        `Not enough ${walletLabel(w)}. This would leave ${fmtWallet(w, after[w])} (available: ${fmtWallet(w, available)}).`,
      )
    }
  }
}

/** Apply a change (add/replace/remove) to a list and validate balances. */
export function applyChange(
  start: StartBalances,
  txs: readonly Transaction[],
  change: { upsert?: Transaction; removeId?: string },
): Transaction[] {
  const before = computeBalances(start, txs)
  let next = txs.filter((t) => t.id !== change.removeId && t.id !== change.upsert?.id)
  if (change.upsert) next = [...next, change.upsert]
  assertNoNegative(before, computeBalances(start, next))
  return next
}

export { sumMoney }

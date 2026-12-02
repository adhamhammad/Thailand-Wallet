import { homeCode } from './money'

export type TxType = 'exchange' | 'expense' | 'usd_topup' | 'adjustment'
export type PaymentMethod = 'cash' | 'card'
export type WalletKey = 'usdCash' | 'usdCard' | 'thbCash'
export type Currency = 'USD' | 'THB'
/** 'auto' follows the phone's light/dark appearance (forest when dark). */
export type Theme = 'auto' | 'forest' | 'midnight' | 'light'
export type ResolvedTheme = Exclude<Theme, 'auto'>

/**
 * A ledger entry. Every entry stores its own inputs (amount, rate, fee) AND the
 * exact impact it had on each wallet at the time it was recorded. Balances are
 * always derived as: starting balance + sum(deltas). Nothing ever mutates a
 * stored balance, so editing/deleting an entry automatically reverses its old
 * impact and applies the new one exactly once.
 */
export interface Transaction {
  id: string
  type: TxType
  /** Epoch ms of when the transaction happened (user editable). */
  date: number
  description: string
  category?: string
  method?: PaymentMethod
  /** Original amount entered, in `currency`. Always positive except for adjustments. */
  amount: number
  currency: Currency
  /** THB per 1 USD applied to this transaction (exchange or card purchase). */
  rate?: number
  /** Exchange fee in THB. */
  feeThb?: number
  /** Card purchases: USD estimated from THB amount / rate. */
  usdEstimate?: number
  /** Adjustments: which wallet was adjusted. */
  wallet?: WalletKey
  usdCashDelta: number
  usdCardDelta: number
  thbCashDelta: number
  createdAt: number
  updatedAt: number
}

export interface Settings {
  id: 'main'
  onboarded: boolean
  startUsdCash: number
  startUsdCard: number
  startThbCash: number
  /** Default THB per USD used to prefill forms and value USD in THB. */
  defaultRate: number
  /** Default card conversion rate (THB per USD) - falls back to defaultRate. */
  cardRate: number
  defaultMethod: PaymentMethod
  theme: Theme
  /** ISO code of the currency of the cash + card wallets (default USD). */
  homeCurrency: string
  customCategories: string[]
  createdAt: number
}

export type Balances = Record<WalletKey, number>

export interface ExchangeInput {
  type: 'exchange'
  date: number
  usd: number
  rate: number
  feeThb: number
  description?: string
}

export interface ExpenseInput {
  type: 'expense'
  date: number
  thb: number
  method: PaymentMethod
  category: string
  description?: string
  /** Card only: THB per USD. */
  rate?: number
  /** Card only: actual USD charged by the bank (overrides estimate). */
  usdCharged?: number | null
}

export interface TopUpInput {
  type: 'usd_topup'
  date: number
  usd: number
  description?: string
}

export interface AdjustmentInput {
  type: 'adjustment'
  date: number
  wallet: WalletKey
  /** Signed amount in the wallet's currency. */
  amount: number
  description?: string
}

export type TxInput = ExchangeInput | ExpenseInput | TopUpInput | AdjustmentInput

export const DEFAULT_CATEGORIES = [
  'Food',
  'Nightlife',
  'Shopping',
  'Transport',
  'Accommodation',
  'Activities',
  'Groceries',
  'Other',
] as const

export function walletLabel(w: WalletKey): string {
  return w === 'usdCash' ? `${homeCode()} Cash` : w === 'usdCard' ? `${homeCode()} Card` : 'THB Cash'
}

/** Display code for a stored transaction currency ('USD' = home currency). */
export const currencyCode = (c: Currency): string => (c === 'USD' ? homeCode() : 'THB')

export const WALLET_CURRENCY: Record<WalletKey, Currency> = {
  usdCash: 'USD',
  usdCard: 'USD',
  thbCash: 'THB',
}

export const TYPE_LABEL: Record<TxType, string> = {
  exchange: 'Exchange',
  expense: 'Expense',
  usd_topup: 'Cash Top-up',
  adjustment: 'Adjustment',
}

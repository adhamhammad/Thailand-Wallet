import { getDb } from './db'
import { applyChange, assertNoNegative, buildTransaction, computeBalances, LedgerError } from './ledger'
import { round2 } from './money'
import type { Balances, Settings, Transaction, TxInput } from './types'

export const BACKUP_APP_ID = 'thailand-wallet'
export const BACKUP_SCHEMA = 1

export function defaultSettings(): Settings {
  return {
    id: 'main',
    onboarded: false,
    startUsdCash: 0,
    startUsdCard: 0,
    startThbCash: 0,
    defaultRate: 33.5,
    cardRate: 33.5,
    defaultMethod: 'cash',
    theme: 'forest',
    homeCurrency: 'USD',
    customCategories: [],
    createdAt: Date.now(),
  }
}

export async function getSettings(): Promise<Settings> {
  const s = await getDb().settings.get('main')
  return { ...defaultSettings(), ...(s ?? {}) }
}

export async function completeOnboarding(v: {
  startUsdCash: number
  startUsdCard: number
  defaultRate?: number
  homeCurrency?: string
}): Promise<Settings> {
  if (!(v.startUsdCash >= 0) || !(v.startUsdCard >= 0)) throw new LedgerError('Starting balances must be zero or more.')
  const s: Settings = {
    ...(await getSettings()),
    onboarded: true,
    startUsdCash: round2(v.startUsdCash),
    startUsdCard: round2(v.startUsdCard),
    startThbCash: 0,
    homeCurrency: (v.homeCurrency || 'USD').toUpperCase(),
  }
  if (v.defaultRate && v.defaultRate > 0) {
    s.defaultRate = v.defaultRate
    s.cardRate = v.defaultRate
  }
  await getDb().settings.put(s)
  return s
}

/** Update settings. Changing starting balances is validated against the ledger. */
export async function updateSettings(patch: Partial<Omit<Settings, 'id'>>): Promise<Settings> {
  const db = getDb()
  return db.transaction('rw', db.settings, db.transactions, async () => {
    const cur = await getSettings()
    const next: Settings = { ...cur, ...patch, id: 'main' }
    for (const k of ['startUsdCash', 'startUsdCard', 'startThbCash'] as const) {
      if (!(typeof next[k] === 'number' && isFinite(next[k]) && next[k] >= 0)) throw new LedgerError('Starting balances must be zero or more.')
      next[k] = round2(next[k])
    }
    if (!(next.defaultRate > 0) || !(next.cardRate > 0)) throw new LedgerError('Exchange rates must be greater than zero.')
    next.homeCurrency = (next.homeCurrency || 'USD').toUpperCase()
    try {
      new Intl.NumberFormat('en-US', { style: 'currency', currency: next.homeCurrency })
    } catch {
      throw new LedgerError('Unknown currency.')
    }
    const txs = await db.transactions.toArray()
    assertNoNegative(computeBalances(cur, txs), computeBalances(next, txs))
    await db.settings.put(next)
    return next
  })
}

export async function listTransactions(): Promise<Transaction[]> {
  const txs = await getDb().transactions.toArray()
  return sortTx(txs)
}

export function sortTx(txs: Transaction[]): Transaction[] {
  return txs.sort((a, b) => b.date - a.date || b.createdAt - a.createdAt)
}

export async function getBalances(): Promise<Balances> {
  const db = getDb()
  const [s, txs] = await Promise.all([getSettings(), db.transactions.toArray()])
  return computeBalances(s, txs)
}

export async function addTransaction(input: TxInput): Promise<Transaction> {
  const db = getDb()
  return db.transaction('rw', db.settings, db.transactions, async () => {
    const [s, txs] = await Promise.all([getSettings(), db.transactions.toArray()])
    const tx = buildTransaction(input)
    applyChange(s, txs, { upsert: tx })
    await db.transactions.add(tx)
    await rememberRates(s, tx)
    return tx
  })
}

/**
 * Edit a historical transaction. Because balances are derived from the ledger,
 * replacing the entry removes its old impact and applies the new one once.
 */
export async function updateTransaction(id: string, input: TxInput): Promise<Transaction> {
  const db = getDb()
  return db.transaction('rw', db.settings, db.transactions, async () => {
    const existing = await db.transactions.get(id)
    if (!existing) throw new LedgerError('This transaction no longer exists.')
    const [s, txs] = await Promise.all([getSettings(), db.transactions.toArray()])
    const tx = buildTransaction(input, existing)
    applyChange(s, txs, { upsert: tx })
    await db.transactions.put(tx)
    return tx
  })
}

export async function deleteTransaction(id: string): Promise<void> {
  const db = getDb()
  await db.transaction('rw', db.settings, db.transactions, async () => {
    const [s, txs] = await Promise.all([getSettings(), db.transactions.toArray()])
    if (!txs.some((t) => t.id === id)) return
    applyChange(s, txs, { removeId: id })
    await db.transactions.delete(id)
  })
}

/** Remember last used rates as defaults for the next entry (speeds up entry). */
async function rememberRates(s: Settings, tx: Transaction) {
  if (!tx.rate) return
  if (tx.type === 'exchange' && tx.rate !== s.defaultRate) await getDb().settings.put({ ...s, defaultRate: tx.rate })
  if (tx.type === 'expense' && tx.method === 'card' && tx.rate !== s.cardRate) await getDb().settings.put({ ...s, cardRate: tx.rate })
}

// ---------------------------------------------------------------- backups

export interface Backup {
  app: typeof BACKUP_APP_ID
  schema: number
  exportedAt: string
  appVersion: string
  settings: Settings
  balances: Balances
  transactions: Transaction[]
}

export async function exportBackup(appVersion = 'dev'): Promise<Backup> {
  const db = getDb()
  return db.transaction('r', db.settings, db.transactions, async () => {
    const [settings, txs] = await Promise.all([getSettings(), db.transactions.toArray()])
    return {
      app: BACKUP_APP_ID,
      schema: BACKUP_SCHEMA,
      exportedAt: new Date().toISOString(),
      appVersion,
      settings,
      balances: computeBalances(settings, txs),
      transactions: sortTx(txs),
    }
  })
}

const num = (v: unknown) => typeof v === 'number' && isFinite(v)

export function validateBackup(data: unknown): Backup {
  const d = data as Partial<Backup> | null
  if (!d || typeof d !== 'object' || d.app !== BACKUP_APP_ID) throw new LedgerError('This file is not a Thailand Wallet backup.')
  if (typeof d.schema !== 'number' || d.schema > BACKUP_SCHEMA) throw new LedgerError('This backup was made by a newer version of the app.')
  if (!d.settings || !Array.isArray(d.transactions)) throw new LedgerError('The backup file is incomplete.')
  const ids = new Set<string>()
  for (const t of d.transactions) {
    const ok =
      t &&
      typeof t.id === 'string' &&
      ['exchange', 'expense', 'usd_topup', 'adjustment'].includes(t.type) &&
      num(t.date) &&
      num(t.amount) &&
      num(t.usdCashDelta) &&
      num(t.usdCardDelta) &&
      num(t.thbCashDelta)
    if (!ok) throw new LedgerError('The backup contains an invalid transaction.')
    if (ids.has(t.id)) throw new LedgerError('The backup contains duplicate transactions.')
    ids.add(t.id)
  }
  const s = d.settings
  if (!num(s.startUsdCash) || !num(s.startUsdCard)) throw new LedgerError('The backup settings are invalid.')
  return d as Backup
}

/** Replace ALL local data with the backup (atomic: all or nothing). */
export async function importBackup(data: unknown): Promise<{ count: number; balances: Balances }> {
  const b = validateBackup(data)
  const settings: Settings = { ...defaultSettings(), ...b.settings, id: 'main', onboarded: true }
  const txs = b.transactions.map((t) => ({
    ...t,
    description: t.description ?? '',
    createdAt: num(t.createdAt) ? t.createdAt : t.date,
    updatedAt: num(t.updatedAt) ? t.updatedAt : t.date,
  }))
  const db = getDb()
  await db.transaction('rw', db.settings, db.transactions, async () => {
    await db.transactions.clear()
    await db.settings.clear()
    await db.settings.put(settings)
    await db.transactions.bulkPut(txs)
  })
  return { count: txs.length, balances: computeBalances(settings, txs) }
}

export async function resetAll(): Promise<void> {
  const db = getDb()
  await db.transaction('rw', db.settings, db.transactions, async () => {
    await db.transactions.clear()
    await db.settings.clear()
  })
}

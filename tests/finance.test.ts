import 'fake-indexeddb/auto'
import { beforeAll, describe, expect, it } from 'vitest'
import { getDb, setDb, WalletDB } from '../src/lib/db'
import {
  addTransaction,
  completeOnboarding,
  deleteTransaction,
  exportBackup,
  getBalances,
  getSettings,
  importBackup,
  listTransactions,
  resetAll,
  updateSettings,
  updateTransaction,
} from '../src/lib/repo'
import { transactionToInput, exchangeThbReceived } from '../src/lib/ledger'
import { exchangeStats, overview, spendingStats } from '../src/lib/stats'
import { transactionsToCsv } from '../src/lib/csv'
import { fmtHome, homeCode, setHomeCurrency } from '../src/lib/money'
import { walletLabel } from '../src/lib/types'
import type { ExpenseInput } from '../src/lib/types'

const T0 = new Date('2026-12-10T10:00:00').getTime()
const H = 3_600_000

// The scenarios run sequentially and build on each other, exactly as in the spec.
describe('Thailand Wallet – required financial scenarios', () => {
  let dinnerId = ''
  let cardId = ''

  beforeAll(async () => {
    setDb(new WalletDB('tw-test-scenarios'))
    await getDb().delete()
    setDb(new WalletDB('tw-test-scenarios'))
  })

  it('TEST 1: initialization', async () => {
    await completeOnboarding({ startUsdCash: 1500, startUsdCard: 1000 })
    expect(await getBalances()).toEqual({ usdCash: 1500, usdCard: 1000, thbCash: 0 })
    expect((await getSettings()).onboarded).toBe(true)
  })

  it('TEST 2: exchange $300 at 33.50 with ฿50 fee', async () => {
    expect(exchangeThbReceived(300, 33.5, 50)).toBe(10000)
    const tx = await addTransaction({ type: 'exchange', date: T0, usd: 300, rate: 33.5, feeThb: 50 })
    expect(tx.thbCashDelta).toBe(10000)
    expect(tx.rate).toBe(33.5)
    expect(tx.feeThb).toBe(50)
    const b = await getBalances()
    expect(b.usdCash).toBe(1200)
    expect(b.thbCash).toBe(10000)
    expect(b.usdCard).toBe(1000)
  })

  it('TEST 3: cash expense ฿650 dinner', async () => {
    const tx = await addTransaction({
      type: 'expense', date: T0 + H, thb: 650, method: 'cash', category: 'Food', description: 'Dinner',
    })
    dinnerId = tx.id
    expect((await getBalances()).thbCash).toBe(9350)
  })

  it('TEST 4: card expense ฿3,350 at 33.50', async () => {
    const tx = await addTransaction({
      type: 'expense', date: T0 + 2 * H, thb: 3350, method: 'card', category: 'Shopping', rate: 33.5,
    })
    cardId = tx.id
    expect(tx.usdEstimate).toBe(100)
    const b = await getBalances()
    expect(b.usdCard).toBe(900)
    expect(b.thbCash).toBe(9350) // card spend must not touch cash
    expect(b.usdCash).toBe(1200)
  })

  it('TEST 5: add $260 USD cash from GBP exchange', async () => {
    await addTransaction({ type: 'usd_topup', date: T0 + 3 * H, usd: 260, description: '£200 exchanged' })
    expect((await getBalances()).usdCash).toBe(1460)
  })

  it('TEST 6: delete the ฿650 dinner', async () => {
    await deleteTransaction(dinnerId)
    const b = await getBalances()
    expect(b.thbCash).toBe(10000)
    expect(b).toEqual({ usdCash: 1460, usdCard: 900, thbCash: 10000 })
    expect((await listTransactions()).find((t) => t.id === dinnerId)).toBeUndefined()
  })

  it('TEST 7: persistence – close and reopen the database', async () => {
    const before = await listTransactions()
    getDb().close()
    setDb(new WalletDB('tw-test-scenarios')) // brand new connection, no in-memory state
    expect(await getBalances()).toEqual({ usdCash: 1460, usdCard: 900, thbCash: 10000 })
    expect(await listTransactions()).toEqual(before)
    expect((await getSettings()).startUsdCash).toBe(1500)
  })

  it('TEST 9: edit a historical transaction – old impact reversed, new applied once', async () => {
    // Card purchase ฿3,350 -> change to ฿6,700 with actual bank charge override $201.37
    const old = (await listTransactions()).find((t) => t.id === cardId)!
    const input = transactionToInput(old) as ExpenseInput
    await updateTransaction(cardId, { ...input, thb: 6700, usdCharged: 201.37 })
    let b = await getBalances()
    expect(b.usdCard).toBe(798.63) // 1000 - 201.37, NOT 900 - 201.37
    // Edit it again (twice must still apply exactly once)
    await updateTransaction(cardId, { ...input, thb: 6700, usdCharged: 201.37 })
    expect((await getBalances()).usdCard).toBe(798.63)
    // Switch it from card to cash: card restored, THB cash reduced
    await updateTransaction(cardId, { ...input, method: 'cash', thb: 500 })
    b = await getBalances()
    expect(b).toEqual({ usdCash: 1460, usdCard: 1000, thbCash: 9500 })
    // Edit the exchange: $300 @ 33.5 fee 50 -> $200 @ 34 fee 0
    const exch = (await listTransactions()).find((t) => t.type === 'exchange')!
    await updateTransaction(exch.id, { type: 'exchange', date: exch.date, usd: 200, rate: 34, feeThb: 0 })
    b = await getBalances()
    expect(b.usdCash).toBe(1560) // 1500 - 200 + 260
    expect(b.thbCash).toBe(6300) // 6800 - 500
    expect(await listTransactions()).toHaveLength(3)
  })

  it('TEST 10: backup export → clear → restore', async () => {
    const backup = JSON.parse(JSON.stringify(await exportBackup('test')))
    const txBefore = await listTransactions()
    const balBefore = await getBalances()
    expect(backup.balances).toEqual(balBefore)
    await resetAll()
    expect(await listTransactions()).toHaveLength(0)
    expect((await getSettings()).onboarded).toBe(false)
    const res = await importBackup(backup)
    expect(res.count).toBe(txBefore.length)
    expect(await getBalances()).toEqual(balBefore)
    expect(await listTransactions()).toEqual(txBefore)
    expect((await getSettings()).onboarded).toBe(true)
  })
})

describe('Safety rules', () => {
  beforeAll(async () => {
    setDb(new WalletDB('tw-test-safety'))
    await getDb().delete()
    setDb(new WalletDB('tw-test-safety'))
    await completeOnboarding({ startUsdCash: 100, startUsdCard: 50 })
  })

  it('blocks expenses larger than THB cash', async () => {
    await expect(
      addTransaction({ type: 'expense', date: T0, thb: 1, method: 'cash', category: 'Food' }),
    ).rejects.toThrow(/Not enough THB Cash/)
    expect(await listTransactions()).toHaveLength(0)
  })

  it('blocks exchanging more USD than available', async () => {
    await expect(addTransaction({ type: 'exchange', date: T0, usd: 100.01, rate: 33, feeThb: 0 })).rejects.toThrow(/USD Cash/)
  })

  it('blocks card spend beyond card balance, allows exact balance', async () => {
    await expect(
      addTransaction({ type: 'expense', date: T0, thb: 1700, method: 'card', category: 'Food', rate: 34, usdCharged: 50.01 }),
    ).rejects.toThrow(/USD Card/)
    await addTransaction({ type: 'expense', date: T0, thb: 1700, method: 'card', category: 'Food', rate: 34 })
    expect((await getBalances()).usdCard).toBe(0)
  })

  it('blocks deleting an exchange whose baht was already spent', async () => {
    const ex = await addTransaction({ type: 'exchange', date: T0, usd: 10, rate: 30, feeThb: 0 })
    await addTransaction({ type: 'expense', date: T0 + 1, thb: 200, method: 'cash', category: 'Food' })
    await expect(deleteTransaction(ex.id)).rejects.toThrow(/THB Cash/)
    expect((await getBalances()).thbCash).toBe(100)
  })

  it('blocks lowering a starting balance below what was spent', async () => {
    await expect(updateSettings({ startUsdCard: 10 })).rejects.toThrow(/USD Card/)
    await updateSettings({ startUsdCard: 80 })
    expect((await getBalances()).usdCard).toBe(30)
  })

  it('rejects invalid input', async () => {
    await expect(addTransaction({ type: 'exchange', date: T0, usd: 0, rate: 33, feeThb: 0 })).rejects.toThrow()
    await expect(addTransaction({ type: 'exchange', date: T0, usd: 1, rate: 33, feeThb: 40 })).rejects.toThrow(/fee/i)
    await expect(addTransaction({ type: 'usd_topup', date: T0, usd: -5 })).rejects.toThrow()
    await expect(importBackup({ app: 'other' })).rejects.toThrow(/not a Thailand Wallet backup/)
  })

  it('adjustments change only the chosen wallet', async () => {
    const before = await getBalances()
    await addTransaction({ type: 'adjustment', date: T0, wallet: 'thbCash', amount: -40, description: 'Lost coins' })
    const after = await getBalances()
    expect(after.thbCash).toBe(before.thbCash - 40)
    expect(after.usdCash).toBe(before.usdCash)
  })
})

describe('Statistics', () => {
  it('weighted average exchange rate and spending stats', async () => {
    setDb(new WalletDB('tw-test-stats'))
    await getDb().delete()
    setDb(new WalletDB('tw-test-stats'))
    await completeOnboarding({ startUsdCash: 1000, startUsdCard: 500 })
    const d1 = new Date('2026-12-10T12:00:00').getTime()
    const d3 = new Date('2026-12-12T12:00:00').getTime()
    await addTransaction({ type: 'exchange', date: d1, usd: 100, rate: 33, feeThb: 0 })
    await addTransaction({ type: 'exchange', date: d1, usd: 300, rate: 34, feeThb: 100 })
    await addTransaction({ type: 'expense', date: d1, thb: 1000, method: 'cash', category: 'Food' })
    await addTransaction({ type: 'expense', date: d3, thb: 2000, method: 'card', category: 'Shopping', rate: 34 })
    const txs = await listTransactions()
    const ex = exchangeStats(txs)
    expect(ex.weightedRate).toBeCloseTo(33.75, 6) // (100*33 + 300*34)/400
    expect(ex.effectiveRate).toBeCloseTo((3300 + 10100) / 400, 6)
    expect(ex.fees).toBe(100)
    const s = spendingStats(txs, {}, d3)
    expect(s.total).toBe(3000)
    expect(s.cash).toBe(1000)
    expect(s.card).toBe(2000)
    expect(s.days).toBe(3)
    expect(s.avgDaily).toBe(1000)
    expect(s.daily.map((d) => d.total)).toEqual([1000, 0, 2000])
    expect(s.daily.at(-1)!.cumulative).toBe(3000)
    expect(s.byCategory[0]).toMatchObject({ name: 'Shopping', value: 2000 })
    const o = overview(await getSettings(), txs, d3)
    expect(o.balances.thbCash).toBe(12400)
    expect(o.txCount).toBe(4)
    const csv = transactionsToCsv(txs)
    expect(csv.split('\r\n')[0]).toContain('USD Impact')
    expect(csv.trim().split('\r\n')).toHaveLength(5)
  })
})

describe('Home currency', () => {
  it('defaults to USD and existing data keeps working', async () => {
    setDb(new WalletDB('tw-test-currency'))
    await getDb().delete()
    setDb(new WalletDB('tw-test-currency'))
    expect((await getSettings()).homeCurrency).toBe('USD')
    expect(homeCode()).toBe('USD')
    expect(fmtHome(1460)).toBe('$1,460.00')
  })

  it('stores the chosen currency and relabels wallets, without changing any amounts', async () => {
    await completeOnboarding({ startUsdCash: 1500, startUsdCard: 1000, defaultRate: 38, homeCurrency: 'eur' })
    const s = await getSettings()
    expect(s.homeCurrency).toBe('EUR')
    setHomeCurrency(s.homeCurrency)
    expect(fmtHome(1500)).toBe('€1,500.00')
    expect(walletLabel('usdCash')).toBe('EUR Cash')
    expect(walletLabel('usdCard')).toBe('EUR Card')
    await addTransaction({ type: 'exchange', date: T0, usd: 300, rate: 38, feeThb: 0 })
    expect(await getBalances()).toEqual({ usdCash: 1200, usdCard: 1000, thbCash: 11400 })
    await expect(addTransaction({ type: 'exchange', date: T0, usd: 5000, rate: 38, feeThb: 0 })).rejects.toThrow(/Not enough EUR Cash/)
    const csv = transactionsToCsv(await listTransactions())
    expect(csv).toContain('EUR Cash Impact')
    expect(csv).toContain(',EUR,')
    await updateSettings({ homeCurrency: 'GBP' })
    expect(await getBalances()).toEqual({ usdCash: 1200, usdCard: 1000, thbCash: 11400 })
    await expect(updateSettings({ homeCurrency: 'XYZ1' })).rejects.toThrow(/Unknown currency/)
    // backups carry the currency
    const b = await exportBackup('t')
    expect(b.settings.homeCurrency).toBe('GBP')
    setHomeCurrency('USD')
  })

  it('adding extra cash via starting balance (e.g. GBP exchanged → +260)', async () => {
    setDb(new WalletDB('tw-test-extra'))
    await getDb().delete()
    setDb(new WalletDB('tw-test-extra'))
    await completeOnboarding({ startUsdCash: 1500, startUsdCard: 1000 })
    await addTransaction({ type: 'exchange', date: T0, usd: 300, rate: 33.5, feeThb: 50 })
    await updateSettings({ startUsdCash: 1500 + 260 })
    expect(await getBalances()).toEqual({ usdCash: 1460, usdCard: 1000, thbCash: 10000 })
  })
})

describe('Currency picker list', () => {
  it('only offers current currencies', async () => {
    const { allCurrencies, COMMON_CURRENCIES, currencyName } = await import('../src/lib/currency')
    const list = allCurrencies()
    expect(new Set(list).size).toBe(list.length)
    expect(list.slice(0, COMMON_CURRENCIES.length)).toEqual(COMMON_CURRENCIES)
    for (const old of ['HRK', 'BGN', 'SLL', 'ZWL', 'ANG', 'CUC', 'DEM', 'FRF', 'ITL', 'LTL', 'LVL', 'EEK', 'VEF', 'XAU', 'XXX', 'USN', 'THB'])
      expect(list).not.toContain(old)
    expect(COMMON_CURRENCIES).not.toContain('ILS')
    for (const c of list) expect(() => new Intl.NumberFormat('en-US', { style: 'currency', currency: c })).not.toThrow()
    expect(currencyName('EUR')).toBe('Euro')
  })
})

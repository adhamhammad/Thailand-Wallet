import type { Transaction } from './types'
import { currencyCode, TYPE_LABEL } from './types'
import { homeCode } from './money'

const esc = (v: unknown): string => {
  const s = v == null ? '' : String(v)
  // Guard against spreadsheet formula injection and quote when needed
  const safe = /^[=+\-@\t\r]/.test(s) && isNaN(Number(s)) ? `'${s}` : s
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function transactionsToCsv(txs: readonly Transaction[]): string {
  const H = homeCode()
  const header = [
    'ID',
    'Date',
    'Type',
    'Description',
    'Category',
    'Payment Method',
    'Amount',
    'Currency',
    `Rate (THB/${H})`,
    'Fee (THB)',
    `${H} Cash Impact`,
    `${H} Card Impact`,
    `${H} Impact`,
    'THB Impact',
  ]
  const rows = [...txs]
    .sort((a, b) => a.date - b.date)
    .map((t) => [
      t.id,
      new Date(t.date).toISOString(),
      TYPE_LABEL[t.type],
      t.description,
      t.category ?? '',
      t.method ?? '',
      t.amount.toFixed(2),
      currencyCode(t.currency),
      t.rate ?? '',
      t.feeThb ?? '',
      t.usdCashDelta.toFixed(2),
      t.usdCardDelta.toFixed(2),
      (t.usdCashDelta + t.usdCardDelta).toFixed(2),
      t.thbCashDelta.toFixed(2),
    ])
  return [header, ...rows].map((r) => r.map(esc).join(',')).join('\r\n') + '\r\n'
}

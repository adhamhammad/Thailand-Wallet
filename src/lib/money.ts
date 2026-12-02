/** Money helpers. All arithmetic on balances is done in integer cents/satang. */

export const toCents = (n: number): number => Math.round(n * 100 + (n >= 0 ? 1e-9 : -1e-9))
export const round2 = (n: number): number => toCents(n) / 100

export function sumMoney(values: number[]): number {
  let c = 0
  for (const v of values) c += toCents(v)
  return c / 100
}

// ---- Home currency (the currency of the "cash" and "card" wallets).
// Internally those wallets keep their original names (usdCash / usdCard and
// currency 'USD' on transactions) so existing data never needs migrating; the
// label and symbol shown to the user come from the selected home currency.
let HOME = 'USD'
let homeFmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
let homeSymbol = '$'

export function setHomeCurrency(code: string | undefined): void {
  const c = (code || 'USD').toUpperCase()
  if (c === HOME) return
  try {
    homeFmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: c })
    homeSymbol = homeFmt.formatToParts(0).find((p) => p.type === 'currency')?.value ?? c
    HOME = c
  } catch {
    /* unknown code - keep previous */
  }
}

/** ISO code of the home currency, e.g. "USD", "EUR". */
export const homeCode = (): string => HOME
/** Symbol of the home currency, e.g. "$", "€", "£", "CA$". */
export const homeSym = (): string => homeSymbol

export function fmtHome(n: number): string {
  const v = round2(n)
  return homeFmt.format(Object.is(v, -0) ? 0 : v)
}

export function fmtTHB(n: number, opts: { decimals?: boolean } = {}): string {
  const v = round2(n)
  const showDec = opts.decimals ?? !Number.isInteger(v)
  const s = Math.abs(v).toLocaleString('en-US', {
    minimumFractionDigits: showDec ? 2 : 0,
    maximumFractionDigits: showDec ? 2 : 0,
  })
  return `${v < 0 ? '−' : ''}฿${s}`
}

export function fmtSigned(n: number, currency: 'USD' | 'THB'): string {
  if (round2(n) === 0) return currency === 'USD' ? fmtHome(0) : fmtTHB(0)
  const body = currency === 'USD' ? fmtHome(Math.abs(n)) : fmtTHB(Math.abs(n))
  return `${n > 0 ? '+' : '−'}${body}`
}

export function fmtRate(n: number | undefined): string {
  if (n === undefined || !isFinite(n)) return '—'
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
}

/** Parse user-typed amounts like "1,234.50". Returns NaN for empty/invalid. */
export function parseAmount(s: string | number | null | undefined): number {
  if (typeof s === 'number') return s
  if (s == null) return NaN
  let t = s.replace(/[\s฿$]/g, '').trim()
  // iOS decimal keypads in some regions type "," as the decimal separator.
  if (t.includes(',')) {
    const parts = t.split(',')
    if (!t.includes('.') && parts.length === 2 && parts[1].length !== 3) t = parts.join('.')
    else t = parts.join('')
  }
  if (t === '' || !/^-?\d*\.?\d*$/.test(t)) return NaN
  return Number(t)
}

/** Currencies offered first in the picker; the rest follow alphabetically. */
export const COMMON_CURRENCIES = [
  'USD', 'EUR', 'GBP', 'AUD', 'CAD', 'CHF', 'NZD', 'SGD', 'HKD', 'JPY', 'CNY',
  'KRW', 'INR', 'AED', 'SEK', 'NOK', 'DKK', 'PLN', 'ZAR', 'MYR', 'BRL', 'MXN',
]

/**
 * Currencies in active circulation today (ISO 4217, as of 2026). Excludes
 * retired codes (e.g. HRK, BGN, SLL, ZWL, ANG, CUC), funds/metals/test codes,
 * and currencies that exist on paper but are not used day to day (e.g. SVC).
 * THB is excluded because it is the app's local currency.
 */
const CURRENT_CURRENCIES = [
  'AED', 'AFN', 'ALL', 'AMD', 'AOA', 'ARS', 'AUD', 'AWG', 'AZN', 'BAM', 'BBD', 'BDT', 'BHD', 'BIF',
  'BMD', 'BND', 'BOB', 'BRL', 'BSD', 'BTN', 'BWP', 'BYN', 'BZD', 'CAD', 'CDF', 'CHF', 'CLP', 'CNY',
  'COP', 'CRC', 'CUP', 'CVE', 'CZK', 'DJF', 'DKK', 'DOP', 'DZD', 'EGP', 'ERN', 'ETB', 'EUR', 'FJD',
  'FKP', 'GBP', 'GEL', 'GHS', 'GIP', 'GMD', 'GNF', 'GTQ', 'GYD', 'HKD', 'HNL', 'HTG', 'HUF', 'IDR',
  'ILS', 'INR', 'IQD', 'IRR', 'ISK', 'JMD', 'JOD', 'JPY', 'KES', 'KGS', 'KHR', 'KMF', 'KPW', 'KRW',
  'KWD', 'KYD', 'KZT', 'LAK', 'LBP', 'LKR', 'LRD', 'LSL', 'LYD', 'MAD', 'MDL', 'MGA', 'MKD', 'MMK',
  'MNT', 'MOP', 'MRU', 'MUR', 'MVR', 'MWK', 'MXN', 'MYR', 'MZN', 'NAD', 'NGN', 'NIO', 'NOK', 'NPR',
  'NZD', 'OMR', 'PAB', 'PEN', 'PGK', 'PHP', 'PKR', 'PLN', 'PYG', 'QAR', 'RON', 'RSD', 'RUB', 'RWF',
  'SAR', 'SBD', 'SCR', 'SDG', 'SEK', 'SGD', 'SHP', 'SLE', 'SOS', 'SRD', 'SSP', 'STN', 'SYP', 'SZL',
  'TJS', 'TMT', 'TND', 'TOP', 'TRY', 'TTD', 'TWD', 'TZS', 'UAH', 'UGX', 'USD', 'UYU', 'UZS', 'VES',
  'VND', 'VUV', 'WST', 'XAF', 'XCD', 'XCG', 'XOF', 'XPF', 'YER', 'ZAR', 'ZMW', 'ZWG',
]

export function allCurrencies(): string[] {
  const rest = CURRENT_CURRENCIES.filter((c) => !COMMON_CURRENCIES.includes(c))
  return [...COMMON_CURRENCIES, ...rest]
}

/** Friendly names for codes some phones don't know yet. */
const FALLBACK_NAMES: Record<string, string> = {
  XCG: 'Caribbean Guilder',
  ZWG: 'Zimbabwe Gold',
  SLE: 'Sierra Leonean Leone',
  VES: 'Venezuelan Bolívar',
}

let names: Intl.DisplayNames | null = null
export function currencyName(code: string): string {
  try {
    names ??= new Intl.DisplayNames(['en'], { type: 'currency' })
    const n = names.of(code)
    if (n && n !== code) return n.replace(/\s*\(\d{4}[^)]*\)$/, '') // strip "(2018)"-style year suffixes
  } catch {
    /* fall through */
  }
  return FALLBACK_NAMES[code] ?? code
}

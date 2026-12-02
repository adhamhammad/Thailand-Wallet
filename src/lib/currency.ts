/** Currencies offered first in the picker; the rest follow alphabetically. */
export const COMMON_CURRENCIES = [
  'USD', 'EUR', 'GBP', 'ILS', 'AUD', 'CAD', 'CHF', 'NZD', 'SGD', 'HKD', 'JPY', 'CNY',
  'KRW', 'INR', 'AED', 'SEK', 'NOK', 'DKK', 'PLN', 'ZAR', 'MYR', 'BRL', 'MXN',
]

export function allCurrencies(): string[] {
  let all: string[] = []
  try {
    all = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('currency') ?? []
  } catch {
    all = []
  }
  const rest = all.filter((c) => !COMMON_CURRENCIES.includes(c)).sort()
  // THB is the local currency of this app, not a home currency.
  return [...COMMON_CURRENCIES, ...rest].filter((c) => c !== 'THB')
}

let names: Intl.DisplayNames | null = null
export function currencyName(code: string): string {
  try {
    names ??= new Intl.DisplayNames(['en'], { type: 'currency' })
    return names.of(code) ?? code
  } catch {
    return code
  }
}

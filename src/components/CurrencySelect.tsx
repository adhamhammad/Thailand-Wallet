import { useMemo } from 'react'
import { allCurrencies, COMMON_CURRENCIES, currencyName } from '../lib/currency'
import { inputCls } from './ui'

export function CurrencySelect({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  const list = useMemo(() => allCurrencies(), [])
  const common = list.filter((c) => COMMON_CURRENCIES.includes(c))
  const rest = list.filter((c) => !COMMON_CURRENCIES.includes(c))
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={inputCls + ' appearance-none'} aria-label="Home currency">
      <optgroup label="Popular">
        {common.map((c) => (
          <option key={c} value={c}>
            {c} – {currencyName(c)}
          </option>
        ))}
      </optgroup>
      {rest.length > 0 && (
        <optgroup label="All currencies">
          {rest.map((c) => (
            <option key={c} value={c}>
              {c} – {currencyName(c)}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  )
}

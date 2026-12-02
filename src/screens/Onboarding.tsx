import { useRef, useState } from 'react'
import { fmtHome, homeCode, homeSym, parseAmount, setHomeCurrency } from '../lib/money'
import { CurrencySelect } from '../components/CurrencySelect'
import { completeOnboarding, importBackup, validateBackup } from '../lib/repo'
import { errorMessage } from '../lib/hooks'
import { Button, Field, NumberInput, useToast } from '../components/ui'
import { IconShield } from '../components/icons'

export function Onboarding() {
  const toast = useToast()
  const [cash, setCash] = useState('')
  const [card, setCard] = useState('')
  const [rate, setRate] = useState('33.50')
  const [currency, setCurrency] = useState(homeCode())
  const changeCurrency = (c: string) => {
    setHomeCurrency(c)
    setCurrency(c)
    // 33.50 is a USD rate; don't pre-fill a misleading rate for other currencies
    if (c !== 'USD' && rate === '33.50') setRate('')
    if (c === 'USD' && rate === '') setRate('33.50')
  }
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const c = cash.trim() === '' ? 0 : parseAmount(cash)
  const k = card.trim() === '' ? 0 : parseAmount(card)
  const r = parseAmount(rate)
  const ok = c >= 0 && k >= 0 && r > 0 && (cash.trim() !== '' || card.trim() !== '')

  return (
    <div className="pt-safe pb-safe mx-auto flex min-h-[100dvh] max-w-lg flex-col px-5">
      <div className="flex-1">
        <div className="mt-8 flex h-16 w-16 items-center justify-center rounded-[20px] border border-accent/30 bg-gradient-to-br from-[var(--hero-a)] to-[var(--hero-b)] text-[30px] font-bold text-white">
          ฿
        </div>
        <h1 className="mt-6 text-[32px] font-semibold leading-tight tracking-tight">Welcome to<br />Thailand Wallet</h1>
        <p className="mt-3 text-[16px] leading-relaxed text-muted">
          Track your cash, your bank card and Thai Baht in one place. Choose your home currency and enter what you're starting the trip with.
        </p>

        <Field label="Home currency" hint="The currency of the cash you bring and of your bank card.">
          <CurrencySelect value={currency} onChange={changeCurrency} />
        </Field>
        <Field label={`Starting ${currency} cash`} hint="Physical cash you're carrying.">
          <NumberInput value={cash} onChange={setCash} prefix={homeSym()} placeholder="0.00" />
        </Field>
        <Field label={`Starting ${currency} card balance`} hint="Available balance on your bank card.">
          <NumberInput value={card} onChange={setCard} prefix={homeSym()} placeholder="0.00" />
        </Field>
        <Field label="Typical exchange rate" hint="Used to pre-fill forms. You'll enter the real rate for each exchange.">
          <NumberInput value={rate} onChange={setRate} suffix={`THB / ${currency}`} placeholder="e.g. 33.50" />
        </Field>

        <div className="mt-5 flex gap-3 rounded-2xl border border-line bg-surface p-4 text-[13px] leading-relaxed text-muted">
          <span className="text-accent"><IconShield size={20} /></span>
          <span>THB cash starts at ฿0 and grows when you record exchanges. You can change your starting balances later in Settings. Your data never leaves this device.</span>
        </div>
      </div>

      <div className="sticky bottom-0 bg-gradient-to-t from-bg via-bg to-bg/0 pb-4 pt-6">
        <Button
          className="w-full"
          disabled={!ok || busy}
          onClick={async () => {
            setBusy(true)
            try {
              await completeOnboarding({ startUsdCash: c, startUsdCard: k, defaultRate: r, homeCurrency: currency })
              toast(`Wallet ready · ${fmtHome(c + k)} total`)
            } catch (e) {
              toast(errorMessage(e), 'error')
              setBusy(false)
            }
          }}
        >
          Start my trip
        </Button>
        <Button variant="ghost" className="mt-1 w-full" onClick={() => fileRef.current?.click()}>
          Restore from a backup
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            if (!f) return
            try {
              const data = JSON.parse(await f.text())
              validateBackup(data)
              const res = await importBackup(data)
              toast(`Backup restored · ${res.count} transactions`)
            } catch (err) {
              toast(err instanceof SyntaxError ? 'That file is not valid JSON.' : errorMessage(err), 'error')
            }
          }}
        />
      </div>
    </div>
  )
}

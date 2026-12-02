import { useRef, useState } from 'react'
import { fmtUSD, parseAmount } from '../lib/money'
import { completeOnboarding, importBackup, validateBackup } from '../lib/repo'
import { errorMessage } from '../lib/hooks'
import { Button, Field, NumberInput, useToast } from '../components/ui'
import { IconShield } from '../components/icons'

export function Onboarding() {
  const toast = useToast()
  const [cash, setCash] = useState('')
  const [card, setCard] = useState('')
  const [rate, setRate] = useState('33.50')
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
          Track your USD cash, USD card and Thai Baht in one place. Enter what you're starting the trip with.
        </p>

        <Field label="Starting USD cash" hint="Physical US dollars you're carrying.">
          <NumberInput value={cash} onChange={setCash} prefix="$" placeholder="0.00" autoFocus />
        </Field>
        <Field label="Starting USD card balance" hint="Available balance on your international card.">
          <NumberInput value={card} onChange={setCard} prefix="$" placeholder="0.00" />
        </Field>
        <Field label="Typical exchange rate" hint="Used to pre-fill forms. You'll enter the real rate for each exchange.">
          <NumberInput value={rate} onChange={setRate} suffix="THB / USD" />
        </Field>

        <div className="mt-5 flex gap-3 rounded-2xl border border-line bg-surface p-4 text-[13px] leading-relaxed text-muted">
          <span className="text-accent"><IconShield size={20} /></span>
          <span>THB cash starts at ฿0. Have GBP to exchange? Add the USD you receive later with “Add USD Cash”. Your data never leaves this device.</span>
        </div>
      </div>

      <div className="sticky bottom-0 bg-gradient-to-t from-bg via-bg to-bg/0 pb-4 pt-6">
        <Button
          className="w-full"
          disabled={!ok || busy}
          onClick={async () => {
            setBusy(true)
            try {
              await completeOnboarding({ startUsdCash: c, startUsdCard: k, defaultRate: r })
              toast(`Wallet ready · ${fmtUSD(c + k)} total`)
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

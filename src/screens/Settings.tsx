import { useEffect, useRef, useState, type ReactNode } from 'react'
import { fmtRate, fmtTHB, fmtHome, homeCode, homeSym, parseAmount } from '../lib/money'
import { CurrencySelect } from '../components/CurrencySelect'
import { currencyName } from '../lib/currency'
import { exportBackup, importBackup, resetAll, updateSettings, validateBackup } from '../lib/repo'
import { transactionsToCsv } from '../lib/csv'
import { errorMessage, saveFile } from '../lib/hooks'
import { requestPersistentStorage } from '../lib/db'
import type { PaymentMethod, Settings as S, Theme, Transaction } from '../lib/types'
import { DEFAULT_CATEGORIES } from '../lib/types'
import { Button, Card, ConfirmSheet, cx, Field, NumberInput, SectionTitle, Segmented, Sheet, TextInput, useToast } from '../components/ui'
import {
  IconChevron,
  IconClose,
  IconDownload,
  IconExchange,
  IconInfo,
  IconPalette,
  IconRefresh,
  IconShield,
  IconSliders,
  IconTag,
  IconTrash,
  IconUpload,
  IconDollar,
  IconCash,
} from '../components/icons'
import type { FormKind } from '../forms/TxForms'

const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')

export function Settings({
  settings,
  txs,
  open,
  checkUpdate,
}: {
  settings: S
  txs: Transaction[]
  open: (k: FormKind) => void
  checkUpdate: () => Promise<void>
}) {
  const toast = useToast()
  const [sheet, setSheet] = useState<null | 'balances' | 'rates' | 'currency' | 'categories' | 'reset' | 'import'>(null)
  const [pending, setPending] = useState<{ data: unknown; count: number; when: string } | null>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null))
  }, [])

  const doExport = async () => {
    try {
      const b = await exportBackup(__APP_VERSION__)
      const r = await saveFile(`thailand-wallet-backup-${stamp()}.json`, JSON.stringify(b, null, 2), 'application/json')
      if (r !== 'cancelled') toast(`Backup exported · ${b.transactions.length} transactions`)
    } catch (e) {
      toast(errorMessage(e), 'error')
    }
  }
  const doCsv = async () => {
    try {
      const r = await saveFile(`thailand-wallet-transactions-${stamp()}.csv`, transactionsToCsv(txs), 'text/csv')
      if (r !== 'cancelled') toast('CSV exported')
    } catch (e) {
      toast(errorMessage(e), 'error')
    }
  }
  const onFile = async (f: File | undefined) => {
    if (!f) return
    try {
      const data = JSON.parse(await f.text())
      const b = validateBackup(data)
      setPending({ data, count: b.transactions.length, when: new Date(b.exportedAt).toLocaleString('en-GB') })
      setSheet('import')
    } catch (e) {
      toast(e instanceof SyntaxError ? 'That file is not valid JSON.' : errorMessage(e), 'error')
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div className="px-4">
      <header className="px-1 pb-3 pt-2">
        <h1 className="text-[28px] font-semibold tracking-tight">Settings</h1>
      </header>

      <SectionTitle>Wallet</SectionTitle>
      <Group>
        <Item icon={<IconDollar size={20} />} label="Starting balances" value={fmtHome(settings.startUsdCash + settings.startUsdCard)} onClick={() => setSheet('balances')} />
        <Item icon={<IconCash size={20} />} label="Home currency" value={homeCode()} onClick={() => setSheet('currency')} />
        <Item icon={<IconExchange size={20} />} label="Exchange preferences" value={`${fmtRate(settings.defaultRate)} THB/${homeCode()}`} onClick={() => setSheet('rates')} />
        <Item icon={<IconTag size={20} />} label="Categories" value={`${DEFAULT_CATEGORIES.length + settings.customCategories.length}`} onClick={() => setSheet('categories')} />
        <Item icon={<IconSliders size={20} />} label="Adjust a balance" value="Correct cash or card" onClick={() => open('adjust')} />
      </Group>

      <SectionTitle>Appearance</SectionTitle>
      <Card className="p-3">
        <div className="mb-2 flex items-center gap-2 px-1 text-[15px]">
          <span className="text-accent"><IconPalette size={20} /></span> Theme
        </div>
        <Segmented<Theme>
          value={settings.theme}
          onChange={(theme) => updateSettings({ theme }).catch((e) => toast(errorMessage(e), 'error'))}
          options={[
            { value: 'auto', label: 'Auto' },
            { value: 'forest', label: 'Forest' },
            { value: 'midnight', label: 'Midnight' },
            { value: 'light', label: 'Light' },
          ]}
        />
      </Card>

      <SectionTitle>Backup & data</SectionTitle>
      <Group>
        <Item icon={<IconDownload size={20} />} label="Export backup (JSON)" value={`${txs.length} transactions`} onClick={doExport} />
        <Item icon={<IconUpload size={20} />} label="Import / restore backup" onClick={() => fileRef.current?.click()} />
        <Item icon={<IconDownload size={20} />} label="Export CSV" value="For spreadsheets" onClick={doCsv} />
      </Group>
      <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      <Card className="mt-3 flex gap-3 p-4">
        <span className={cx('mt-0.5', persisted ? 'text-accent' : 'text-warn')}><IconShield size={20} /></span>
        <div className="text-[13px] leading-relaxed text-muted">
          Your data is stored only on this device (IndexedDB) and is never uploaded.{' '}
          {persisted ? 'Persistent storage is enabled.' : (
            <>Export a backup regularly – Safari may clear website data if the app isn't used for weeks. {persisted === false && (
              <button type="button" className="font-medium text-accent underline" onClick={async () => setPersisted(await requestPersistentStorage())}>Request persistent storage</button>
            )}</>
          )}
        </div>
      </Card>

      <SectionTitle>Danger zone</SectionTitle>
      <Group>
        <Item icon={<IconTrash size={20} />} label="Reset application" danger onClick={() => setSheet('reset')} />
      </Group>

      <SectionTitle>About</SectionTitle>
      <Group>
        <Item icon={<IconInfo size={20} />} label="Version" value={`${__APP_VERSION__} · ${new Date(__BUILD_TIME__).toLocaleDateString('en-GB')}`} />
        <Item icon={<IconRefresh size={20} />} label="Check for updates" onClick={checkUpdate} />
      </Group>
      <p className="mt-4 px-2 text-center text-[12px] text-faint">Thailand Wallet · Private, offline-first travel finance 🇹🇭</p>

      <BalancesSheet open={sheet === 'balances'} settings={settings} onClose={() => setSheet(null)} />
      <RatesSheet open={sheet === 'rates'} settings={settings} onClose={() => setSheet(null)} />
      <CurrencySheet open={sheet === 'currency'} settings={settings} txCount={txs.length} onClose={() => setSheet(null)} />
      <CategoriesSheet open={sheet === 'categories'} settings={settings} txs={txs} onClose={() => setSheet(null)} />
      <ConfirmSheet
        open={sheet === 'import'}
        title="Restore backup?"
        confirmLabel="Restore"
        danger
        message={
          <>
            This will <b className="text-text">replace all current data</b> ({txs.length} transactions) with the backup from {pending?.when} containing{' '}
            {pending?.count} transactions. Consider exporting a backup of your current data first.
          </>
        }
        onClose={() => setSheet(null)}
        onConfirm={async () => {
          try {
            const r = await importBackup(pending?.data)
            toast(`Backup restored · ${r.count} transactions`)
            setSheet(null)
          } catch (e) {
            toast(errorMessage(e), 'error')
          }
        }}
      />
      <ConfirmSheet
        open={sheet === 'reset'}
        title="Reset everything?"
        danger
        confirmLabel="Erase all data"
        requireText="RESET"
        message={<>This permanently deletes all {txs.length} transactions and your starting balances from this device. Export a backup first if you might need it.</>}
        onClose={() => setSheet(null)}
        onConfirm={async () => {
          try {
            await resetAll()
            toast('All data erased')
          } catch (e) {
            toast(errorMessage(e), 'error')
          }
        }}
      />
    </div>
  )
}

function Group({ children }: { children: ReactNode }) {
  return <Card className="divide-y divide-line overflow-hidden">{children}</Card>
}

function Item({ icon, label, value, onClick, danger }: { icon: ReactNode; label: string; value?: string; onClick?: () => void; danger?: boolean }) {
  const C = onClick ? 'button' : 'div'
  return (
    <C type={onClick ? 'button' : undefined} onClick={onClick} className={cx('flex min-h-[56px] w-full items-center gap-3 px-4 text-left', onClick && 'press active:bg-surface-2')}>
      <span className={danger ? 'text-danger' : 'text-accent'}>{icon}</span>
      <span className={cx('flex-1 whitespace-nowrap text-[15px]', danger && 'text-danger')}>{label}</span>
      {value && <span className="num max-w-[45%] truncate text-[14px] text-muted">{value}</span>}
      {onClick && <span className="text-faint"><IconChevron size={18} /></span>}
    </C>
  )
}

function BalancesSheet({ open, settings, onClose }: { open: boolean; settings: S; onClose: () => void }) {
  const toast = useToast()
  const [cash, setCash] = useState('')
  const [card, setCard] = useState('')
  const [thb, setThb] = useState('')
  useEffect(() => {
    if (open) {
      setCash(String(settings.startUsdCash))
      setCard(String(settings.startUsdCard))
      setThb(String(settings.startThbCash))
    }
  }, [open, settings])
  const vals = [cash, card, thb].map((v) => (v.trim() === '' ? 0 : parseAmount(v)))
  const ok = vals.every((v) => isFinite(v) && v >= 0)
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Starting balances"
      footer={
        <Button
          className="w-full"
          disabled={!ok}
          onClick={async () => {
            try {
              await updateSettings({ startUsdCash: vals[0], startUsdCard: vals[1], startThbCash: vals[2] })
              toast('Starting balances updated')
              onClose()
            } catch (e) {
              toast(errorMessage(e), 'error')
            }
          }}
        >
          Save
        </Button>
      }
    >
      <p className="text-[14px] leading-relaxed text-muted">
        What you had when the trip started. All current balances are recalculated from these plus your transactions.
      </p>
      <Field label={`${homeCode()} cash`} hint="Received extra cash later (e.g. exchanged other currency)? Add it here.">
        <NumberInput value={cash} onChange={setCash} prefix={homeSym()} />
      </Field>
      <Field label={`${homeCode()} card`}>
        <NumberInput value={card} onChange={setCard} prefix={homeSym()} />
      </Field>
      <Field label="THB cash" hint="Usually ฿0 – baht comes from exchanges.">
        <NumberInput value={thb} onChange={setThb} prefix="฿" />
      </Field>
    </Sheet>
  )
}

function RatesSheet({ open, settings, onClose }: { open: boolean; settings: S; onClose: () => void }) {
  const toast = useToast()
  const [rate, setRate] = useState('')
  const [cardRate, setCardRate] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('cash')
  useEffect(() => {
    if (open) {
      setRate(String(settings.defaultRate))
      setCardRate(String(settings.cardRate))
      setMethod(settings.defaultMethod)
    }
  }, [open, settings])
  const r = parseAmount(rate)
  const cr = parseAmount(cardRate)
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Exchange preferences"
      footer={
        <Button
          className="w-full"
          disabled={!(r > 0 && cr > 0)}
          onClick={async () => {
            try {
              await updateSettings({ defaultRate: r, cardRate: cr, defaultMethod: method })
              toast('Preferences saved')
              onClose()
            } catch (e) {
              toast(errorMessage(e), 'error')
            }
          }}
        >
          Save
        </Button>
      }
    >
      <p className="text-[14px] leading-relaxed text-muted">
        These pre-fill new entries and are updated automatically with the last rate you used. Changing them never alters past transactions.
      </p>
      <Field label="Default cash exchange rate" hint={`Example: ${fmtHome(100)} → ${r > 0 ? fmtTHB(100 * r) : '—'}`}>
        <NumberInput value={rate} onChange={setRate} suffix={`THB / ${homeCode()}`} />
      </Field>
      <Field label="Default card conversion rate">
        <NumberInput value={cardRate} onChange={setCardRate} suffix={`THB / ${homeCode()}`} />
      </Field>
      <Field label="Default payment method">
        <Segmented value={method} onChange={setMethod} options={[{ value: 'cash', label: 'Cash' }, { value: 'card', label: 'Card' }]} />
      </Field>
    </Sheet>
  )
}

function CategoriesSheet({ open, settings, txs, onClose }: { open: boolean; settings: S; txs: Transaction[]; onClose: () => void }) {
  const toast = useToast()
  const [name, setName] = useState('')
  const add = async () => {
    const n = name.trim().replace(/\s+/g, ' ')
    if (!n) return
    const all = [...DEFAULT_CATEGORIES, ...settings.customCategories].map((c) => c.toLowerCase())
    if (all.includes(n.toLowerCase())) return toast('That category already exists', 'error')
    try {
      await updateSettings({ customCategories: [...settings.customCategories, n] })
      setName('')
    } catch (e) {
      toast(errorMessage(e), 'error')
    }
  }
  const remove = async (c: string) => {
    if (txs.some((t) => t.category === c)) return toast(`"${c}" is used by transactions and can't be removed`, 'error')
    await updateSettings({ customCategories: settings.customCategories.filter((x) => x !== c) })
  }
  return (
    <Sheet open={open} onClose={onClose} title="Categories">
      <div className="flex flex-wrap gap-2">
        {DEFAULT_CATEGORIES.map((c) => (
          <span key={c} className="rounded-full border border-line bg-surface-2 px-3 py-2 text-[14px] text-muted">{c}</span>
        ))}
        {settings.customCategories.map((c) => (
          <span key={c} className="flex items-center gap-1 rounded-full border border-accent/40 bg-accent-soft py-1 pl-3 pr-1 text-[14px]">
            {c}
            <button type="button" aria-label={`Remove ${c}`} onClick={() => remove(c)} className="press flex h-8 w-8 items-center justify-center rounded-full text-muted">
              <IconClose size={14} />
            </button>
          </span>
        ))}
      </div>
      <form
        className="mt-5 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          add()
        }}
      >
        <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="New category, e.g. Massage" maxLength={24} />
        <Button type="submit" disabled={!name.trim()} className="shrink-0">Add</Button>
      </form>
    </Sheet>
  )
}

function CurrencySheet({ open, settings, txCount, onClose }: { open: boolean; settings: S; txCount: number; onClose: () => void }) {
  const toast = useToast()
  const [code, setCode] = useState(settings.homeCurrency)
  useEffect(() => {
    if (open) setCode(settings.homeCurrency)
  }, [open, settings])
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Home currency"
      footer={
        <Button
          className="w-full"
          disabled={code === settings.homeCurrency}
          onClick={async () => {
            try {
              await updateSettings({ homeCurrency: code })
              toast(`Home currency set to ${code}`)
              onClose()
            } catch (e) {
              toast(errorMessage(e), 'error')
            }
          }}
        >
          Save
        </Button>
      }
    >
      <p className="text-[14px] leading-relaxed text-muted">The currency of the cash you brought and of your bank card. THB stays your local currency.</p>
      <Field label="Currency">
        <CurrencySelect value={code} onChange={setCode} />
      </Field>
      {txCount > 0 && code !== settings.homeCurrency && (
        <div role="alert" className="mt-4 rounded-2xl border border-warn/30 bg-warn/10 px-4 py-3 text-[14px] leading-relaxed text-warn">
          Amounts are not converted. Your {txCount} existing transactions and starting balances will simply be shown in {currencyName(code)} instead of{' '}
          {currencyName(settings.homeCurrency)}. Only change this if you picked the wrong currency.
        </div>
      )}
    </Sheet>
  )
}

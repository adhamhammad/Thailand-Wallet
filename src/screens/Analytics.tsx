import { useMemo, useState, type ReactNode } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { fmtRate, fmtTHB, fmtHome, homeCode } from '../lib/money'
import { DAY_MS, exchangeStats, inRange, spendingStats, startOfDay, type Range } from '../lib/stats'
import { fmtShortDate, fromDateInput, toDateInput, useResolvedTheme } from '../lib/hooks'
import type { Settings, Transaction } from '../lib/types'
import { DEFAULT_CATEGORIES } from '../lib/types'
import { Card, catEmoji, cx, SectionTitle, Segmented } from '../components/ui'
import { Empty } from './Home'

type Preset = '7d' | '30d' | 'all' | 'custom'

/** Read theme colours from CSS variables so charts follow the theme. */
function useColors(theme: string) {
  return useMemo(() => {
    const cs = getComputedStyle(document.documentElement)
    const v = (n: string) => cs.getPropertyValue(n).trim()
    const series = Array.from({ length: 8 }, (_, i) => v(`--series-${i + 1}`))
    return { series, text: v('--text'), muted: v('--muted'), faint: v('--faint'), line: v('--line'), surface: v('--surface'), accent: v('--accent') }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme])
}

const kTHB = (n: number) => (Math.abs(n) >= 1000 ? `฿${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : `฿${Math.round(n)}`)

function Tip({ active, payload, label, render }: { active?: boolean; payload?: readonly { payload?: unknown }[]; label?: unknown; render: (p: never, label: unknown) => ReactNode }) {
  if (!active || !payload?.length || !payload[0].payload) return null
  return (
    <div className="rounded-xl border border-line-strong bg-surface-3/95 px-3 py-2 text-[13px] shadow-xl backdrop-blur">
      {render(payload[0].payload as never, label)}
    </div>
  )
}

export function Analytics({ settings, txs }: { settings: Settings; txs: Transaction[] }) {
  const [preset, setPreset] = useState<Preset>('all')
  const [from, setFrom] = useState(toDateInput(Date.now() - 6 * DAY_MS))
  const [to, setTo] = useState(toDateInput(Date.now()))
  const c = useColors(useResolvedTheme(settings.theme))

  const range: Range = useMemo(() => {
    const now = Date.now()
    if (preset === '7d') return { from: startOfDay(now - 6 * DAY_MS) }
    if (preset === '30d') return { from: startOfDay(now - 29 * DAY_MS) }
    if (preset === 'custom') return { from: fromDateInput(from), to: fromDateInput(to, true) }
    return {}
  }, [preset, from, to])

  const s = useMemo(() => spendingStats(txs, range), [txs, range])
  const ex = useMemo(() => exchangeStats(txs.filter((t) => inRange(t, range))), [txs, range])
  const allEx = useMemo(() => exchangeStats(txs), [txs])
  const catIdx = (name: string) => DEFAULT_CATEGORIES.indexOf(name as (typeof DEFAULT_CATEGORIES)[number])
  const catFill = (name: string) => (catIdx(name) >= 0 ? c.series[catIdx(name)] : c.muted)
  const cashPct = s.total > 0 ? s.cash / s.total : 0
  const tick = { fill: c.muted, fontSize: 11 }
  const dailyLabel = (k: string) => fmtShortDate(new Date(k + 'T12:00:00').getTime())

  return (
    <div className="px-4">
      <header className="px-1 pb-3 pt-2">
        <h1 className="text-[28px] font-semibold tracking-tight">Analytics</h1>
      </header>

      <Segmented
        value={preset}
        onChange={setPreset}
        options={[
          { value: '7d', label: '7 days' },
          { value: '30d', label: '30 days' },
          { value: 'all', label: 'All' },
          { value: 'custom', label: 'Custom' },
        ]}
      />
      {preset === 'custom' && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <label className="flex items-center gap-2 rounded-2xl border border-line bg-surface px-3">
            <span className="text-[12px] text-faint">From</span>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="min-h-[44px] w-full bg-transparent text-[15px] text-text outline-none" />
          </label>
          <label className="flex items-center gap-2 rounded-2xl border border-line bg-surface px-3">
            <span className="text-[12px] text-faint">To</span>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="min-h-[44px] w-full bg-transparent text-[15px] text-text outline-none" />
          </label>
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Kpi label="Total spent" value={fmtTHB(s.total)} />
        <Kpi label="Daily average" value={fmtTHB(s.avgDaily)} sub={`${s.days} day${s.days === 1 ? '' : 's'}`} />
        <Kpi label="Expenses" value={String(s.count)} />
        <Kpi label={`Card spend (${homeCode()})`} value={fmtHome(s.cardUsd)} />
      </div>

      {s.count === 0 ? (
        <Card className="mt-4">
          <Empty text="No spending in this period yet." />
        </Card>
      ) : (
        <>
          <SectionTitle>Daily spending</SectionTitle>
          <Card className="px-2 pb-2 pt-4">
            <Legend items={[{ label: 'Cash', color: c.series[0] }, { label: 'Card', color: c.series[1] }]} />
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={s.daily} margin={{ top: 8, right: 8, left: -8, bottom: 0 }} barCategoryGap="20%">
                  <CartesianGrid vertical={false} stroke={c.line} />
                  <XAxis dataKey="key" tickFormatter={dailyLabel} tick={tick} axisLine={false} tickLine={false} minTickGap={16} />
                  <YAxis tickFormatter={kTHB} tick={tick} axisLine={false} tickLine={false} width={48} />
                  <ReferenceLine y={s.avgDaily} stroke={c.muted} strokeDasharray="4 4" />
                  <Tooltip
                    cursor={{ fill: c.line }}
                    content={(p) => (
                      <Tip {...p} render={(d: (typeof s.daily)[number]) => (
                        <>
                          <div className="mb-1 font-semibold">{dailyLabel(d.key)}</div>
                          <TipRow color={c.series[0]} k="Cash" v={fmtTHB(d.cash)} />
                          <TipRow color={c.series[1]} k="Card" v={fmtTHB(d.card)} />
                          <div className="num mt-1 border-t border-line pt-1 font-semibold">Total {fmtTHB(d.total)}</div>
                        </>
                      )} />
                    )}
                  />
                  <Bar isAnimationActive={false} maxBarSize={36} dataKey="cash" stackId="a" fill={c.series[0]} stroke={c.surface} strokeWidth={1} />
                  <Bar isAnimationActive={false} maxBarSize={36} dataKey="card" stackId="a" fill={c.series[1]} stroke={c.surface} strokeWidth={1} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="px-2 pb-1 text-[12px] text-faint">Dashed line = daily average ({fmtTHB(s.avgDaily)})</p>
          </Card>

          <SectionTitle>Cumulative spending</SectionTitle>
          <Card className="px-2 pb-2 pt-4">
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={s.daily} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                  <defs>
                    <linearGradient id="cum" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" stopColor={c.accent} stopOpacity={0.35} />
                      <stop offset="1" stopColor={c.accent} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke={c.line} />
                  <XAxis dataKey="key" tickFormatter={dailyLabel} tick={tick} axisLine={false} tickLine={false} minTickGap={16} />
                  <YAxis tickFormatter={kTHB} tick={tick} axisLine={false} tickLine={false} width={48} />
                  <Tooltip
                    cursor={{ stroke: c.muted, strokeWidth: 1 }}
                    content={(p) => (
                      <Tip {...p} render={(d: (typeof s.daily)[number]) => (
                        <>
                          <div className="mb-1 font-semibold">{dailyLabel(d.key)}</div>
                          <div className="num">Total so far {fmtTHB(d.cumulative)}</div>
                          <div className="num text-muted">That day {fmtTHB(d.total)}</div>
                        </>
                      )} />
                    )}
                  />
                  <Area isAnimationActive={false} type="monotone" dataKey="cumulative" stroke={c.accent} strokeWidth={2} fill="url(#cum)" activeDot={{ r: 5, stroke: c.surface, strokeWidth: 2 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <SectionTitle>Spending by category</SectionTitle>
          <Card className="p-4">
            <div className="flex items-center gap-4">
              <div className="relative h-40 w-40 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={s.byCategory} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="100%" paddingAngle={s.byCategory.length > 1 ? 2 : 0} stroke={c.surface} strokeWidth={2} isAnimationActive={false}>
                      {s.byCategory.map((d) => (
                        <Cell key={d.name} fill={catFill(d.name)} />
                      ))}
                    </Pie>
                    <Tooltip
                      content={(p) => (
                        <Tip {...p} render={(d: (typeof s.byCategory)[number]) => (
                          <div className="num">
                            {catEmoji(d.name)} {d.name}: <b>{fmtTHB(d.value)}</b> ({Math.round(d.pct * 100)}%)
                          </div>
                        )} />
                      )}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[11px] text-muted">Total</span>
                  <span className="num text-[15px] font-semibold">{kTHB(s.total)}</span>
                </div>
              </div>
              <ul className="min-w-0 flex-1 space-y-1.5">
                {s.byCategory.map((d) => (
                  <li key={d.name} className="flex items-center gap-2 text-[13px]">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: catFill(d.name) }} />
                    <span className="min-w-0 flex-1 truncate">{d.name}</span>
                    <span className="num text-muted">{Math.round(d.pct * 100)}%</span>
                  </li>
                ))}
              </ul>
            </div>
            <table className="mt-4 w-full text-[14px]">
              <caption className="sr-only">Spending by category</caption>
              <tbody>
                {s.byCategory.map((d) => (
                  <tr key={d.name} className="border-t border-line">
                    <td className="py-2">{catEmoji(d.name)} {d.name}</td>
                    <td className="num py-2 text-right font-medium">{fmtTHB(d.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <SectionTitle>Cash vs card</SectionTitle>
          <Card className="p-4">
            <div className="flex h-4 gap-[2px] overflow-hidden rounded-full bg-surface-3">
              {s.cash > 0 && <div className="rounded-l-full" style={{ width: `${cashPct * 100}%`, background: c.series[0] }} />}
              {s.card > 0 && <div className="rounded-r-full" style={{ width: `${(1 - cashPct) * 100}%`, background: c.series[1] }} />}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Split color={c.series[0]} label="Cash" pct={cashPct} value={fmtTHB(s.cash)} />
              <Split color={c.series[1]} label="Card" pct={s.total ? 1 - cashPct : 0} value={fmtTHB(s.card)} sub={fmtHome(s.cardUsd) + ' charged'} />
            </div>
          </Card>
        </>
      )}

      <SectionTitle>Exchange rates</SectionTitle>
      <Card className="p-4">
        <div className="grid grid-cols-2 gap-3">
          <Mini label="Weighted avg rate" value={ex.weightedRate ? fmtRate(ex.weightedRate) : '—'} />
          <Mini label="Effective (after fees)" value={ex.effectiveRate ? fmtRate(ex.effectiveRate) : '—'} />
          <Mini label={`${homeCode()} exchanged`} value={fmtHome(ex.usd)} />
          <Mini label="Fees paid" value={fmtTHB(ex.fees)} />
        </div>
        {ex.history.length === 0 ? (
          <Empty text={allEx.count ? 'No exchanges in this period.' : 'Your exchange-rate history appears after your first exchange.'} />
        ) : (
          <>
            <div className="-mx-2 mt-4 h-48">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={ex.history} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke={c.line} />
                  <XAxis dataKey="date" tickFormatter={(v: number) => fmtShortDate(v)} tick={tick} axisLine={false} tickLine={false} minTickGap={16} />
                  <YAxis domain={['dataMin - 0.3', 'dataMax + 0.3']} tickFormatter={(v: number) => v.toFixed(1)} tick={tick} axisLine={false} tickLine={false} width={44} />
                  {ex.weightedRate && <ReferenceLine y={ex.weightedRate} stroke={c.muted} strokeDasharray="4 4" />}
                  <Tooltip
                    cursor={{ stroke: c.muted, strokeWidth: 1 }}
                    content={(p) => (
                      <Tip {...p} render={(d: (typeof ex.history)[number]) => (
                        <>
                          <div className="mb-1 font-semibold">{fmtShortDate(d.date)}</div>
                          <div className="num">Rate {fmtRate(d.rate)}</div>
                          <div className="num text-muted">Effective {fmtRate(d.effective)}</div>
                          <div className="num text-muted">{fmtHome(d.usd)} exchanged</div>
                        </>
                      )} />
                    )}
                  />
                  <Line isAnimationActive={false} type="monotone" dataKey="rate" stroke={c.accent} strokeWidth={2} dot={{ r: 4, fill: c.accent, stroke: c.surface, strokeWidth: 2 }} activeDot={{ r: 6, stroke: c.surface, strokeWidth: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <p className="text-[12px] text-faint">Dashed line = weighted average rate</p>
          </>
        )}
      </Card>
    </div>
  )
}

function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="mb-2 flex gap-4 px-3 text-[12px] text-muted">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} /> {i.label}
        </span>
      ))}
    </div>
  )
}

function TipRow({ color, k, v }: { color: string; k: string; v: string }) {
  return (
    <div className="num flex items-center gap-2">
      <span className="h-2 w-2 rounded-sm" style={{ background: color }} />
      <span className="text-muted">{k}</span>
      <span className="ml-auto pl-3">{v}</span>
    </div>
  )
}

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-3xl border border-line bg-surface p-4">
      <div className="text-[13px] text-muted">{label}</div>
      <div className="num mt-1 truncate text-[20px] font-semibold tracking-tight">{value}</div>
      {sub && <div className="text-[12px] text-faint">{sub}</div>}
    </div>
  )
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-surface-2 px-3 py-2.5">
      <div className="text-[12px] text-muted">{label}</div>
      <div className="num text-[17px] font-semibold">{value}</div>
    </div>
  )
}

function Split({ color, label, pct, value, sub }: { color: string; label: string; pct: number; value: string; sub?: string }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 text-[13px] text-muted">
        <span className={cx('h-2.5 w-2.5 rounded-sm')} style={{ background: color }} /> {label} · {Math.round(pct * 100)}%
      </div>
      <div className="num mt-0.5 text-[18px] font-semibold">{value}</div>
      {sub && <div className="num text-[12px] text-faint">{sub}</div>}
    </div>
  )
}

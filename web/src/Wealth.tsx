import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { api, ApiError, fmtDate, money, signed, supabase, today } from './lib'
import { ChangeBars, Legend, TableView, TimeChart, type Part, type Row } from './Charts'
import { ColorField, DateField, Loading, MonthField, Sk, SkPanel } from './Controls'
import { Chevron } from './Dashboard'
import { ListsSkeleton, SUGGESTED } from './Lists'
import { parseAmount } from './Records'
import {
  ASSET_CLASSES, CLASS_COLOR, PURPOSES, PURPOSE_COLOR, index, invested, isOpen, liquid, locked, monthsOf, prevMonth,
  type Account, type Wealth,
} from './wealthMath'

type Split = 'purpose' | 'class' | 'account'
const SPLITS: [Split, string][] = [['purpose', 'Purpose'], ['class', 'Asset class'], ['account', 'Account']]
const SAVED = 'var(--income)', MARKET = 'var(--ink)', UNKNOWN = 'var(--ink-3)'
const SUBS = [['', 'Overview'], ['history', 'History'], ['accounts', 'Accounts']] as const

const monthLong = (m: string) => fmtDate(m, { month: 'long', year: 'numeric' })
const monthShort = (m: string) => fmtDate(m, { month: 'short' })
const errorText = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback)

type Ix = ReturnType<typeof index>

export function WealthPage({ sub }: { sub: string }) {
  const [w, setW] = useState<Wealth | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [checkIn, setCheckIn] = useState<string | null>(null)
  const [editing, setEditing] = useState<Account | 'new' | null>(null)
  const [pickedYear, setYear] = useState<number | null>(null)
  const x = useMemo(() => (w ? index(w) : null), [w])
  const thisMonth = today().slice(0, 8) + '01'
  // Opens on the year of the latest check-in; the stepper then owns it, across Overview and History.
  const year = pickedYear ?? +([...(x?.months ?? [])].sort().pop() ?? thisMonth).slice(0, 4)

  const load = useCallback(() => {
    api<Wealth>('/api/wealth').then((d) => { setW(d); setError(null) }).catch((e) => setError(e instanceof ApiError ? e : new ApiError(0)))
  }, [])
  useEffect(load, [load])

  const recorded = x ? monthsOf(year).filter((m) => x.months.has(m)) : []
  return (
    <div className="page wealth-page">
      <nav className="subtabs" aria-label="Wealth sections">
        {SUBS.map(([id, label]) => <a key={id} href={`#/wealth${id ? '/' + id : ''}`} aria-current={sub === id ? 'page' : undefined}>{label}</a>)}
      </nav>
      {error && (
        <div className="banner" role="alert">
          <p>{error.message} {error.status === 401 ? 'Sign in again to continue.' : 'Check that the API is running, then retry.'}</p>
          {error.status === 401 ? <button className="btn" onClick={() => supabase.auth.signOut()}>Sign in again</button>
            : <button className="btn" onClick={load}>Retry</button>}
        </div>
      )}
      {!w && !error && (sub === '' ? <OverviewSkeleton /> : <ListsSkeleton label={sub === 'history' ? 'balances' : 'accounts'} />)}
      {w && x && sub !== 'accounts' && (w.accounts.length === 0 ? (
        <div className="empty-tag wealth-empty">
          <p>Add the places your money sits (current accounts, cash, savings, investments, pension) and you’ll check in once a month to see how it grows.</p>
          <a className="btn primary" href="#/wealth/accounts">Add your accounts</a>
        </div>
      ) : (
        <>
          <YearBar x={x} year={year} onYear={setYear} thisMonth={thisMonth} onCheckIn={setCheckIn} />
          {recorded.length === 0 ? (
            <div className="empty-tag wealth-empty">
              <p>No balances recorded in {year}.</p>
              <button className="btn primary" onClick={() => setCheckIn(year === +thisMonth.slice(0, 4) ? thisMonth : `${year}-01-01`)}>Record balances</button>
            </div>
          ) : sub === 'history'
            ? <div className="board"><Grid w={w} x={x} months={monthsOf(year)} latest={recorded[recorded.length - 1]} thisMonth={thisMonth} onCheckIn={setCheckIn} /></div>
            : <Overview w={w} x={x} months={monthsOf(year)} recorded={recorded} />}
        </>
      ))}
      {w && sub === 'accounts' && <Accounts w={w} onEdit={setEditing} />}
      {w && checkIn && <CheckIn w={w} initial={checkIn} onClose={() => setCheckIn(null)} onSaved={() => { setCheckIn(null); load() }} />}
      {w && editing && <AccountPanel w={w} account={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load() }} />}
    </div>
  )
}

function YearBar({ x, year, onYear, thisMonth, onCheckIn }: { x: Ix; year: number; onYear: (y: number) => void; thisMonth: string; onCheckIn: (m: string) => void }) {
  const due = !x.months.has(thisMonth)
  return (
    <div className="period-bar" role="toolbar" aria-label="Year">
      <div className="stepper">
        <button aria-label="Previous year" onClick={() => onYear(year - 1)}><Chevron dir="left" /></button>
        <h1 className="period-label" aria-live="polite">{year}</h1>
        <button aria-label="Next year" onClick={() => onYear(year + 1)}><Chevron dir="right" /></button>
      </div>
      <button className="btn primary push" onClick={() => onCheckIn(thisMonth)}>
        {due ? <><span className="due" aria-hidden="true" />Check in {fmtDate(thisMonth, { month: 'long' })}</> : 'Monthly check-in'}
      </button>
    </div>
  )
}

// ---------------------------------------------------------------- overview

// Mirrors the overview board, so the real panels land where the skeleton was.
function OverviewSkeleton() {
  return (
    <Loading label="wealth">
      <div className="period-bar"><Sk w={200} h="2.25rem" /><Sk w={200} h="2.5rem" /></div>
      <div className="board sk-dash">
        <section className="panel sk-panel w-lead">
          <div className="sk-panel"><Sk w="40%" /><Sk w="70%" h="4.5rem" /><Sk w="45%" /><Sk w="35%" /><Sk shape="block" h={20} /></div>
          <Sk shape="block" h={280} />
        </section>
        <SkPanel className="w-change" lines={0}><Sk shape="block" h={200} /></SkPanel>
        <SkPanel className="w-alloc" lines={4} />
        <SkPanel className="w-emerg" />
        <SkPanel className="w-invest" lines={5} />
      </div>
    </Loading>
  )
}

/** Net worth leads, beside its year; the answers behind it follow, then the investments. */
function Overview({ w, x, months, recorded }: { w: Wealth; x: Ix; months: string[]; recorded: string[] }) {
  const [split, setSplit] = useState<Split>('purpose')
  const latest = recorded[recorded.length - 1]
  return (
    <div className="board">
      <Lead x={x} months={months} latest={latest} first={recorded[0]} />
      <Changes x={x} months={months} latest={latest} />
      <Allocation w={w} x={x} month={latest} split={split} onSplit={setSplit} />
      <Emergency w={w} x={x} month={latest} />
      <Investments w={w} x={x} month={latest} />
    </div>
  )
}

function Lead({ x, months, latest, first }: { x: Ix; months: string[]; latest: string; first: string }) {
  const total = x.total(latest)
  const prev = prevMonth(latest)
  const missing = x.missing(latest)
  const lockedNow = x.total(latest, (a) => locked(a, latest))
  // The year's growth counts from the December before when it was recorded, else from the year's first check-in.
  const dec = prevMonth(months[0])
  const base = x.months.has(dec) ? dec : first !== latest ? first : null
  const shown = months.filter((m) => m <= latest)
  const rows: Row[] = shown.map((m) => ({ label: monthShort(m), long: monthLong(m), values: [x.months.has(m) ? x.total(m) : null] }))
  return (
    <section className="panel w-lead" aria-labelledby="w-lead-h">
      <div className="w-fig">
        <h2 id="w-lead-h" className="sr-only">Net worth</h2>
        <span className="muted small">Net worth, {monthLong(latest)}</span>
        <span className="net-figure">{money(total)}</span>
        {x.months.has(prev) && (
          <p className={'delta ' + (total < x.total(prev) ? 'neg' : 'pos')}>{signed(total - x.total(prev))} <span className="muted">since {fmtDate(prev, { month: 'long' })}</span></p>
        )}
        {base && <p className="delta">{signed(total - x.total(base))} <span className="muted">{base === dec ? 'this year' : `since ${fmtDate(base, { month: 'long' })}`}</span></p>}
        {missing.length > 0 && (
          <p className="attention">Incomplete: no balance for <strong>{missing.map((a) => a.name).join(', ')}</strong>.</p>
        )}
        <div className="w-avail">
          <div className="stack-bar" aria-hidden="true" hidden={total <= 0}>
            <span style={{ flexGrow: total - lockedNow, background: 'var(--ink)' }} />
            {lockedNow > 0 && <span style={{ flexGrow: lockedNow, background: 'var(--ink-3)' }} />}
          </div>
          <dl className="io">
            <div><dt><i className="key" style={{ background: 'var(--ink)' }} />Available</dt><dd>{money(total - lockedNow)}</dd></div>
            <div><dt><i className="key" style={{ background: 'var(--ink-3)' }} />Locked</dt><dd>{money(lockedNow)}</dd></div>
            <div><dt>Liquid</dt><dd>{money(x.total(latest, liquid))}</dd></div>
          </dl>
        </div>
      </div>
      <div className="w-trend">
        <TimeChart rows={rows} series={[{ name: 'Net worth', color: 'var(--ink)' }]} mode="line" height={280} label="Net worth each month" />
        <TableView caption="Net worth by month" head={['Month', 'Liquid', 'Invested', 'Total']}
          rows={shown.map((m) => x.months.has(m)
            ? [monthLong(m), money(x.total(m, liquid)), money(x.total(m, (a) => !liquid(a))), money(x.total(m))]
            : [monthLong(m), '—', '—', '—'])} />
      </div>
    </section>
  )
}

/** The groups a split produces, with the accounts in each. Only groups that hold something this month. */
function groups(w: Wealth, x: Ix, month: string, split: Split) {
  const used = w.accounts.filter((a) => x.get(a, month))
  if (split === 'account') return used.map((a) => ({ key: a.id!, label: a.name, color: a.color, accounts: [a] }))
  const keys = split === 'purpose' ? PURPOSES : ASSET_CLASSES
  return keys.map((k) => ({
    key: k, label: k, color: split === 'purpose' ? PURPOSE_COLOR[k as keyof typeof PURPOSE_COLOR] : CLASS_COLOR[k as keyof typeof CLASS_COLOR],
    accounts: used.filter((a) => (split === 'purpose' ? a.purpose : a.assetClass) === k),
  })).filter((g) => g.accounts.length > 0)
}

function Allocation({ w, x, month, split, onSplit }: { w: Wealth; x: Ix; month: string; split: Split; onSplit: (s: Split) => void }) {
  const segs = groups(w, x, month, split)
    .map((g) => ({ key: g.key, label: g.label, color: g.color, amount: g.accounts.reduce((t, a) => t + Math.max(0, x.get(a, month)?.value ?? 0), 0) }))
    .filter((s) => s.amount > 0).sort((a, b) => b.amount - a.amount)
  const total = segs.reduce((t, s) => t + s.amount, 0)
  return (
    <section className="panel w-alloc" aria-labelledby="w-alloc-h">
      <div className="panel-head">
        <h2 id="w-alloc-h">Where it sits</h2>
        <div className="seg" role="group" aria-label="Split by">
          {SPLITS.map(([s, l]) => <button key={s} aria-pressed={split === s} onClick={() => onSplit(s)}>{l}</button>)}
        </div>
      </div>
      <div className="stack-bar" aria-hidden="true">{segs.map((s) => <span key={s.key} style={{ flexGrow: s.amount, background: s.color }} />)}</div>
      <ul className="alloc">
        {segs.map((s) => (
          <li key={s.key}><span className="key" style={{ background: s.color }} /><span>{s.label}</span><b>{money(s.amount)}</b><span className="muted">{Math.round((s.amount / total) * 100)}%</span></li>
        ))}
      </ul>
    </section>
  )
}

function Changes({ x, months, latest }: { x: Ix; months: string[]; latest: string }) {
  const shown = months.filter((m) => m <= latest)
  const changes = shown.map((m) => x.change(m))
  const rows = shown.map((m, i) => {
    const c = changes[i]
    const parts: Part[] = !c ? [] : c.market == null ? [{ name: 'Change (split unknown)', color: UNKNOWN, value: c.delta }]
      : [{ name: 'Saved', color: SAVED, value: c.saved! }, { name: 'Market', color: MARKET, value: c.market }]
    return { label: monthShort(m), long: monthLong(m) + (c?.incomplete ? ' · incomplete' : ''), parts }
  })
  const known = changes.filter((c) => c != null)
  const split = known.filter((c) => c.market != null)
  const unknown = known.length - split.length
  const delta = known.reduce((t, c) => t + c.delta, 0)
  const market = split.reduce((t, c) => t + c.market!, 0)
  const saved = split.reduce((t, c) => t + c.saved!, 0)
  return (
    <section className="panel w-change" aria-labelledby="w-ch-h">
      <div className="panel-head">
        <h2 id="w-ch-h">Saved or market?</h2>
        <Legend series={[{ name: 'Saved', color: SAVED }, { name: 'Market', color: MARKET }, ...(unknown ? [{ name: 'Split unknown', color: UNKNOWN }] : [])]} />
      </div>
      {known.length === 0 ? <p className="empty">Record two months in a row to see what changed.</p> : (
        <>
          <p className="summary">
            <strong>{signed(delta)}</strong> over {known.length} month{known.length > 1 ? 's' : ''}
            {split.length > 0 && <>: <strong>{signed(saved)}</strong> saved, <strong>{signed(market)}</strong> from the market{unknown > 0 && ' where it’s known'}</>}.
          </p>
          <ChangeBars rows={rows} height={200} label="Change in net worth each month, split into money saved and market movement" />
          {unknown > 0 && (
            <p className="muted small">For {unknown} month{unknown > 1 ? 's' : ''} it’s not recorded what you put into your investments, so saved and market can’t be told apart. Add it in the month’s check-in.</p>
          )}
          <TableView caption="Change each month" head={['Month', 'Change', 'Saved', 'Market']}
            rows={shown.map((m, i) => { const c = changes[i]; return [monthLong(m), c ? signed(c.delta) : '—', c?.saved == null ? '—' : signed(c.saved), c?.market == null ? '—' : signed(c.market)] })} />
        </>
      )}
    </section>
  )
}

function Emergency({ w, x, month }: { w: Wealth; x: Ix; month: string }) {
  const accs = w.accounts.filter((a) => a.purpose === 'Emergency fund' && isOpen(a, month))
  const value = accs.reduce((t, a) => t + (x.get(a, month)?.value ?? 0), 0)
  const target = accs.reduce((t, a) => t + (a.target ?? 0), 0)
  const pct = target ? Math.min(100, Math.round((value / target) * 100)) : 0
  return (
    <section className="panel w-emerg" aria-labelledby="w-em-h">
      <div className="panel-head"><h2 id="w-em-h">Emergency fund</h2></div>
      {accs.length === 0 ? <p className="empty">No account is marked as your emergency fund. <a href="#/wealth/accounts">Choose one</a></p> : (
        <>
          <p className="summary"><strong>{money(value)}</strong>{target ? <> of {money(target)}</> : <> in {accs.map((a) => a.name).join(', ')}</>}</p>
          {target > 0 ? (
            <>
              <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Emergency fund target reached">
                <span style={{ width: `${pct}%` }} />
              </div>
              <p className="muted small">{value >= target ? 'Target reached.' : `${pct}% there, ${money(target - value)} to go.`}</p>
            </>
          ) : <p className="muted small">Set a target in <a href="#/wealth/accounts">Accounts</a> to track progress, for example six months of expenses.</p>}
        </>
      )}
    </section>
  )
}

function Investments({ w, x, month }: { w: Wealth; x: Ix; month: string }) {
  const list = w.accounts.filter((a) => invested(a) && x.get(a, month)).map((a) => ({ a, value: x.get(a, month)!.value, put: x.putIn(a, month) }))
  if (list.length === 0) return null
  const known = list.filter((r) => r.put != null)
  const put = known.reduce((t, r) => t + r.put!, 0)
  const gain = known.reduce((t, r) => t + r.value, 0) - put
  const unknown = list.filter((r) => r.put == null)
  return (
    <section className="panel w-invest" aria-labelledby="w-inv-h">
      <div className="panel-head">
        <h2 id="w-inv-h">Investments</h2>
        {put > 0 && <span className={'chip ' + (gain < 0 ? 'neg' : 'pos')}>{signed(gain)} · {((gain / put) * 100).toFixed(1)}%{unknown.length ? ' where known' : ' overall'}</span>}
      </div>
      <div className="table-wrap">
        <table className="gains">
          <thead><tr><th scope="col">Investment</th><th scope="col">Value</th><th scope="col">Put in</th><th scope="col">Gain</th><th scope="col">Return</th></tr></thead>
          <tbody>
            {list.map(({ a, value, put }) => {
              const g = put == null ? null : value - put
              const cls = g == null ? '' : g < 0 ? 'neg' : 'pos'
              return (
                <tr key={a.id}>
                  <th scope="row"><span className="key" style={{ background: a.color }} />{a.name}<span className="muted small"> · {a.assetClass}</span></th>
                  <td>{money(value)}</td>
                  <td className="muted">{put == null ? 'Unknown' : money(put)}</td>
                  <td className={cls}>{g == null ? '—' : signed(g)}</td>
                  <td className={cls}>{g == null || !put ? '—' : `${((g / put) * 100).toFixed(1)}%`}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {unknown.length > 0 && (
        <p className="muted small">Gain needs what you put in: set it on {unknown.map((r) => r.a.name).join(', ')} in <a href="#/wealth/accounts">Accounts</a>, then note new contributions at each check-in.</p>
      )}
    </section>
  )
}

function Grid({ w, x, months, latest, thisMonth, onCheckIn }:
  { w: Wealth; x: Ix; months: string[]; latest: string; thisMonth: string; onCheckIn: (m: string) => void }) {
  const end = latest > thisMonth ? latest : thisMonth
  const rows = months.filter((m) => m <= end)
  const cols = w.accounts.filter((a) => rows.some((m) => isOpen(a, m) || x.get(a, m)))
  return (
    <section className="panel w-grid" aria-labelledby="w-grid-h">
      <div className="panel-head"><h2 id="w-grid-h">Balances</h2><span className="muted small">Select a month to edit it</span></div>
      <div className="table-wrap">
        <table className="wgrid">
          <thead>
            <tr>
              <th scope="col">Month</th>
              {cols.map((a) => <th key={a.id} scope="col" className="num"><span className="key" style={{ background: a.color }} /> {a.name}</th>)}
              <th scope="col" className="num sub">Liquid</th><th scope="col" className="num sub">Invested</th><th scope="col" className="num">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => {
              const has = x.months.has(m)
              return (
                <tr key={m} onClick={() => onCheckIn(m)} className={has ? '' : 'off'}>
                  <th scope="row"><button className="row-open" onClick={(e) => { e.stopPropagation(); onCheckIn(m) }}>{fmtDate(m, { month: 'long' })}</button></th>
                  {cols.map((a) => {
                    const b = x.get(a, m)
                    return <td key={a.id} className="num amt">{b ? money(b.value) : isOpen(a, m) && has ? <span className="gap" title="Not recorded">—</span> : ''}</td>
                  })}
                  <td className="num sub">{has ? money(x.total(m, liquid)) : ''}</td>
                  <td className="num sub">{has ? money(x.total(m, (a) => !liquid(a))) : ''}</td>
                  <td className="num amt">{has ? money(x.total(m)) : <span className="muted small">Not recorded</span>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------- check-in

function useEscape(onClose: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target as HTMLElement).closest('select, [popover]')) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
}

const fmtInput = (n: number | null | undefined) => (n == null ? '' : n.toFixed(2))

/** One month's balances at once, pre-filled from the month before so only what moved needs typing. */
function CheckIn({ w, initial, onClose, onSaved }: { w: Wealth; initial: string; onClose: () => void; onSaved: () => void }) {
  const x = useMemo(() => index(w), [w])
  const [month, setMonth] = useState(initial)
  const accounts = w.accounts.filter((a) => isOpen(a, month) || x.get(a, month))
  const prev = prevMonth(month)
  const fill = useCallback((m: string) => Object.fromEntries(w.accounts.map((a) => {
    const b = x.get(a, m), p = x.get(a, prevMonth(m))
    return [a.id!, { value: fmtInput(b?.value ?? p?.value), contributed: fmtInput(b?.contributed), carried: !b && !!p }]
  })), [w, x])
  const [form, setForm] = useState(() => fill(initial))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const first = useRef<HTMLInputElement>(null)
  useEscape(onClose)
  useEffect(() => { first.current?.focus() }, [])

  const set = (id: string, k: 'value' | 'contributed', v: string) => setForm({ ...form, [id]: { ...form[id], [k]: v, carried: false } })
  const num = (s: string) => (s.trim() === '' ? null : parseAmount(s))
  const total = accounts.reduce((t, a) => t + (num(form[a.id!].value) ?? 0), 0)
  const prevTotal = x.months.has(prev) ? x.total(prev) : null
  const carried = accounts.filter((a) => form[a.id!].carried).length

  async function save(e: FormEvent) {
    e.preventDefault()
    const entries = accounts.map((a) => ({ accountId: a.id!, value: num(form[a.id!].value), contributed: num(form[a.id!].contributed) }))
    const bad = accounts.find((_, i) => Number.isNaN(entries[i].value) || Number.isNaN(entries[i].contributed))
    if (bad) return setError(`Check the numbers for ${bad.name}, like 1250.40.`)
    const orphan = accounts.find((_, i) => entries[i].value == null && entries[i].contributed != null)
    if (orphan) return setError(`Enter ${orphan.name}’s balance as well as what you put in.`)
    setBusy(true); setError('')
    try { await api(`/api/wealth/balances/${month}`, { method: 'PUT', json: entries }); onSaved() }
    catch (err) { setError(errorText(err, 'Not saved.')); setBusy(false) }
  }

  return (
    <aside className="sheet" aria-labelledby="ci-h">
      <div className="sheet-head">
        <h2 id="ci-h">Check-in</h2>
        <button className="btn ghost" onClick={onClose}>Close</button>
      </div>
      <form onSubmit={save} className="stack">
        <MonthField label="Balances for" value={month.slice(0, 7)} onChange={(v) => { const m = v + '-01'; setMonth(m); setForm(fill(m)) }} />
        {carried > 0 && <p className="muted small">{carried} balance{carried > 1 ? 's are' : ' is'} copied from {fmtDate(prev, { month: 'long' })}. Change what moved; clear a field if you didn’t check that account.</p>}
        {accounts.length === 0 && <p className="empty">No accounts were open in {monthLong(month)}.</p>}
        <ul className="checkin">
          {accounts.map((a, i) => (
            <li key={a.id}>
              <div className="ci-name"><span className="key" style={{ background: a.color }} /><b>{a.name}</b><span className="muted small">{a.assetClass}</span></div>
              <label className="field"><span className="sr-only">{a.name} balance (€)</span>
                <input ref={i === 0 ? first : undefined} inputMode="decimal" autoComplete="off" placeholder="Not checked" value={form[a.id!].value}
                  className={form[a.id!].carried ? 'carried' : ''} onChange={(e) => set(a.id!, 'value', e.target.value)} />
              </label>
              {invested(a) && (
                <label className="field ci-put"><span>Put in since last check-in (minus if taken out)</span>
                  <input inputMode="decimal" autoComplete="off" placeholder="0.00" value={form[a.id!].contributed}
                    onChange={(e) => set(a.id!, 'contributed', e.target.value)} />
                </label>
              )}
            </li>
          ))}
        </ul>
        <div className="ci-total" aria-live="polite">
          <span className="muted small">Total</span><strong>{money(total)}</strong>
          {prevTotal != null && <span className="muted small">{signed(total - prevTotal)} vs {fmtDate(prev, { month: 'long' })}</span>}
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row">
          <button className="btn primary" disabled={busy || accounts.length === 0}>{busy ? 'Saving…' : `Save ${fmtDate(month, { month: 'long' })}`}</button>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </aside>
  )
}

// ---------------------------------------------------------------- accounts

function Accounts({ w, onEdit }: { w: Wealth; onEdit: (a: Account | 'new') => void }) {
  const thisMonth = today().slice(0, 8) + '01'
  const open = w.accounts.filter((a) => !a.closed || a.closed > thisMonth)
  const closed = w.accounts.filter((a) => !open.includes(a))
  const item = (a: Account) => (
    <li key={a.id} className="list-item">
      <div className="list-row">
        <span className="key big" style={{ background: a.color }} />
        <button className="row-open grow" onClick={() => onEdit(a)}>{a.name}</button>
        <span className="muted small tags">{a.purpose} · {a.assetClass}{a.target ? ` · target ${money(a.target)}` : ''}
          {a.closed ? ` · closed ${monthLong(a.closed)}` : locked(a, thisMonth) ? (a.lockedUntil ? ` · locked until ${fmtDate(a.lockedUntil)}` : ' · locked') : ''}</span>
      </div>
    </li>
  )
  return (
    <div className="lists">
      <section className="panel">
        <div className="panel-head"><h2>Accounts</h2><button className="btn" onClick={() => onEdit('new')}>Add account</button></div>
        {open.length === 0 ? <p className="empty">No accounts yet. Add one for each place your money sits.</p> : <ul className="list">{open.map(item)}</ul>}
        {closed.length > 0 && (<><h3 className="sub-h">Closed</h3><ul className="list">{closed.map(item)}</ul></>)}
      </section>
    </div>
  )
}

function AccountPanel({ w, account, onClose, onSaved }: { w: Wealth; account: Account | null; onClose: () => void; onSaved: () => void }) {
  const thisMonth = today().slice(0, 7)
  const used = new Set(w.accounts.map((a) => a.color))
  const [f, setF] = useState(() => ({
    name: account?.name ?? '', institution: account?.institution ?? '', purpose: account?.purpose ?? 'Everyday', assetClass: account?.assetClass ?? 'Cash',
    color: account?.color ?? SUGGESTED.find((c) => !used.has(c)) ?? SUGGESTED[0],
    opened: (account?.opened ?? thisMonth + '-01').slice(0, 7), isClosed: account?.closed != null, closed: (account?.closed ?? thisMonth + '-01').slice(0, 7),
    isLocked: account?.lockedUntil != null, lockedUntil: account?.lockedUntil ?? today(),
    before: fmtInput(account?.contributedBefore), target: fmtInput(account?.target), notes: account?.notes ?? '',
  }))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const first = useRef<HTMLInputElement>(null)
  const balances = account ? w.balances.filter((b) => b.accountId === account.id).length : 0
  useEscape(onClose)
  useEffect(() => { first.current?.focus() }, [])
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF({ ...f, [k]: v })

  async function save(e: FormEvent) {
    e.preventDefault()
    const num = (s: string) => (s.trim() === '' ? null : parseAmount(s))
    const before = num(f.before), target = num(f.target)
    if (!f.name.trim()) return setError('Give the account a name.')
    if (Number.isNaN(before) || (before ?? 0) < 0) return setError('Enter what you put in before as an amount, like 800.')
    if (Number.isNaN(target) || (target != null && target <= 0)) return setError('Enter the target as an amount above zero.')
    if (f.isClosed && f.closed <= f.opened) return setError('It can only close after the first tracked month.')
    const body: Account = {
      name: f.name.trim(), institution: f.institution.trim() || null, purpose: f.purpose, assetClass: f.assetClass, color: f.color,
      lockedUntil: f.isLocked ? f.lockedUntil : null, opened: f.opened + '-01', closed: f.isClosed ? f.closed + '-01' : null,
      contributedBefore: before, target, notes: f.notes.trim() || null, sort: account?.sort ?? 0,
    }
    setBusy(true); setError('')
    try { await api(account ? `/api/wealth/accounts/${account.id}` : '/api/wealth/accounts', { method: account ? 'PUT' : 'POST', json: body }); onSaved() }
    catch (err) { setError(errorText(err, 'Not saved.')); setBusy(false) }
  }

  async function remove() {
    setBusy(true)
    try { await api(`/api/wealth/accounts/${account!.id}`, { method: 'DELETE' }); onSaved() }
    catch (err) { setError(errorText(err, 'Not deleted.')); setBusy(false) }
  }

  const isInvested = f.assetClass !== 'Cash'
  return (
    <aside className="sheet" aria-labelledby="acc-h">
      <div className="sheet-head">
        <h2 id="acc-h">{account ? 'Edit account' : 'New account'}</h2>
        <button className="btn ghost" onClick={onClose}>Close</button>
      </div>
      <form onSubmit={save} className="stack">
        <div className="name-color">
          <ColorField label="Colour on charts" value={f.color} palette={SUGGESTED} onChange={(c) => set('color', c)} />
          <label className="field grow"><span>Name</span>
            <input ref={first} required maxLength={50} value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Trade Republic" />
          </label>
        </div>
        <label className="field"><span>Institution (optional)</span>
          <input maxLength={50} value={f.institution} onChange={(e) => set('institution', e.target.value)} />
        </label>
        <label className="field"><span>What it’s for</span>
          <select value={f.purpose} onChange={(e) => set('purpose', e.target.value as Account['purpose'])}>{PURPOSES.map((p) => <option key={p}>{p}</option>)}</select>
        </label>
        <label className="field"><span>What it’s held in</span>
          <select value={f.assetClass} onChange={(e) => set('assetClass', e.target.value as Account['assetClass'])}>{ASSET_CLASSES.map((p) => <option key={p}>{p}</option>)}</select>
          {f.assetClass === 'Pension fund' && <span className="muted small">Pension funds always count as locked.</span>}
        </label>
        <MonthField label="First month to track" value={f.opened} onChange={(v) => set('opened', v)} />
        <label className="check"><input type="checkbox" checked={f.isClosed} onChange={(e) => set('isClosed', e.target.checked)} /> Closed, or no longer tracked</label>
        {f.isClosed && <MonthField label="No balance from" value={f.closed} onChange={(v) => set('closed', v)} />}
        {f.assetClass !== 'Pension fund' && (
          <>
            <label className="check"><input type="checkbox" checked={f.isLocked} onChange={(e) => set('isLocked', e.target.checked)} /> Locked: can’t be withdrawn before a date</label>
            {f.isLocked && <DateField label="Locked until" value={f.lockedUntil} onChange={(v) => set('lockedUntil', v)} />}
          </>
        )}
        {isInvested && (
          <label className="field"><span>Put in before the first tracked month (€)</span>
            <input inputMode="decimal" autoComplete="off" value={f.before} onChange={(e) => set('before', e.target.value)} placeholder="Unknown" />
            <span className="muted small">Needed to show your gain. Later contributions go in each check-in.</span>
          </label>
        )}
        <label className="field"><span>Target (€, optional)</span>
          <input inputMode="decimal" autoComplete="off" value={f.target} onChange={(e) => set('target', e.target.value)} placeholder="No target" />
        </label>
        <label className="field"><span>Notes (optional)</span>
          <textarea rows={3} maxLength={2000} value={f.notes} onChange={(e) => set('notes', e.target.value)} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row">
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : account ? 'Save changes' : 'Add account'}</button>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
        </div>
      </form>
      {account && (
        <div className="danger">
          {!confirmDelete
            ? <button className="link" onClick={() => setConfirmDelete(true)}>Delete this account</button>
            : <div className="stack">
                <p>Delete “{account.name}” and its {balances} recorded balance{balances === 1 ? '' : 's'}? Past totals will change. To stop tracking it but keep its history, mark it closed instead.</p>
                <div className="row">
                  <button className="btn danger-btn" onClick={remove} disabled={busy}>Delete</button>
                  <button className="btn" onClick={() => setConfirmDelete(false)}>Keep it</button>
                </div>
              </div>}
        </div>
      )}
    </aside>
  )
}

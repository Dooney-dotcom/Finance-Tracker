import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { api, ApiError, fmtDate, money, REASONS, RECURRENCE, shift, signed, today, type Category, type Lists, type Rec } from './lib'
import { Chevron } from './Dashboard'
import { DateField, Loading, MonthField, Sk, usePopover } from './Controls'
import { Glyph, Icon, RecordIcon } from './icons'

type Filters = {
  monthFrom?: string; monthTo?: string; dateFrom?: string; dateTo?: string
  category?: string; paymentMethod?: string; type?: string; avoidable?: string; recurrence?: string; q?: string
}
const KEYS = ['monthFrom', 'monthTo', 'dateFrom', 'dateTo', 'category', 'paymentMethod', 'type', 'avoidable', 'recurrence', 'q'] as const

const thisMonth = () => today().slice(0, 8) + '01'

function readFilters(): { f: Filters; add: string | null } {
  const q = new URLSearchParams(window.location.hash.split('?')[1] ?? '')
  const f: Filters = {}
  for (const k of KEYS) { const v = q.get(k); if (v) f[k] = v }
  if (!q.has('all') && !f.monthFrom && !f.monthTo && !f.dateFrom && !f.dateTo) f.monthFrom = f.monthTo = thisMonth()
  return { f, add: q.get('add') }
}

function rangeLabel(f: Filters) {
  if (f.dateFrom || f.dateTo) {
    if (f.dateFrom === f.dateTo) return fmtDate(f.dateFrom!, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
    return `${f.dateFrom ? fmtDate(f.dateFrom, { day: 'numeric', month: 'short' }) : '…'} – ${f.dateTo ? fmtDate(f.dateTo) : '…'}`
  }
  if (!f.monthFrom && !f.monthTo) return 'All time'
  if (f.monthFrom === f.monthTo) return fmtDate(f.monthFrom!, { month: 'long', year: 'numeric' })
  if (f.monthFrom?.slice(0, 4) === f.monthTo?.slice(0, 4) && f.monthFrom?.slice(5, 7) === '01' && f.monthTo?.slice(5, 7) === '12') return f.monthFrom!.slice(0, 4)
  return `${fmtDate(f.monthFrom!, { month: 'short', year: 'numeric' })} – ${fmtDate(f.monthTo!, { month: 'short', year: 'numeric' })}`
}

/** Groups records, in the order the API sends them, by local day; records with no date get a bucket for their month. */
function byDay(rows: Rec[]) {
  const thisYear = today().slice(0, 4)
  const groups = new Map<string, { key: string; label: string; recs: Rec[] }>()
  for (const r of rows) {
    const day = r.dateTime?.slice(0, 10)
    const key = day ?? 'm' + r.month
    let g = groups.get(key)
    if (!g) {
      const label = day
        ? fmtDate(day, { weekday: 'long', day: 'numeric', month: 'long', ...(day.slice(0, 4) !== thisYear && { year: 'numeric' }) })
        : `No exact date · ${fmtDate(r.month, { month: 'long', year: 'numeric' })}`
      groups.set(key, g = { key, label, recs: [] })
    }
    g.recs.push(r)
  }
  return [...groups.values()]
}

export function Swatch({ color }: { color: string | null | undefined }) {
  return <span className="key" style={{ background: color ?? 'var(--ochre)' }} />
}

export function RecordsList({ lists, onListsChanged }: { lists: Lists; onListsChanged: () => void }) {
  const initial = useMemo(readFilters, [])
  const [f, setF] = useState<Filters>(initial.f)
  const [q, setQ] = useState(initial.f.q ?? '')
  const [rows, setRows] = useState<Rec[] | null>(null)
  const [truncated, setTruncated] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<Rec | 'new' | null>(initial.add ? 'new' : null)
  const [reload, setReload] = useState(0)
  const catById = useMemo(() => new Map(lists.categories.map((c) => [c.id, c])), [lists])
  const pmById = useMemo(() => new Map(lists.paymentMethods.map((m) => [m.id, m])), [lists])

  // Debounced search, then keep the address bar in step so filters survive reloads and can be linked.
  useEffect(() => { const t = setTimeout(() => setF((p) => ({ ...p, q: q.trim() || undefined })), 250); return () => clearTimeout(t) }, [q])
  useEffect(() => {
    const p = new URLSearchParams()
    for (const k of KEYS) if (f[k]) p.set(k, f[k]!)
    if (!f.monthFrom && !f.monthTo && !f.dateFrom && !f.dateTo) p.set('all', '1')
    history.replaceState(null, '', '#/records?' + p)
  }, [f])

  useEffect(() => {
    const ctrl = new AbortController()
    const p = new URLSearchParams()
    for (const k of KEYS) if (f[k]) p.set(k, f[k]!)
    setLoading(true); setError('')
    api<{ records: Rec[]; truncated: boolean }>(`/api/records?${p}`, { signal: ctrl.signal })
      .then((r) => { setRows(r.records); setTruncated(r.truncated); setLoading(false) })
      .catch((e) => { if (!ctrl.signal.aborted) { setError(e instanceof ApiError ? e.message : 'Couldn’t load records.'); setLoading(false) } })
    return () => ctrl.abort()
  }, [f, reload])

  const set = (patch: Filters) => setF((p) => ({ ...p, ...patch }))
  const singleMonth = !f.dateFrom && !f.dateTo && f.monthFrom && f.monthFrom === f.monthTo
  const totals = (rows ?? []).reduce((t, r) => (r.type === 'Income' ? { ...t, inc: t.inc + r.amount } : { ...t, exp: t.exp + r.amount }), { inc: 0, exp: 0 })
  const filtered = !!(f.category || f.paymentMethod || f.type || f.avoidable || f.recurrence || f.q)
  const allTime = !f.monthFrom && !f.monthTo && !f.dateFrom && !f.dateTo
  const groups: FilterGroup[] = [
    { key: 'category', label: 'Category', options: [['none', 'Uncategorised'], ...lists.categories.map((c) => [c.id, c.kind === 'income' ? `${c.name} (income)` : c.name, c.color] as Opt)] },
    { key: 'paymentMethod', label: 'Paid with', options: [['none', 'Not set'], ...lists.paymentMethods.map((m) => [m.id, m.name] as Opt)] },
    { key: 'avoidable', label: 'Avoidable', options: [['untagged', 'Not tagged'], ['Yes', 'Yes'], ['Partly', 'Partly'], ['No', 'No']] },
    { key: 'recurrence', label: 'How often', options: [['untagged', 'Not tagged'], ...RECURRENCE.map((v) => [v, v] as Opt)] },
  ]

  /** Inline change from the table: save at once, roll back if the server refuses. */
  async function patch(r: Rec, change: Partial<Rec>) {
    const next = { ...r, ...change }
    setRows((rs) => rs?.map((x) => (x.id === r.id ? next : x)) ?? null)
    try { await api(`/api/records/${r.id}`, { method: 'PUT', json: next }); onListsChanged() }
    catch (e) { setRows((rs) => rs?.map((x) => (x.id === r.id ? r : x)) ?? null); setError(e instanceof ApiError ? e.message : 'Change not saved.') }
  }

  return (
    <>
      <header className="rec-head">
        <div className="stepper">
          {singleMonth && <button aria-label="Previous month" onClick={() => set({ monthFrom: shift(f.monthFrom!, 'MONTH', -1), monthTo: shift(f.monthFrom!, 'MONTH', -1) })}><Chevron dir="left" /></button>}
          <h1 className="rec-title">{rangeLabel(f)}</h1>
          {singleMonth && <button aria-label="Next month" onClick={() => set({ monthFrom: shift(f.monthFrom!, 'MONTH', 1), monthTo: shift(f.monthFrom!, 'MONTH', 1) })}><Chevron dir="right" /></button>}
        </div>
        <div className="seg" role="group" aria-label="Period">
          <button aria-pressed={!!singleMonth} onClick={() => !singleMonth && set({ monthFrom: thisMonth(), monthTo: thisMonth(), dateFrom: undefined, dateTo: undefined })}>Month</button>
          <button aria-pressed={allTime} onClick={() => set({ monthFrom: undefined, monthTo: undefined, dateFrom: undefined, dateTo: undefined })}>All time</button>
        </div>
        <div className="actions">
          <a className="btn" href="#/records/import"><Icon name="import" />Import CSV</a>
          <button className="btn primary" onClick={() => setEditing('new')}><Icon name="plus" />Add record</button>
        </div>
      </header>

      <div className="rec-bar" role="search">
        <label className="search-field"><Icon name="search" /><span className="sr-only">Search descriptions and notes</span>
          <input type="search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className="seg" role="group" aria-label="Type">
          {([[undefined, 'All'], ['Expense', 'Expenses'], ['Income', 'Income']] as const).map(([v, l]) => (
            <button key={l} aria-pressed={f.type === v} onClick={() => set({ type: v })}>{l}</button>
          ))}
        </div>
        <span className="bar-sep" aria-hidden="true" />
        <FilterMenu groups={groups} f={f} set={set} matches={loading ? null : rows?.length ?? null} />
        {groups.flatMap((g) => {
          const v = f[g.key]
          if (!v) return []
          return [<span className="filter-chip" key={g.key}><span className="k">{g.label}</span> {g.options.find(([o]) => o === v)?.[1] ?? '—'}
            <button aria-label={`Remove ${g.label} filter`} onClick={() => set({ [g.key]: undefined })}><Icon name="close" /></button></span>]
        })}
      </div>

      {error && <div className="banner" role="alert"><p>{error}</p><button className="btn" onClick={() => setReload((n) => n + 1)}>Retry</button></div>}

      <div className="rec-totals" aria-live="polite">
        {rows && <>
          <dl>
            <div><dt>Spent</dt><dd>{money(totals.exp)}</dd></div>
            <div><dt>Earned</dt><dd className="pos">{money(totals.inc)}</dd></div>
            <div><dt>Net</dt><dd>{signed(totals.inc - totals.exp)}</dd></div>
          </dl>
          <p>{rows.length} record{rows.length === 1 ? '' : 's'}</p>
        </>}
      </div>
      {truncated && <p className="muted small">Showing the latest 2,000. Narrow the filters to see the rest.</p>}

      {rows && rows.length === 0 && !loading && (
        <div className="empty-tag">
          <p>{filtered ? 'Nothing matches these filters.' : 'No records in this period.'}</p>
          {!filtered && <button className="btn primary" onClick={() => setEditing('new')}>Add record</button>}
        </div>
      )}

      {rows && rows.length > 0 && (
        <div className={'feed' + (loading ? ' stale' : '')}>
          {byDay(rows).map(({ key, label, recs }) => (
            <section className="day-card" key={key} aria-label={label}>
              <h2 className="day-head"><span>{label}</span><span className="num">{signed(recs.reduce((s, r) => s + (r.type === 'Income' ? r.amount : -r.amount), 0))}</span></h2>
              <ul>
                {recs.map((r) => {
                  const cat = r.categoryId ? catById.get(r.categoryId) : undefined
                  const kind = r.type === 'Income' ? 'income' : 'expense'
                  return (
                    <li key={r.id} className="rec-row" onClick={(e) => { if (!(e.target as HTMLElement).closest('select, button')) setEditing(r) }}>
                      <RecordIcon category={cat} brand={r.brand} />
                      <div className="rec-main">
                        <button className="row-open" onClick={() => setEditing(r)}>{r.description}</button>
                        {r.notes && <span className="rec-note">{r.notes}</span>}
                        <div className="rec-tags">
                          <span className={'tag' + (cat ? '' : ' unset')}>
                            {cat && <Glyph icon={cat.icon} color={cat.color} className="glyph mini" />}
                            <select aria-label={`Category for ${r.description}`} value={r.categoryId ?? ''} onChange={(e) => patch(r, { categoryId: e.target.value || null })}>
                              <option value="">Add category</option>
                              {lists.categories.filter((c) => c.kind === kind).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                          </span>
                          {r.type === 'Expense' && (
                            <span className={'tag' + (r.avoidable ? ` av-${r.avoidable.toLowerCase()}` : ' unset')}>
                              {r.avoidable && <span className="av-bar" aria-hidden="true"><i /><i /><i /></span>}
                              <select aria-label={`Avoidable for ${r.description}`} value={r.avoidable ?? ''}
                                onChange={(e) => patch(r, { avoidable: (e.target.value || null) as Rec['avoidable'] })}>
                                <option value="">Tag avoidable</option><option value="Yes">Avoidable</option><option value="Partly">Partly avoidable</option><option value="No">Needed</option>
                              </select>
                            </span>
                          )}
                          {r.type === 'Expense' && (
                            <span className={'tag' + (!r.recurrence ? ' unset' : r.recurrence === 'One-off' ? ' quiet' : '')}>
                              <select aria-label={`How often for ${r.description}`} value={r.recurrence ?? ''}
                                onChange={(e) => patch(r, { recurrence: (e.target.value || null) as Rec['recurrence'] })}>
                                <option value="">How often?</option>{RECURRENCE.map((v) => <option key={v}>{v}</option>)}
                              </select>
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="rec-side">
                        <span className={'amt' + (r.type === 'Income' ? ' pos' : '')}>{r.type === 'Income' ? '+' : '−'}{money(r.amount)}</span>
                        <small>{[r.dateTime?.slice(11, 16), r.paymentMethodId ? pmById.get(r.paymentMethodId)?.name : null].filter(Boolean).join(' · ')}</small>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
      {!rows && loading && <RecordsSkeleton />}

      {editing && (
        <RecordPanel rec={editing === 'new' ? null : editing} lists={lists} defaultDate={initial.add ?? (singleMonth && f.monthFrom !== thisMonth() ? f.monthFrom! : today())}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); setReload((n) => n + 1); onListsChanged() }} />
      )}
    </>
  )
}

type Opt = [value: string, label: string, color?: string | null]
type FilterGroup = { key: 'category' | 'paymentMethod' | 'avoidable' | 'recurrence'; label: string; options: Opt[] }

/** One Filters button for the four list filters; the panel stays open so several can be set in a row. */
function FilterMenu({ groups, f, set, matches }: { groups: FilterGroup[]; f: Filters; set: (p: Filters) => void; matches: number | null }) {
  const anchor = useRef<HTMLButtonElement>(null)
  const { pop } = usePopover(anchor)
  const active = groups.filter((g) => f[g.key]).length
  return (
    <>
      <button ref={anchor} className="btn small" aria-haspopup="dialog" onClick={() => pop.current?.showPopover()}>
        <Icon name="filter" />Filters{active > 0 && <span className="count-badge">{active}</span>}
      </button>
      <div ref={pop} popover="auto" className="pop filter-pop" role="dialog" aria-label="Filters">
        {groups.map((g) => (
          <fieldset key={g.key}>
            <legend>{g.label}</legend>
            {g.options.map(([v, l, color]) => (
              <button key={v} className="opt" aria-pressed={f[g.key] === v} onClick={() => set({ [g.key]: f[g.key] === v ? undefined : v })}>
                {color && <span className="key" style={{ background: color }} />}{l}
              </button>
            ))}
          </fieldset>
        ))}
        <div className="pop-foot filter-foot">
          <button className="link" disabled={!active} onClick={() => set({ category: undefined, paymentMethod: undefined, avoidable: undefined, recurrence: undefined })}>Clear all</button>
          <span className="muted small">{matches === null ? '…' : `${matches} record${matches === 1 ? '' : 's'} match`}</span>
        </div>
      </div>
    </>
  )
}

export const parseAmount = (s: string) => Number(s.replace(/\s/g, '').replace(',', '.'))

export function RecordPanel({ rec, lists, defaultDate, onClose, onSaved }:
  { rec: Rec | null; lists: Lists; defaultDate: string; onClose: () => void; onSaved: () => void }) {
  const [type, setType] = useState<Rec['type']>(rec?.type ?? 'Expense')
  const [amount, setAmount] = useState(rec ? rec.amount.toFixed(2) : '')
  const [description, setDescription] = useState(rec?.description ?? '')
  const [recurrence, setRecurrence] = useState<Rec['recurrence']>(rec?.recurrence ?? null)
  const [undated, setUndated] = useState(rec ? rec.dateTime == null : false)
  const [dateTime, setDateTime] = useState(rec?.dateTime ?? `${defaultDate}T12:00`)
  const [month, setMonth] = useState((rec?.month ?? defaultDate).slice(0, 7))
  const [categoryId, setCategoryId] = useState(rec?.categoryId ?? '')
  const [paymentMethodId, setPaymentMethodId] = useState(rec?.paymentMethodId ?? '')
  const [avoidable, setAvoidable] = useState<Rec['avoidable']>(rec?.avoidable ?? null)
  const [reason, setReason] = useState(rec?.reason ?? '')
  const [notes, setNotes] = useState(rec?.notes ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const first = useRef<HTMLInputElement>(null)
  const kind = type === 'Income' ? 'income' : 'expense'
  const categories: Category[] = lists.categories.filter((c) => c.kind === kind)

  useEffect(() => { first.current?.focus() }, [])
  useEffect(() => {
    // Escape closes the topmost thing only: an open calendar, palette or dropdown handles its own.
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target as HTMLElement).closest('select, [popover]')) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  function switchType(t: Rec['type']) {
    setType(t)
    if (categoryId && !lists.categories.some((c) => c.id === categoryId && c.kind === (t === 'Income' ? 'income' : 'expense'))) setCategoryId('')
    if (t === 'Income') { setAvoidable(null); setRecurrence(null); setReason('') }
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    const a = parseAmount(amount)
    if (!description.trim()) return setError('Add a short description.')
    if (!(a > 0)) return setError('Enter an amount above zero, like 12.50.')
    const body: Rec = {
      description: description.trim(), amount: Math.round(a * 100) / 100, type,
      dateTime: undated ? null : dateTime, month: undated ? `${month}-01` : `${dateTime.slice(0, 7)}-01`,
      categoryId: categoryId || null, paymentMethodId: paymentMethodId || null,
      avoidable: type === 'Expense' ? avoidable : null, recurrence: type === 'Expense' ? recurrence : null, reason: type === 'Expense' ? reason || null : null, notes: notes.trim() || null,
    }
    // Keep a record's own month when its date didn't change (e.g. a bill filed under the previous month).
    if (rec && !undated && rec.dateTime === dateTime) body.month = rec.month
    setBusy(true); setError('')
    try {
      await api(rec ? `/api/records/${rec.id}` : '/api/records', { method: rec ? 'PUT' : 'POST', json: body })
      onSaved()
    } catch (err) { setError(err instanceof ApiError ? err.message : 'Not saved.') } finally { setBusy(false) }
  }

  async function remove() {
    setBusy(true)
    try { await api(`/api/records/${rec!.id}`, { method: 'DELETE' }); onSaved() }
    catch (err) { setError(err instanceof ApiError ? err.message : 'Not deleted.'); setBusy(false) }
  }

  return (
    <aside className="sheet" aria-labelledby="sheet-h">
      <div className="sheet-head">
        <h2 id="sheet-h">{rec ? 'Edit record' : 'New record'}</h2>
        <button className="btn ghost" onClick={onClose}>Close</button>
      </div>
      <form onSubmit={save} className="stack">
        <div className="seg wide" role="group" aria-label="Type">
          <button type="button" aria-pressed={type === 'Expense'} onClick={() => switchType('Expense')}>Expense</button>
          <button type="button" aria-pressed={type === 'Income'} onClick={() => switchType('Income')}>Income</button>
        </div>
        <label className="field"><span>Description</span>
          <input ref={first} required maxLength={200} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Lidl" />
        </label>
        <label className="field"><span>Amount (€)</span>
          <input required inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
        </label>
        {!undated
          ? <div className="date-time">
              <DateField label="Date" value={dateTime.slice(0, 10)} onChange={(d) => setDateTime(d + dateTime.slice(10))} />
              <label className="field"><span>Time</span>
                <input type="time" step="1" required value={dateTime.slice(11)} onChange={(e) => setDateTime(dateTime.slice(0, 11) + (e.target.value || '12:00'))} /></label>
            </div>
          : <MonthField label="Month" value={month} onChange={setMonth} />}
        <label className="check"><input type="checkbox" checked={undated} onChange={(e) => setUndated(e.target.checked)} /> I don’t know the exact date</label>
        <label className="field"><span>Category</span>
          <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Uncategorised</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {categories.length === 0 && <span className="muted small">No {kind} categories yet. <a href="#/records/categories">Add one</a></span>}
        </label>
        <label className="field"><span>Paid with</span>
          <select value={paymentMethodId} onChange={(e) => setPaymentMethodId(e.target.value)}>
            <option value="">Not set</option>
            {lists.paymentMethods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
        {type === 'Expense' && (
          <>
            <fieldset className="field">
              <legend>How often?</legend>
              <div className="seg wide">
                {RECURRENCE.map((v) => (
                  <button type="button" key={v} aria-pressed={recurrence === v} onClick={() => setRecurrence(recurrence === v ? null : v)}>{v}</button>
                ))}
              </div>
            </fieldset>
            <fieldset className="field">
              <legend>Avoidable?</legend>
              <div className="seg wide">
                {(['Yes', 'Partly', 'No'] as const).map((v) => (
                  <button type="button" key={v} aria-pressed={avoidable === v} onClick={() => setAvoidable(avoidable === v ? null : v)}>{v}</button>
                ))}
              </div>
            </fieldset>
            <label className="field"><span>Why did you buy it? (optional)</span>
              <select value={reason} onChange={(e) => setReason(e.target.value)}>
                <option value="">—</option>
                {REASONS.map((r) => <option key={r}>{r}</option>)}
              </select>
            </label>
          </>
        )}
        <label className="field"><span>Notes (optional)</span>
          <textarea rows={3} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row">
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : rec ? 'Save changes' : 'Add record'}</button>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
        </div>
      </form>
      {rec && (
        <div className="danger">
          {!confirmDelete
            ? <button className="link" onClick={() => setConfirmDelete(true)}>Delete this record</button>
            : <div className="stack">
                <p>Delete “{rec.description}”, {money(rec.amount)}? This can’t be undone.</p>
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

/** The feed with placeholder rows, sized like real ones. */
export function RecordsSkeleton() {
  return (
    <Loading label="records" className="feed">
      {[3, 4].map((n, d) => (
        <div className="day-card" key={d}>
          <div className="day-head"><Sk w={160} /></div>
          <ul>
            {Array.from({ length: n }, (_, r) => (
              <li key={r} className="rec-row">
                <Sk shape="block" w={44} h={44} />
                <div className="rec-main"><Sk w={`${35 + ((r * 17) % 30)}%`} /><div className="rec-tags"><Sk w={90} h={24} /><Sk w={80} h={24} /></div></div>
                <div className="rec-side"><Sk w={70} /></div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </Loading>
  )
}

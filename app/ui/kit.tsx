'use client';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Snapshot } from '../../lib/types.ts';
import type { Filters } from '../../lib/metrics.ts';
import { inr, exact } from '../../lib/format.ts';

export type Drill = { title: string; orgIds: string[]; dealIds?: string[] };
export type Ctx = {
  s: Snapshot; filters: Filters; setFilters: (f: Filters) => void; me: string; mine: boolean;
  act: (action: string, payload: any) => Promise<void>;
  open: (orgId: string) => void; drill: (d: Drill) => void; go: (screen: string) => void; ask: (q: string) => void;
};
export const AppCtx = createContext<Ctx>(null as any);
export const useApp = () => useContext(AppCtx);

export const ownerName = (s: Snapshot, id: string) => s.owners.find(o => o.id === id)?.name ?? '—';
export const orgName = (s: Snapshot, id: string | null) => s.organizations.find(o => o.id === id)?.alias ?? '—';
export const ownerOptions = (s: Snapshot) => s.owners.map(o => [o.id, o.name] as [string, string]);

const CHIPS = { observed: '● Observed', modeled: 'ƒ Modeled', projected: '◌ Projected', risk: '▲ At risk', na: '⊘ Unavailable', ok: '✓ OK', signed: '✎ Signed' };
export function Chip({ kind, children }: { kind: keyof typeof CHIPS; children?: ReactNode }) {
  return <span className={`chip ${kind}`}>{children ?? CHIPS[kind]}</span>;
}

export function Money({ v }: { v: number }) {
  return <span className="num" title={exact(v)}>{inr(v)}</span>;
}

export function Tile({ label, value, tone = '', chip, note, onClick }: { label: string; value: ReactNode; tone?: string; chip?: ReactNode; note?: ReactNode; onClick?: () => void }) {
  const body = (<><span className="label">{label}</span><span className="value">{value}</span>{note && <span className="small muted">{note}</span>}{chip}</>);
  return onClick ? <button className={`tile ${tone}`} onClick={onClick} aria-label={`${label}: show records`}>{body}</button> : <div className={`tile ${tone}`}>{body}</div>;
}

export function Card({ title, sub, actions, children }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="card">
      <header><div><h2>{title}</h2>{sub && <div className="small muted">{sub}</div>}</div>{actions}</header>
      {children}
    </section>
  );
}

export type Column<T> = { label: string; cell: (row: T) => ReactNode; sort?: (row: T) => string | number; right?: boolean };
export function Table<T>({ columns, rows, rowKey, empty = 'No records match.', pageSize = 50, stack }: { columns: Column<T>[]; rows: T[]; rowKey: (r: T) => string; empty?: string; pageSize?: number; stack?: boolean }) {
  const [sort, setSort] = useState<{ i: number; dir: 1 | -1 } | null>(null);
  const [page, setPage] = useState(0);
  const sorted = sort ? [...rows].sort((a, b) => { const f = columns[sort.i].sort!; const x = f(a), y = f(b); return (x < y ? -1 : x > y ? 1 : 0) * sort.dir; }) : rows;
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const p = Math.min(page, pages - 1);
  return (
    <>
      <div className="table-wrap">
        <table className={stack ? 'stackable' : ''}>
          <thead><tr>{columns.map((c, i) => (
            <th key={c.label} className={c.right ? 'r' : ''} aria-sort={sort?.i === i ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
              {c.sort ? <button onClick={() => setSort(x => ({ i, dir: x?.i === i && x.dir === 1 ? -1 : 1 }))}>{c.label} {sort?.i === i ? (sort.dir === 1 ? '↑' : '↓') : '↕'}</button> : c.label}
            </th>))}</tr></thead>
          <tbody>{sorted.slice(p * pageSize, (p + 1) * pageSize).map(r => (
            <tr key={rowKey(r)}>{columns.map(c => <td key={c.label} data-label={c.label} className={c.right ? 'r' : ''}>{c.cell(r)}</td>)}</tr>))}</tbody>
        </table>
      </div>
      {!rows.length && <div className="empty">{empty}</div>}
      {pages > 1 && <div className="row small" style={{ marginTop: 8 }}><button className="btn mini" disabled={!p} onClick={() => setPage(p - 1)}>Previous</button><span>Page {p + 1} of {pages} · {rows.length} records</span><button className="btn mini" disabled={p >= pages - 1} onClick={() => setPage(p + 1)}>Next</button></div>}
    </>
  );
}

export type Field = {
  name: string; label: string; type?: 'text' | 'number' | 'date' | 'select' | 'textarea' | 'checkbox';
  options?: (string | [string, string])[]; required?: boolean; wide?: boolean; optionalSelect?: boolean;
};
export function Select({ value, onChange, options, label, all }: { value: string; onChange: (v: string) => void; options: (string | [string, string])[]; label: string; all?: string }) {
  return (
    <select aria-label={label} value={value} onChange={e => onChange(e.target.value)}>
      {all !== undefined && <option value="">{all}</option>}
      {options.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{t}</option>; })}
    </select>
  );
}

/** One form used by every editor. Server validation messages appear inline; nothing is saved on error. */
export function Form({ fields, initial = {}, submit, onSubmit, onDone, note, tone = 'primary' }: { fields: Field[]; initial?: Record<string, any>; submit: string; onSubmit: (v: Record<string, any>) => Promise<void>; onDone?: () => void; note?: ReactNode; tone?: string }) {
  const start = () => Object.fromEntries(fields.map(f => [f.name, initial[f.name] ?? (f.type === 'checkbox' ? false : f.type === 'select' && !f.optionalSelect ? (Array.isArray(f.options?.[0]) ? f.options![0][0] : f.options?.[0]) : '')]));
  const [v, setV] = useState<Record<string, any>>(start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <form className="form form-box" onSubmit={async e => {
      e.preventDefault(); setBusy(true); setError('');
      try { await onSubmit(v); if (!onDone) setV(start()); onDone?.(); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
    }}>
      {fields.map(f => {
        const set = (x: any) => setV(p => ({ ...p, [f.name]: x }));
        const common = { required: f.required, value: v[f.name] ?? '', onChange: (e: any) => set(e.target.value) };
        return (
          <label key={f.name} className={`field ${f.wide ? 'wide' : ''}`}>
            {f.label}{f.required ? ' *' : ''}
            {f.type === 'select' ? <select {...common}>{f.optionalSelect && <option value="">None</option>}{f.options!.map(o => { const [val, t] = Array.isArray(o) ? o : [o, o]; return <option key={val} value={val}>{t}</option>; })}</select>
              : f.type === 'textarea' ? <textarea {...common} />
              : f.type === 'checkbox' ? <input type="checkbox" checked={!!v[f.name]} onChange={e => set(e.target.checked)} />
              : <input {...common} type={f.type ?? 'text'} step={f.type === 'number' ? 1 : undefined} min={f.type === 'number' ? 0 : undefined} />}
          </label>
        );
      })}
      {note && <div className="wide small muted">{note}</div>}
      {error && <div className="wide banner risk" role="alert">{error}</div>}
      <div className="row"><button className={`btn ${tone}`} disabled={busy}>{busy ? 'Saving…' : submit}</button>{onDone && <button type="button" className="btn" onClick={onDone}>Cancel</button>}</div>
    </form>
  );
}

/** A button that reveals a form in place. */
export function Reveal({ label, children, mini = true }: { label: string; children: (close: () => void) => ReactNode; mini?: boolean }) {
  const [on, setOn] = useState(false);
  return on ? <div style={{ flexBasis: '100%', width: '100%' }}>{children(() => setOn(false))}</div> : <button type="button" className={`btn ${mini ? 'mini' : ''}`} onClick={() => setOn(true)}>{label}</button>;
}

export function Drawer({ title, onClose, narrow, children }: { title: ReactNode; onClose: () => void; narrow?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    addEventListener('keydown', key);
    return () => { removeEventListener('keydown', key); before?.focus(); };
  }, []);
  return (
    <div className="scrim" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className={`drawer ${narrow ? 'narrow' : ''}`} role="dialog" aria-modal="true" tabIndex={-1} ref={ref}>
        <div className="head"><div>{title}</div><button className="btn" onClick={onClose}>Close ✕</button></div>
        {children}
      </div>
    </div>
  );
}

export function OrgLink({ id }: { id: string | null }) {
  const { s, open } = useApp();
  return id ? <button className="linkbtn" onClick={() => open(id)}>{orgName(s, id)}</button> : <span className="muted">Team-wide</span>;
}

/** SVG line chart with a table alternative. Dashed = projected. */
export function LineChart({ points, series, format }: { points: Record<string, any>[]; series: { key: string; label: string; color: string; dashed?: boolean }[]; format: (n: number) => string }) {
  if (points.length < 2) return <div className="empty">Insufficient data for a trend.</div>;
  const W = 640, H = 200, P = 46;
  const max = Math.max(1, ...points.flatMap(p => series.map(s => p[s.key])));
  const x = (i: number) => P + (i / (points.length - 1)) * (W - P - 8);
  const y = (v: number) => H - 22 - (v / max) * (H - 34);
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Trend of ${series.map(s => s.label).join(', ')}. A data table follows.`}>
        {[0, 0.5, 1].map(t => <g key={t}><line x1={P} x2={W - 8} y1={y(max * t)} y2={y(max * t)} stroke="#e2e8f0" /><text x={P - 6} y={y(max * t) + 4} fontSize="10" textAnchor="end" fill="#5b6778">{format(Math.round(max * t))}</text></g>)}
        {series.map(s => <polyline key={s.key} fill="none" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dashed ? '6 4' : undefined} points={points.map((p, i) => `${x(i)},${y(p[s.key])}`).join(' ')} />)}
        <text x={P} y={H - 6} fontSize="10" fill="#5b6778">{points[0].date}</text><text x={W - 8} y={H - 6} fontSize="10" fill="#5b6778" textAnchor="end">{points.at(-1)!.date}</text>
      </svg>
      <div className="row small">{series.map(s => <span key={s.key}><span aria-hidden style={{ display: 'inline-block', width: 18, borderTop: `3px ${s.dashed ? 'dashed' : 'solid'} ${s.color}`, verticalAlign: 'middle', marginRight: 5 }} />{s.label}: <b className="num">{format(points.at(-1)![s.key])}</b></span>)}</div>
      <details className="small"><summary>Show as table</summary><div className="table-wrap"><table><thead><tr><th>Week ending</th>{series.map(s => <th key={s.key} className="r">{s.label}</th>)}</tr></thead><tbody>{points.map(p => <tr key={p.date}><td>{p.date}</td>{series.map(s => <td key={s.key} className="r">{format(p[s.key])}</td>)}</tr>)}</tbody></table></div></details>
    </>
  );
}

/** Minimal, injection-safe markdown: paragraphs, bullets, bold, record links and web sources. */
export function Markdown({ text, onRecord }: { text: string; onRecord: (kind: string, id: string) => void }) {
  const inline = (t: string) => t.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <b key={i}>{inline(part.slice(2, -2))}</b>;
    const m = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
    if (!m) return part;
    const rec = m[2].match(/^#(org|brand):([\w-]+)$/);
    if (rec) return <button key={i} className="linkbtn" onClick={() => onRecord(rec[1], rec[2])}>{m[1]}</button>;
    return /^https?:\/\//.test(m[2]) ? <a key={i} href={m[2]} target="_blank" rel="noreferrer noopener">{m[1]}</a> : m[1];
  });
  const blocks: ReactNode[] = [];
  let list: ReactNode[] = [];
  const flush = () => { if (list.length) { blocks.push(<ul key={`u${blocks.length}`}>{list}</ul>); list = []; } };
  text.split('\n').forEach((line, i) => {
    const bullet = line.match(/^\s*(?:[-*•]|\d+\.)\s+(.*)$/);
    if (bullet) list.push(<li key={i}>{inline(bullet[1])}</li>);
    else if (line.trim()) { flush(); blocks.push(<p key={i}>{inline(line.replace(/^#+\s*/, ''))}</p>); }
    else flush();
  });
  flush();
  return <>{blocks}</>;
}

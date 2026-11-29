'use client';
import { useEffect, useRef, useState } from 'react';
import { TASK_TYPES } from '../../lib/actions-shared.ts';
import { daysBetween } from '../../lib/format.ts';
import type { Snapshot } from '../../lib/types.ts';
import type { Filters } from '../../lib/metrics.ts';
import { Markdown, Chip, Form, ownerName, ownerOptions, orgName } from './kit.tsx';

export type Proposal = { actionId: string; title: string; type: string; deal_id: string | null; org_id: string | null; initiative_id: string | null; owner_id: string; due_date: string; priority: string; description: string; reason: string; state?: string };
export type Message = { role: 'user' | 'assistant'; text: string; used?: { tool: string; args: unknown; result: unknown }[]; proposals?: Proposal[]; error?: boolean; model?: string; unverified?: string[] };
export type Thread = { id: string; messages: Message[] };

type Props = {
  dataset: 'techfest' | 'campusfest'; s?: Snapshot; asOf?: string; filters: Filters; viewing: string; thread: Thread; setThread: (f: (t: Thread) => Thread) => void;
  pending: string; clearPending: () => void; onClose: () => void; onRecord: (kind: string, id: string) => void; act?: (a: string, p: any) => Promise<void>;
};

export default function Assistant(p: Props) {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'analyst' | 'research'>('analyst');
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => { log.current?.scrollTo(0, log.current.scrollHeight); }, [p.thread.messages.length, busy]);
  useEffect(() => { if (p.pending) { setInput(p.pending); setTab('analyst'); p.clearPending(); } }, [p.pending]);

  const left = p.s ? daysBetween(p.s.dataset.as_of, p.s.dataset.festival_opening) : null;
  const phase = left == null ? 'history' : left > 75 ? 'outreach' : left > 10 ? 'closing' : 'execution';
  const suggestions = {
    history: ['How much cash was received by opening day?', 'Which of the six campaigns performed best, and on what evidence?', 'How many cash vs in-kind partnerships were confirmed?', 'Were any MoUs signed?'],
    outreach: ['Who replied?', 'Which verified leads have not been contacted?', 'What angle can I pitch to my next sponsor?'],
    closing: ['Which approval is stalled?', 'Which MoUs lack signatures?', 'What cash is scheduled before opening?', 'We are short of the target. Which three actions should we take this week?', 'Why did the opening-day forecast drop?'],
    execution: ['Which deliverables are at risk?', 'Who is visiting today?', 'What work is mine?'],
  }[phase];

  const patchProposal = (id: string, state: string) => p.setThread(t => ({ ...t, messages: t.messages.map(m => ({ ...m, proposals: m.proposals?.map(x => (x.actionId === id ? { ...x, state } : x)) })) }));

  async function send(text: string) {
    if (!text.trim() || busy) return;
    const history: Message[] = [...p.thread.messages, { role: 'user', text: text.trim() }];
    p.setThread(t => ({ ...t, messages: history }));
    setInput('');
    setBusy(true);
    try {
      const res = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dataset: p.dataset, asOf: p.asOf, filters: p.filters, viewing: p.viewing, conversationId: p.thread.id, messages: history.filter(m => !m.error).map(m => ({ role: m.role, text: m.text })) }) });
      const data = await res.json();
      const reply: Message = res.ok ? { role: 'assistant', text: data.text, used: data.used, proposals: data.proposals, model: data.model, unverified: data.unverified } :{ role: 'assistant', text: data.error, error: true };
      p.setThread(t => ({ id: data.conversationId ?? t.id, messages: [...history, reply] }));
    } catch {
      p.setThread(t => ({ ...t, messages: [...history, { role: 'assistant', text: 'Could not reach the server. No data was changed.', error: true }] }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside className="ai" aria-label="AI Growth Analyst">
      <header>
        <div><h2>AI Growth Analyst</h2><div className="small muted">{p.dataset === 'techfest' ? 'Reads current saved records' : `Historical, read-only, as of ${p.asOf}`}{p.viewing ? ` · viewing ${p.viewing}` : ''}</div></div>
        <button className="btn mini" onClick={p.onClose} aria-label="Close analyst">✕</button>
      </header>
      <div className="row" style={{ padding: '6px 12px' }}>
        <button className={`btn mini ${tab === 'analyst' ? 'primary' : ''}`} aria-pressed={tab === 'analyst'} onClick={() => setTab('analyst')}>Data analyst</button>
        <button className={`btn mini ${tab === 'research' ? 'primary' : ''}`} aria-pressed={tab === 'research'} onClick={() => setTab('research')}>Company pitch research</button>
        {p.thread.messages.length > 0 && tab === 'analyst' && <button className="btn mini" onClick={() => p.setThread(() => ({ id: crypto.randomUUID(), messages: [] }))}>New chat</button>}
      </div>
      {tab === 'research' ? <Research /> : <>
        <div className="log" ref={log} aria-live="polite">
          {!p.thread.messages.length && <>
            <div className="small muted">Ask anything about this dataset. Answers come from lookups on the app’s records, show the data used, and say when evidence is missing.</div>
            {suggestions.map(q => <button key={q} className="btn" style={{ height: 'auto', padding: '6px 10px', textAlign: 'left', whiteSpace: 'normal' }} onClick={() => send(q)}>{q}</button>)}
          </>}
          {p.thread.messages.map((m, i) => (
            <div key={i} className={m.error ? 'banner risk' : `msg ${m.role}`}>
              {m.role === 'user' ? m.text : <Markdown text={m.text} onRecord={p.onRecord} />}
              {!!m.unverified?.length && <div className="banner risk small" role="alert" style={{ marginTop: 6 }}>▲ Check before using: {m.unverified.join(', ')} {m.unverified.length > 1 ? 'do' : 'does'} not appear in the looked-up data. It may be the model’s own arithmetic or an error.</div>}
              {m.used && m.used.length > 0 &&<details className="small" style={{ marginTop: 6 }}><summary>Data used: {m.used.length} lookup{m.used.length > 1 ? 's' : ''} · {m.model}</summary>{m.used.map((u, j) => <details key={j}><summary className="num">{u.tool}({JSON.stringify(u.args).slice(0, 90)})</summary><pre>{JSON.stringify(u.result, null, 1).slice(0, 6000)}</pre></details>)}</details>}
              {m.proposals?.map(x => <ProposalCard key={x.actionId} x={x} s={p.s} act={p.act} onState={st => patchProposal(x.actionId, st)} />)}
            </div>
          ))}
          {busy && <div className="msg assistant muted">Looking up records…</div>}
        </div>
        <form className="composer" onSubmit={e => { e.preventDefault(); send(input); }}>
          <textarea aria-label="Question for the analyst" style={{ flex: 1 }} maxLength={4000} value={input} placeholder="Ask about funnel, cash, deals, campaigns…" onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }} />
          <button className="btn primary" disabled={busy || !input.trim()}>Ask</button>
        </form>
      </>}
    </aside>
  );
}

function ProposalCard({ x, s, act, onState }: { x: Proposal; s?: Snapshot; act?: Props['act']; onState: (s: string) => void }) {
  const [edit, setEdit] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!s || !act) return null;
  const run = async (action: string, payload: any, state: string) => {
    setBusy(true);
    setError('');
    try { await act(action, payload); onState(state); } catch (e) { setError((e as Error).message); throw e; } finally { setBusy(false); }
  };
  return (
    <div className="proposal" style={{ marginTop: 8 }}>
      <b>Proposed task {x.state ? '' : '(not saved)'}</b>
      <div>{x.title}</div>
      <div className="small">Sponsor: {x.org_id ? orgName(s, x.org_id) : 'team-wide'} · Owner: {ownerName(s, x.owner_id)} · Due: {x.due_date} · {x.priority} · {x.type}</div>
      <div className="small"><b>Why:</b> {x.reason}</div>
      <div className="small muted">Confirming creates one task. It changes no payment, receipt or stage and sends no message.</div>
      {error && <div className="banner risk small" role="alert">{error}</div>}
      {x.state ? <div style={{ marginTop: 6 }}>{x.state === 'confirmed' ? <Chip kind="ok">✓ Confirmed and saved (see Today and Execution)</Chip> : <Chip kind="na">Cancelled, nothing changed</Chip>}</div>
        : edit ? <Form submit="Confirm edited task" onDone={() => setEdit(false)} initial={x}
          fields={[{ name: 'title', label: 'Title', required: true, wide: true }, { name: 'owner_id', label: 'Owner', type: 'select', options: ownerOptions(s) }, { name: 'due_date', label: 'Due', type: 'date', required: true }, { name: 'priority', label: 'Priority', type: 'select', options: ['High', 'Medium', 'Low'] }, { name: 'type', label: 'Type', type: 'select', options: [...TASK_TYPES] }, { name: 'description', label: 'Description', type: 'textarea', wide: true }]}
          onSubmit={v => run('ai.confirm', { action_id: x.actionId, edits: { title: v.title, owner_id: v.owner_id, due_date: v.due_date, priority: v.priority, type: v.type, description: v.description } }, 'confirmed')} />
        : <div className="row" style={{ marginTop: 6 }}>
          <button className="btn primary" disabled={busy} onClick={() => run('ai.confirm', { action_id: x.actionId }, 'confirmed').catch(() => {})}>Confirm</button>
          <button className="btn" onClick={() => setEdit(true)}>Edit</button>
          <button className="btn" disabled={busy} onClick={() => run('ai.cancel', { action_id: x.actionId }, 'cancelled').catch(() => {})}>Cancel</button>
        </div>}
    </div>
  );
}

function Research() {
  const [company, setCompany] = useState('');
  const [angle, setAngle] = useState('');
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<{ text?: string; sources?: { title: string; url: string }[]; error?: string } | null>(null);
  return (
    <div className="log">
      <div className="banner na small">For a <b>new, real company</b> only. It uses web search and is separate from the scenario’s dummy sponsors; no app records are sent. Needs a paid-tier Gemini key (web search is not in the free tier). Verify every fact at its source.</div>
      <form className="stack" onSubmit={async e => {
        e.preventDefault();
        setBusy(true);
        setOut(null);
        try {
          const res = await fetch('/api/research', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company, angle }) });
          setOut(await res.json());
        } catch { setOut({ error: 'Could not reach the server.' }); } finally { setBusy(false); }
      }}>
        <label className="field">Real company name<input required maxLength={100} value={company} onChange={e => setCompany(e.target.value)} /></label>
        <label className="field">What are you hoping to offer? (optional)<input maxLength={300} value={angle} onChange={e => setAngle(e.target.value)} /></label>
        <button className="btn primary" disabled={busy}>{busy ? 'Researching…' : 'Research a pitch'}</button>
      </form>
      {out?.error && <div className="banner risk" role="alert">{out.error}</div>}
      {out?.text && <div className="msg assistant"><Markdown text={out.text} onRecord={() => {}} /><h3 style={{ marginTop: 8 }}>Sources</h3><ul>{out.sources!.map(s => <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer noopener">{s.title}</a></li>)}</ul></div>}
    </div>
  );
}

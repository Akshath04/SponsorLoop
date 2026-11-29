'use client';
import { useState } from 'react';
import { scope, groupBy, type DealState } from '../../lib/metrics.ts';
import { inr, niceDate, istDate, STAGE_LABEL, MOTIVATIONS } from '../../lib/format.ts';
import type { Org } from '../../lib/types.ts';
import { useApp, Card, Chip, Table, Form, Select, Money, ownerName, ownerOptions } from './kit.tsx';

export function orgRows(s: ReturnType<typeof useApp>['s'], orgs: Org[], states: DealState[]) {
  const deals = groupBy(states, d => d.deal.org_id), ints = groupBy(s.interactions, i => i.org_id), contacts = groupBy(s.contacts, c => c.org_id);
  return orgs.map(o => {
    const ds = deals.get(o.id) ?? [];
    const main = ds.find(d => d.active) ?? ds[0];
    const list = [...(ints.get(o.id) ?? [])].sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));
    const lastMeaningful = list.filter(i => i.meaningful).at(-1);
    const next = list.filter(i => i.next_action).at(-1);
    const task = s.tasks.filter(t => t.org_id === o.id && t.status !== 'done').sort((a, b) => a.due_date.localeCompare(b.due_date))[0];
    const contact = contacts.get(o.id)?.[0];
    const payment = ds.flatMap(d => d.schedule).filter(i => i.unpaid > 0).sort((a, b) => a.due_date.localeCompare(b.due_date))[0];
    const flags = [...new Set(ds.flatMap(d => d.flags))];
    if (list.some(i => i.needs_response)) flags.push('Inbound unanswered');
    return {
      o, main, stage: main?.stage ?? (list.length ? 'contacted' : 'prospect'),
      value: ds.reduce((a, d) => a + (d.signed ? d.signedCash : d.deal.estimated_value), 0), contact,
      last: lastMeaningful ? istDate(lastMeaningful.occurred_at) : null,
      next: task ? { text: task.title, due: task.due_date } : next ? { text: next.next_action, due: next.next_action_due } : null,
      blocker: ds.flatMap(d => d.openBlockers)[0], payment, flags,
    };
  });
}

export default function Pipeline() {
  const { s, filters, me, mine, open, act } = useApp();
  const [q, setQ] = useState('');
  const [lane, setLane] = useState('');
  const [owner, setOwner] = useState('');
  const [stage, setStage] = useState('');
  const [risk, setRisk] = useState(false);
  const [adding, setAdding] = useState(false);
  const scoped = scope(s, filters);
  const rows = orgRows(s, scoped.orgs, scoped.deals).filter(r =>
    (!q || `${r.o.alias} ${r.o.industry} ${r.o.motivation} ${r.contact?.alias ?? ''}`.toLowerCase().includes(q.toLowerCase()))
    && (!lane || r.o.lane_id === lane) && (!(mine ? me : owner) || r.o.owner_id === (mine ? me : owner)) && (!stage || r.stage === stage) && (!risk || r.flags.length))
    .sort((a, b) => b.value - a.value);
  const lanes = s.lanes.map(l => [l.id, l.name] as [string, string]);

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}><h1>Sponsor Pipeline</h1><button className="btn primary" onClick={() => setAdding(!adding)}>+ Add prospect</button></div>
      {adding && <Form submit="Add prospect" onDone={() => setAdding(false)} initial={{ owner_id: me, lane_id: 'warm', motivation: MOTIVATIONS[0] }}
        fields={[
          { name: 'alias', label: 'Organisation alias (dummy)', required: true }, { name: 'industry', label: 'Industry', required: true },
          { name: 'lane_id', label: 'Sourcing lane', type: 'select', options: lanes }, { name: 'motivation', label: 'Motivation hypothesis', type: 'select', options: MOTIVATIONS },
          { name: 'owner_id', label: 'Owner', type: 'select', options: ownerOptions(s) }, { name: 'initiative_id', label: 'Initiative', type: 'select', optionalSelect: true, options: s.initiatives.map(i => [i.id, i.name]) },
        ]}
        note="This public demo must not hold real contacts or agreements."
        onSubmit={v => act('org.save', v)} />}
      <Card title={`${rows.length} organisations`} sub="Motivation is a hypothesis unless an interaction records it. Select a sponsor for its full record."
        actions={<div className="row">
          <input aria-label="Search sponsors" placeholder="Search name, industry, motivation…" value={q} onChange={e => setQ(e.target.value)} />
          <Select label="Lane" value={lane} onChange={setLane} options={lanes} all="All lanes" />
          {!mine && <Select label="Owner" value={owner} onChange={setOwner} options={ownerOptions(s)} all="All owners" />}
          <Select label="Stage" value={stage} onChange={setStage} options={Object.entries(STAGE_LABEL)} all="All stages" />
          <label className="row"><input type="checkbox" checked={risk} onChange={e => setRisk(e.target.checked)} /> At risk only</label>
        </div>}>
        <Table stack rows={rows} rowKey={r => r.o.id} pageSize={25} columns={[
          { label: 'Sponsor', sort: r => r.o.alias, cell: r => <><button className="linkbtn" onClick={() => open(r.o.id)}>{r.o.alias}</button><div className="small muted">{s.lanes.find(l => l.id === r.o.lane_id)?.name}</div></> },
          { label: 'Motivation', cell: r => <span className="small">{r.o.motivation} <i className="muted">(hypothesis)</i></span> },
          { label: 'Owner', sort: r => ownerName(s, r.o.owner_id), cell: r => ownerName(s, r.o.owner_id) },
          { label: 'Stage', sort: r => r.stage, cell: r => r.stage === 'signed' ? <Chip kind="signed">✎ Signed MoU</Chip> : STAGE_LABEL[r.stage] },
          { label: 'Deal value', right: true, sort: r => r.value, cell: r => r.value ? <><Money v={r.value} /><div className="small muted">{r.main?.signed ? 'signed' : 'estimate'}</div></> : '—' },
          { label: 'Decision maker', cell: r => <span className="small">{r.contact ? r.contact.decision_role.replace('_', ' ') : 'none'}<br />{r.contact?.verification ?? ''}</span> },
          { label: 'Last two-way', sort: r => r.last ?? '', cell: r => niceDate(r.last) },
          { label: 'Next action', cell: r => r.next ? <span className="small">{r.next.text}<br />{niceDate(r.next.due)}</span> : <span className="muted small">None set</span> },
          { label: 'Approval / MoU', cell: r => <span className="small">{r.blocker ? `Blocker: ${r.blocker.category}` : r.main?.deal.approver && !r.main.signed ? r.main.deal.approver : ''}{r.main ? <><br />{r.main.signed ? 'MoU complete' : `${5 - r.main.pendingParties.length}/5 signed`}</> : '—'}</span> },
          { label: 'Next payment', sort: r => r.payment?.due_date ?? '9999', cell: r => r.payment ? <span className="small num">{inr(r.payment.unpaid)}<br />{niceDate(r.payment.due_date)}</span> : '—' },
          { label: 'Risk', cell: r => <div className="stack">{r.flags.map(f => <Chip key={f} kind="risk">▲ {f}</Chip>)}</div> },
        ]} />
      </Card>
    </>
  );
}

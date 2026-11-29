'use client';
import { useState } from 'react';
import { dealStates, type DealState } from '../../lib/metrics.ts';
import { inr, exact, niceDate, istDate, addDays, STAGE_LABEL, MOTIVATIONS, PARTY_LABEL, PARTIES } from '../../lib/format.ts';
import { STAGE_ORDER } from '../../lib/actions-shared.ts';
import { useApp, Card, Chip, Tile, Table, Form, Reveal, Drawer, Money, ownerName, ownerOptions } from './kit.tsx';
import { TaskForm, TaskTable, DeliverableForm } from './Execution.tsx';
import { delta } from './Today.tsx';

export default function SponsorDrawer({ orgId, onClose }: { orgId: string; onClose: () => void }) {
  const { s, act, ask } = useApp();
  const org = s.organizations.find(o => o.id === orgId);
  if (!org) return <Drawer title={<h2>Sponsor not found</h2>} onClose={onClose}><div className="banner na">This record is not in the current data. It may have been removed by a scenario reset.</div></Drawer>;
  const states = dealStates(s).filter(d => d.deal.org_id === orgId);
  const contacts = s.contacts.filter(c => c.org_id === orgId);
  const ints = s.interactions.filter(i => i.org_id === orgId);
  const dealIds = new Set(states.map(d => d.deal.id));
  const tasks = s.tasks.filter(t => t.org_id === orgId);
  const lane = s.lanes.find(l => l.id === org.lane_id)!;
  const timeline = [
    ...ints.map(i => ({ at: i.occurred_at, kind: i.type, text: `${i.summary}${i.next_action ? ` → ${i.next_action} (${niceDate(i.next_action_due)})` : ''}`, flag: i.needs_response })),
    ...s.proposals.filter(p => dealIds.has(p.deal_id)).map(p => ({ at: p.sent_at, kind: 'proposal', text: `v${p.version} sent: ${inr(p.cash_value)} cash${p.in_kind_value ? ` + ${inr(p.in_kind_value)} in-kind` : ''} · ${p.package}`, flag: false })),
    ...s.signatures.filter(x => dealIds.has(x.deal_id) && x.signed_at).map(x => ({ at: x.signed_at!, kind: 'signature', text: `${PARTY_LABEL[x.party]} signed`, flag: false })),
    ...s.invoices.filter(x => dealIds.has(x.deal_id)).map(x => ({ at: x.sent_at, kind: 'invoice', text: `${x.number} sent for ${inr(x.amount)}`, flag: false })),
    ...s.receipts.filter(x => dealIds.has(x.deal_id)).map(x => ({ at: x.received_on, kind: x.kind, text: `${inr(x.amount)} · ref ${x.reference}`, flag: false })),
    ...s.audit_events.filter(e => e.deal_id && dealIds.has(e.deal_id)).map(e => ({ at: s.dataset.as_of, kind: 'saved edit', text: `${e.summary} — ${e.actor}${e.impact ? ` (projection ${delta(e.impact.projection)})` : ''}`, flag: false })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <Drawer onClose={onClose} title={<><h1>{org.alias}</h1><div className="small muted">{lane.name} · {org.industry} · Owner {ownerName(s, org.owner_id)} · Motivation (hypothesis): {org.motivation} · <Chip kind="modeled">ƒ Simulated</Chip></div></>}>
      <div className="row"><button className="btn" onClick={() => ask(`Summarise where ${org.alias} stands and what we should do next.`)}>Ask the analyst about this sponsor</button></div>

      {states.map(st => <DealBlock key={st.deal.id} st={st} />)}
      {!states.length && <div className="banner na">No deal opened yet.</div>}
      <div className="row"><Reveal label="+ Open a deal">{done => <Form submit="Open deal" onDone={done} initial={{ owner_id: org.owner_id, title: 'Festival partnership', initiative_id: org.initiative_id ?? '' }}
        fields={[{ name: 'title', label: 'Title', required: true }, { name: 'estimated_value', label: 'Estimated cash (₹)', type: 'number', required: true }, { name: 'owner_id', label: 'Owner', type: 'select', options: ownerOptions(s) }, { name: 'initiative_id', label: 'Primary initiative', type: 'select', optionalSelect: true, options: s.initiatives.map(i => [i.id, i.name]) }]}
        onSubmit={v => act('deal.create', { ...v, org_id: org.id })} />}</Reveal></div>

      <Card title="Conversations and follow-ups" actions={<Reveal label="+ Log interaction">{done => <Form submit="Save interaction" onDone={done} initial={{ type: 'call', channel: 'phone', date: s.dataset.as_of }}
        fields={[
          { name: 'type', label: 'Type', type: 'select', options: ['outreach', 'reminder', 'inbound', 'reply', 'call', 'meeting', 'objection', 'note'] }, { name: 'channel', label: 'Channel' }, { name: 'date', label: 'Date', type: 'date', required: true },
          { name: 'deal_id', label: 'Deal', type: 'select', optionalSelect: true, options: states.map(d => [d.deal.id, d.deal.title]) },
          { name: 'summary', label: 'What happened', type: 'textarea', required: true, wide: true }, { name: 'next_action', label: 'Next follow-up' }, { name: 'next_action_due', label: 'Follow-up date', type: 'date' },
        ]}
        note="Reply, call and meeting count as two-way conversations. Outreach alone does not." onSubmit={v => act('interaction.log', { ...v, org_id: org.id })} />}</Reveal>}>
        <div style={{ maxHeight: 280, overflowY: 'auto' }}>
          <Table rows={timeline.map((t, i) => ({ ...t, i }))} rowKey={r => String(r.i)} pageSize={100} empty="No history yet." columns={[
            { label: 'When', cell: r => <span className="num small">{niceDate(r.at.length === 10 ? r.at : istDate(r.at))}</span> },
            { label: 'Event', cell: r => <b className="small">{r.kind}</b> },
            { label: 'Detail', cell: r => <>{r.text} {r.flag && <Chip kind="risk">▲ Needs response</Chip>}</> },
          ]} />
        </div>
      </Card>

      <Card title="Organisation and contacts" actions={<Reveal label="Edit organisation">{done => <Form submit="Save organisation" onDone={done} initial={org}
        fields={[{ name: 'alias', label: 'Alias', required: true }, { name: 'industry', label: 'Industry', required: true }, { name: 'lane_id', label: 'Lane', type: 'select', options: s.lanes.map(l => [l.id, l.name]) }, { name: 'motivation', label: 'Motivation hypothesis', type: 'select', options: MOTIVATIONS }, { name: 'owner_id', label: 'Owner', type: 'select', options: ownerOptions(s) }, { name: 'initiative_id', label: 'Initiative', type: 'select', optionalSelect: true, options: s.initiatives.map(i => [i.id, i.name]) }, { name: 'tags', label: 'Secondary tags (no value counted twice)' }]}
        onSubmit={v => act('org.save', { ...v, id: org.id })} />}</Reveal>}>
        <div className="stack">
          {contacts.map(c => <div key={c.id} className="row"><b>{c.alias}</b><span>{c.role}</span><span>{c.decision_role.replace('_', ' ')}</span>{c.verification === 'verified' ? <Chip kind="observed">● Verified</Chip> : <Chip kind="na">⊘ Unverified</Chip>}<span className="small muted">{c.verification_evidence}</span>
            <Reveal label="Edit">{done => <ContactForm contact={c} orgId={org.id} onDone={done} />}</Reveal></div>)}
          <div className="row"><Reveal label="+ Add contact">{done => <ContactForm orgId={org.id} onDone={done} />}</Reveal></div>
          <div className="small muted">Research LinkedIn first, then tools such as Apollo or ContactOut. A contact is “verified” only with recorded evidence. A developer or product manager may need to introduce the budget owner.</div>
        </div>
      </Card>

      <Card title="Linked tasks" actions={<Reveal label="+ Task">{done => <TaskForm onDone={done} defaults={{ org_id: org.id, deal_id: states[0]?.deal.id ?? '', owner_id: org.owner_id }} />}</Reveal>}>
        <TaskTable tasks={tasks} hideSponsor />
      </Card>
      <Card title="Initiative decisions that affect this sponsor">
        {s.decisions.filter(d => states.some(x => x.deal.initiative_id === d.initiative_id) || d.initiative_id === org.initiative_id).map(d => <div key={d.id} className="small">{niceDate(d.decided_at)} · <b>{d.decision}</b> — {d.reason} ({d.decided_by})</div>)}
        {!s.decisions.some(d => d.initiative_id === org.initiative_id) && <div className="muted small">No decisions recorded.</div>}
      </Card>
    </Drawer>
  );
}

function ContactForm({ contact, orgId, onDone }: { contact?: any; orgId: string; onDone: () => void }) {
  const { act } = useApp();
  return <Form submit="Save contact" onDone={onDone} initial={contact ?? { decision_role: 'unknown', verification: 'unverified' }}
    fields={[{ name: 'alias', label: 'Contact alias (dummy)', required: true }, { name: 'role', label: 'Role', required: true }, { name: 'decision_role', label: 'Budget role', type: 'select', options: [['decision_maker', 'Decision maker'], ['influencer', 'Influencer'], ['unknown', 'Unknown']] }, { name: 'verification', label: 'Verification', type: 'select', options: ['unverified', 'verified'] }, { name: 'verification_evidence', label: 'Evidence', wide: true }]}
    onSubmit={v => act('contact.save', { ...v, id: contact?.id, org_id: orgId })} />;
}

function DealBlock({ st }: { st: DealState }) {
  const { s, act } = useApp();
  const d = st.deal;
  const [error, setError] = useState('');
  const proposals = s.proposals.filter(p => p.deal_id === d.id);
  const blockers = s.blockers.filter(b => b.deal_id === d.id);
  const invoices = s.invoices.filter(i => i.deal_id === d.id);
  const receipts = s.receipts.filter(r => r.deal_id === d.id);
  const rawSchedule = s.installments.filter(i => i.deal_id === d.id).sort((a, b) => a.seq - b.seq);
  const view = st.active ? st.schedule : rawSchedule.map(i => ({ ...i, paid: 0, unpaid: i.amount, overdue: false, beforeOpening: i.due_date <= s.dataset.festival_opening, invoiced: false }));

  return (
    <Card title={<>{d.title} {st.stage === 'signed' ? <Chip kind="signed">✎ Signed MoU {niceDate(st.signedAt)}</Chip> : st.stage === 'cancelled' ? <Chip kind="risk">Cancelled {niceDate(d.cancelled_at)}</Chip> : <Chip kind="na">{STAGE_LABEL[st.stage]}</Chip>}</>}
      sub={`${d.id} · owner ${ownerName(s, d.owner_id)} · ${s.initiatives.find(i => i.id === d.initiative_id)?.name ?? 'no improvement initiative'}`}
      actions={<div className="row">{st.flags.map(f => <Chip key={f} kind="risk">▲ {f}</Chip>)}</div>}>
      <div className="stack">
        <div className="tiles">
          <Tile tone="proposed" label="Proposed" value={inr(proposals.at(-1)?.cash_value ?? d.estimated_value)} note={proposals.length ? 'latest quote' : 'estimate'} />
          <Tile tone="signed" label="Signed cash" value={inr(st.signedCash)} note={st.signed ? (d.previous_value != null ? `previous package ${inr(d.previous_value)}` : '') : 'not signed'} />
          <Tile tone="projected" label="Opening-day projection" value={inr(st.projection)} note={`${inr(st.afterOpening)} falls after opening`} />
          <Tile tone="received" label="Actually received" value={inr(st.received)} note={receipts.length ? `${receipts.length} posted` : 'No receipt recorded'} />
        </div>
        {d.cancel_reason && <div className="banner risk">Cancelled: {d.cancel_reason}. Earlier history is kept.</div>}
        {error && <div className="banner risk" role="alert">{error}</div>}

        <details open={st.active}>
          <summary>Payment schedule, invoices and receipts</summary>
          <div className="stack">
            <div className="small">Agreed terms: {d.payment_terms || 'not recorded'}</div>
            <Table rows={view} rowKey={i => i.id} empty="No instalments scheduled." columns={[
              { label: '#', cell: i => i.seq }, { label: 'Amount', right: true, cell: i => <Money v={i.amount} /> }, { label: 'Due', cell: i => niceDate(i.due_date) },
              { label: 'Paid', right: true, cell: i => <Money v={i.paid} /> },
              { label: 'State', cell: i => <div className="row">{!st.active ? <Chip kind="na">Not signed: excluded</Chip> : i.unpaid === 0 ? <Chip kind="ok">✓ Paid</Chip> : i.overdue ? <Chip kind="risk">▲ Overdue</Chip> : i.beforeOpening ? <Chip kind="projected">◌ Before opening</Chip> : <Chip kind="na">After opening</Chip>}{st.active && i.unpaid > 0 && !i.invoiced && <Chip kind="risk">▲ Not invoiced</Chip>}</div> },
            ]} />
            <div className="row">
              <Reveal label="Edit schedule" mini={false}>{done => <ScheduleEditor st={st} rows={rawSchedule} onDone={done} />}</Reveal>
              <Reveal label="Mark invoice sent" mini={false}>{done => <Form submit="Record invoice" onDone={done} initial={{ sent_at: s.dataset.as_of, amount: Math.max(0, st.signedCash - st.invoiced) }}
                fields={[{ name: 'number', label: 'Invoice number', required: true }, { name: 'amount', label: 'Amount (₹)', type: 'number', required: true }, { name: 'sent_at', label: 'Date actually sent', type: 'date', required: true }]}
                note="Recording an invoice does not record a receipt. This app sends nothing." onSubmit={v => act('invoice.add', { ...v, deal_id: d.id })} />}</Reveal>
              <Reveal label="Post receipt" mini={false}>{done => <Form tone="cash" submit="Confirm receipt entry" onDone={done} initial={{ kind: 'receipt', received_on: s.dataset.as_of }}
                fields={[{ name: 'kind', label: 'Type', type: 'select', options: [['receipt', 'Receipt'], ['refund', 'Refund'], ['reversal', 'Reversal']] }, { name: 'amount', label: 'Amount (₹)', type: 'number', required: true }, { name: 'received_on', label: 'Date received', type: 'date', required: true }, { name: 'reference', label: 'Bank reference', required: true }]}
                note={`This changes actual cash. Post only money that has arrived. Outstanding: ${exact(st.signedCash - st.received)}.`} onSubmit={v => act('receipt.add', { ...v, deal_id: d.id })} />}</Reveal>
            </div>
            {invoices.map(i => <div key={i.id} className="small">Invoice {i.number}: {exact(i.amount)} sent {niceDate(i.sent_at)}</div>)}
            {receipts.map(r => <div key={r.id} className="small">{r.kind}: {exact(r.amount)} on {niceDate(r.received_on)} · ref {r.reference}</div>)}
            {!receipts.length && <div className="small"><Chip kind="na">⊘ No receipt recorded</Chip> A schedule or invoice is not proof of payment.</div>}
          </div>
        </details>

        <details>
          <summary>Deal terms and stage</summary>
          <Form submit="Save deal" initial={{ ...d, stage: d.stage, previous_value: d.previous_value ?? '' }}
            fields={[
              { name: 'title', label: 'Title', required: true }, { name: 'owner_id', label: 'Owner', type: 'select', options: ownerOptions(s) },
              ...(st.signed ? [] : [{ name: 'stage', label: 'Stage', type: 'select' as const, options: [...STAGE_ORDER, 'paused', 'lost'].map(x => [x, STAGE_LABEL[x]] as [string, string]) }, { name: 'contract_cash', label: 'Agreed cash commitment (₹)', type: 'number' as const }]),
              { name: 'estimated_value', label: 'Estimated value (₹)', type: 'number' }, { name: 'in_kind_value', label: 'In-kind value (₹, never cash)', type: 'number' }, { name: 'previous_value', label: 'Previous package (₹)', type: 'number' },
              { name: 'initiative_id', label: 'Primary initiative', type: 'select', optionalSelect: true, options: s.initiatives.map(i => [i.id, i.name]) },
              { name: 'approval_heavy', label: 'Needs internal approval', type: 'checkbox' }, { name: 'approver', label: 'Named approver' }, { name: 'next_decision_date', label: 'Next decision date', type: 'date' },
              { name: 'payment_terms', label: 'Payment terms', wide: true },
            ]}
            note={st.signed ? 'Signed: amend the cash commitment through “Edit schedule” so instalments reconcile.' : 'Signed status is set only by completing all MoU signatures. Renewal: suggest a relevant upgrade; if declined, try once more, then keep the previous package.'}
            onSubmit={v => act('deal.update', { ...v, id: d.id })} />
          {st.signed && !d.cancelled_at && <div className="row"><Reveal label="Cancel signed deal">{done => <Form tone="danger" submit="Confirm cancellation" onDone={done} fields={[{ name: 'reason', label: 'Reason', required: true, wide: true }]} note={`Removes ${inr(st.signedCash)} from signed totals from today. History and receipts stay.`} onSubmit={v => act('deal.cancel', { ...v, id: d.id })} />}</Reveal></div>}
        </details>

        <details>
          <summary>Proposals ({proposals.length})</summary>
          {proposals.map(p => <div key={p.id} className="small">v{p.version} · {niceDate(p.sent_at)} · {inr(p.cash_value)} cash{p.in_kind_value ? ` + ${inr(p.in_kind_value)} in-kind` : ''} · {p.package}</div>)}
          <Reveal label="+ Record proposal sent">{done => <Form submit="Save proposal" onDone={done} initial={{ sent_at: s.dataset.as_of }}
            fields={[{ name: 'sent_at', label: 'Sent on', type: 'date', required: true }, { name: 'cash_value', label: 'Quoted cash (₹)', type: 'number', required: true }, { name: 'in_kind_value', label: 'Quoted in-kind (₹)', type: 'number' }, { name: 'package', label: 'Package, event ownership and titles', wide: true, required: true }]}
            onSubmit={v => act('proposal.add', { ...v, deal_id: d.id })} />}</Reveal>
        </details>

        <details open={st.openBlockers.length > 0}>
          <summary>Approval questions ({st.openBlockers.length} open)</summary>
          {blockers.map(b => <div key={b.id} className="row small" style={{ marginBottom: 4 }}>
            <b>{b.side === 'iitm' ? 'IITM' : 'Sponsor'} · {b.category}</b><span>{b.question}</span><span className="muted">opened {niceDate(b.opened_at)}, last progress {niceDate(b.last_progress_at)}</span>
            {b.resolved_at ? <Chip kind="ok">✓ Resolved: {b.resolution}</Chip> : <>
              {b.last_progress_at <= addDays(s.dataset.as_of, -7) && <Chip kind="risk">▲ Idle 7+ days</Chip>}
              <button className="btn mini" onClick={() => act('blocker.save', { id: b.id }).then(() => setError('')).catch(e => setError(e.message))}>Log progress today</button>
              <Reveal label="Resolve">{done => <Form submit="Resolve" onDone={done} fields={[{ name: 'resolution', label: 'How was it resolved?', required: true, wide: true }]} onSubmit={v => act('blocker.save', { ...v, id: b.id, resolve: true })} />}</Reveal></>}
          </div>)}
          <Reveal label="+ Record question">{done => <Form submit="Save question" onDone={done} initial={{ side: 'sponsor', category: 'legal review' }}
            fields={[{ name: 'side', label: 'Side', type: 'select', options: [['sponsor', 'Sponsor'], ['iitm', 'IITM']] }, { name: 'category', label: 'Category', required: true }, { name: 'question', label: 'Question or blocker', required: true, wide: true }]}
            note="Answer directly where possible; ask a core to help after a week without progress." onSubmit={v => act('blocker.save', { ...v, deal_id: d.id })} />}</Reveal>
        </details>

        <details open={st.stage === 'mou_in_progress'}>
          <summary>MoU signatures ({PARTIES.length - st.pendingParties.length}/{PARTIES.length})</summary>
          <div className="stack">
            {PARTIES.map(p => { const x = s.signatures.find(y => y.deal_id === d.id && y.party === p); return (
              <div key={p} className="row small">
                <span style={{ width: 210 }}>{PARTY_LABEL[p]}</span>
                {x?.signed_at ? <Chip kind="ok">✓ {niceDate(istDate(x.signed_at))}</Chip> : <Chip kind="na">Pending</Chip>}
                {!x?.signed_at && <Reveal label="Record signature">{done => <Form submit="Confirm signature" onDone={done} initial={{ date: s.dataset.as_of }} fields={[{ name: 'date', label: 'Signed on', type: 'date', required: true }]} note={st.pendingParties.length === 1 ? `This is the last signature: ${inr(d.contract_cash)} will become signed cash.` : 'The deal stays unsigned until all five are recorded.'} onSubmit={v => act('signature.set', { ...v, deal_id: d.id, party: p })} />}</Reveal>}
                {x?.signed_at && !invoices.length && !receipts.length && <button className="btn mini" onClick={() => confirm('Remove this signature? The deal will no longer count as signed.') && act('signature.set', { deal_id: d.id, party: p, date: null }).then(() => setError('')).catch(e => setError(e.message))}>Remove</button>}
              </div>); })}
            {st.signed && !invoices.length && <div className="banner risk">Send the invoice within 1–2 days of full signing.</div>}
          </div>
        </details>

        <details>
          <summary>Deliverables ({s.deliverables.filter(x => x.deal_id === d.id).length})</summary>
          {s.deliverables.filter(x => x.deal_id === d.id).map(x => <div key={x.id} className="row small" style={{ marginBottom: 4 }}><b>{x.title}</b><span>{ownerName(s, x.owner_id)}</span><span>due {niceDate(x.due_date)}</span><span>{x.status.replaceAll('_', ' ')}</span><span>proof: {x.evidence_status.replaceAll('_', ' ')}</span><Reveal label="Update">{done => <DeliverableForm item={x} onDone={done} />}</Reveal></div>)}
          <Reveal label="+ Add deliverable">{done => <DeliverableForm dealId={d.id} onDone={done} />}</Reveal>
        </details>
      </div>
    </Card>
  );
}

function ScheduleEditor({ st, rows, onDone }: { st: DealState; rows: { amount: number; due_date: string; note: string }[]; onDone: () => void }) {
  const { s, act } = useApp();
  const [list, setList] = useState(() => (rows.length ? rows : [{ amount: st.deal.contract_cash, due_date: s.dataset.festival_opening, note: '' }]).map(r => ({ amount: String(r.amount), due_date: r.due_date, note: r.note })));
  const [contract, setContract] = useState(String(st.deal.contract_cash));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (i: number, k: string, v: string) => setList(l => l.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const total = list.reduce((a, r) => a + (Number(r.amount) || 0), 0);
  const before = list.filter(r => r.due_date && r.due_date <= s.dataset.festival_opening).reduce((a, r) => a + (Number(r.amount) || 0), 0);
  const preview = st.active ? Math.max(st.received, before) : 0;
  return (
    <form className="form-box stack" aria-label="Edit payment schedule" onSubmit={async e => {
      e.preventDefault(); setBusy(true); setError('');
      try { await act('schedule.save', { deal_id: st.deal.id, contract_cash: Number(contract), reason, installments: list.map(r => ({ amount: Number(r.amount), due_date: r.due_date, note: r.note })) }); onDone(); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
    }}>
      <label className="field">Cash commitment (₹)<input type="number" min={1} required value={contract} onChange={e => setContract(e.target.value)} /></label>
      {list.map((r, i) => <div key={i} className="row end">
        <label className="field">Instalment {i + 1} amount (₹)<input type="number" min={1} required value={r.amount} onChange={e => set(i, 'amount', e.target.value)} /></label>
        <label className="field">Due date {i + 1}<input type="date" required value={r.due_date} onChange={e => set(i, 'due_date', e.target.value)} /></label>
        <label className="field">Note<input value={r.note} onChange={e => set(i, 'note', e.target.value)} /></label>
        {list.length > 1 && <button type="button" className="btn" onClick={() => setList(l => l.filter((_, j) => j !== i))}>Remove</button>}
      </div>)}
      <div className="row"><button type="button" className="btn" onClick={() => setList(l => [...l, { amount: String(Math.max(0, Number(contract) - total)), due_date: addDays(s.dataset.festival_opening, 17), note: '' }])}>+ Add instalment</button></div>
      <label className="field">Reason for change<input value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. sponsor asked to split payment" /></label>
      <div className={`banner ${total === Number(contract) ? 'info' : 'risk'}`} aria-live="polite">
        Instalments {exact(total)} of {exact(Number(contract) || 0)}.{' '}
        {total === Number(contract) && st.active && <>Saving changes this deal’s opening-day projection from <b>{inr(st.projection)}</b> to <b>{inr(preview)}</b>. Cash received stays {inr(st.received)}.</>}
        {total !== Number(contract) && ' They must match before saving.'}
      </div>
      {error && <div className="banner risk" role="alert">{error}</div>}
      <div className="row"><button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save schedule'}</button><button type="button" className="btn" onClick={onDone}>Cancel</button></div>
    </form>
  );
}

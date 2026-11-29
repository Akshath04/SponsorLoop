'use client';
import { useState } from 'react';
import { totals, actionQueue, bottlenecks, QUEUE_GROUPS, type QueueItem } from '../../lib/metrics.ts';
import { inr, niceDate, daysBetween } from '../../lib/format.ts';
import { TASK_TYPES } from '../../lib/actions-shared.ts';
import { useApp, Card, Chip, Tile, Table, Form, Drawer, OrgLink, ownerName, ownerOptions, type Column } from './kit.tsx';
import { TaskForm } from './Execution.tsx';

export function MoneyTiles() {
  const { s, filters, drill } = useApp();
  const t = totals(s, filters);
  const ids = (xs: { org: { id: string }; deal: { id: string } }[]) => ({ orgIds: xs.map(d => d.org.id), dealIds: xs.map(d => d.deal.id) });
  const scen = (filters.scenario ?? 'base') === 'base' ? 'Base' : 'Stretch';
  return (
    <div className="tiles">
      <Tile tone="proposed" label="Proposed (open pipeline)" value={inr(t.proposedValue)} note={`${t.openDeals} unsigned deals, estimated`} chip={<Chip kind="modeled" />} />
      <Tile tone="signed" label="Signed cash value" value={inr(t.signed)} note={`${t.signedDeals} fully signed MoUs · in-kind ${inr(t.inKind)} separate`} chip={<Chip kind="observed" />} />
      <Tile tone="received" label="Cash actually received" value={inr(t.received)} note={`Posted receipts · ${inr(t.outstanding)} signed still outstanding`} chip={<Chip kind="observed" />} />
      <Tile tone="projected" label="Contractual schedule projection" value={inr(t.projection)} note={`Received + ${inr(t.scheduledUnpaid)} due by opening. Not guaranteed. Without flagged: ${inr(t.projectionExFlagged)}`} chip={<Chip kind="projected" />} />
      <Tile tone={t.gap > 0 ? 'risk' : ''} label={`${scen} opening-day gap`} value={t.gap > 0 ? inr(t.gap) : 'Met'} note={`Target ${inr(t.target.cash)} − projection ${inr(t.projection)} · vs received: ${inr(Math.max(0, t.receiptGap))}`} chip={<Chip kind="modeled" />} />
      <Tile label="Awaiting MoU signature" value={t.awaitingSignature.length} note="Verbal or MoU in progress, not signed" onClick={() => drill({ title: 'Deals awaiting MoU signatures', ...ids(t.awaitingSignature) })} />
      <Tile tone={t.overdueDeals.length ? 'risk' : ''} label="Overdue / at-risk payments" value={`${t.overdueDeals.length} / ${t.atRiskDeals.length}`} note={`${inr(t.overdueAmount)} overdue · at risk includes uninvoiced`} chip={t.atRiskDeals.length ? <Chip kind="risk" /> : <Chip kind="ok" />} onClick={() => drill({ title: 'Overdue or at-risk payments', ...ids(t.atRiskDeals) })} />
    </div>
  );
}

export default function Today() {
  const { s, me, mine, drill, go, ask } = useApp();
  const [group, setGroup] = useState('');
  const [editing, setEditing] = useState<QueueItem | null>(null);
  const all = actionQueue(s, mine ? me : undefined);
  const items = group ? all.filter(x => x.group === group) : all;
  const findings = bottlenecks(s);
  const lastChange = s.audit_events[0];
  const days = daysBetween(s.dataset.as_of, s.dataset.festival_opening);

  const columns: Column<QueueItem>[] = [
    { label: 'Due', sort: r => r.due, cell: r => <><span className="num">{niceDate(r.due)}</span><br />{r.atRisk && <Chip kind="risk" />}</> },
    { label: 'Sponsor', cell: r => <OrgLink id={r.orgId} /> },
    { label: 'Issue', cell: r => <>{r.issue}<div className="small muted">{r.group}</div></> },
    { label: 'Next action', cell: r => r.action },
    { label: 'Owner', sort: r => ownerName(s, r.ownerId), cell: r => ownerName(s, r.ownerId) },
    { label: 'Task', cell: r => <button className="btn mini" onClick={() => setEditing(r)}>{r.taskId ? 'Update task' : 'Create task'}</button> },
  ];

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1>Today</h1>
        <span className="muted">As of <b>{niceDate(s.dataset.as_of)}</b> · {days} days to festival opening ({niceDate(s.dataset.festival_opening)}) · <Chip kind="modeled">ƒ Simulated records</Chip></span>
      </div>
      <MoneyTiles />
      {lastChange && (
        <div className="banner info" role="status">
          <b>Latest change:</b> {lastChange.summary} <span className="small">({lastChange.actor})</span>
          {lastChange.impact && <div className="small num">Effect: signed {delta(lastChange.impact.signed)} · received {delta(lastChange.impact.received)} · opening-day projection {delta(lastChange.impact.projection)}</div>}
          <button className="linkbtn small" onClick={() => ask('What changed in the opening-day forecast and why?')}>Ask the analyst why</button>
        </div>
      )}
      <div className="grid-main">
        <Card title="Action queue" sub={`${all.length} items computed from records · ${mine ? ownerName(s, me) : 'all team'}. Completing a task never records money.`}>
          <div className="row" style={{ marginBottom: 8 }} role="group" aria-label="Filter queue by type">
            <button className={`btn mini ${!group ? 'primary' : ''}`} aria-pressed={!group} onClick={() => setGroup('')}>All ({all.length})</button>
            {QUEUE_GROUPS.map(g => <button key={g} className={`btn mini ${group === g ? 'primary' : ''}`} aria-pressed={group === g} onClick={() => setGroup(g)}>{g} ({all.filter(x => x.group === g).length})</button>)}
          </div>
          <Table stack columns={columns} rows={items} rowKey={r => r.key} pageSize={15} empty="Nothing in this queue." />
        </Card>
        <Card title="Computed findings" sub="Each links to its records. Observations, not proven causes.">
          <div className="stack">
            {findings.map(f => (
              <div key={f.key} style={{ borderBottom: '1px solid var(--line)', paddingBottom: 8 }}>
                <b>{f.title}</b>
                <div className="small muted">{f.detail}</div>
                <div className="row small">
                  {f.value > 0 && <span className="num">{inr(f.value)} {f.valueLabel}</span>}
                  <button className="linkbtn" onClick={() => drill({ title: f.title, orgIds: f.orgIds, dealIds: f.dealIds })}>View {f.orgIds.length} records</button>
                </div>
              </div>
            ))}
            {!findings.length && <div className="empty">No bottlenecks found.</div>}
            <button className="btn" onClick={() => go('campaigns')}>Review initiative decisions →</button>
          </div>
        </Card>
      </div>
      {editing && (
        <Drawer narrow title={<><h2>{editing.taskId ? 'Update task' : 'Create task'}</h2><div className="small muted">{editing.issue}</div></>} onClose={() => setEditing(null)}>
          <TaskForm onDone={() => setEditing(null)} task={editing.taskId ? s.tasks.find(t => t.id === editing.taskId) : undefined}
            defaults={{ title: editing.action.slice(0, 150), type: taskType(editing.group), deal_id: editing.dealId, org_id: editing.orgId, owner_id: editing.ownerId, due_date: editing.due < s.dataset.as_of ? s.dataset.as_of : editing.due, priority: editing.atRisk ? 'High' : 'Medium', description: editing.issue, source_key: editing.key }} />
        </Drawer>
      )}
    </>
  );
}

export const delta = (n: number) => (n === 0 ? 'unchanged' : `${n > 0 ? '+' : '−'}${inr(Math.abs(n))}`);

function taskType(group: string): (typeof TASK_TYPES)[number] {
  return ({ 'Inbound to answer': 'Follow-up', 'Follow-ups due': 'Follow-up', 'Approvals idle 7+ days': 'Approval', 'MoU signatures': 'MoU', 'Invoices to send': 'Invoice', 'Payments due or overdue': 'Collection', Deliverables: 'Deliverable' } as const)[group as 'Deliverables'] ?? 'Other';
}

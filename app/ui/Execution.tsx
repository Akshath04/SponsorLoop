'use client';
import { useState } from 'react';
import { dealStates } from '../../lib/metrics.ts';
import { inr, niceDate, addDays, PARTY_LABEL } from '../../lib/format.ts';
import { TASK_TYPES } from '../../lib/actions-shared.ts';
import type { Task, Deliverable } from '../../lib/types.ts';
import { useApp, Card, Chip, Table, Form, Drawer, Select, OrgLink, Money, ownerName, ownerOptions, type Column } from './kit.tsx';

export function TaskForm({ task, defaults = {}, onDone }: { task?: Task; defaults?: Record<string, any>; onDone: () => void }) {
  const { s, act } = useApp();
  const initial = task ?? { status: 'open', priority: 'Medium', type: 'Follow-up', due_date: addDays(s.dataset.as_of, 2), ...defaults };
  return (
    <>
      <Form submit={task ? 'Save task' : 'Create task'} onDone={onDone} initial={initial}
        fields={[
          { name: 'title', label: 'Title', required: true, wide: true },
          { name: 'type', label: 'Type', type: 'select', options: [...TASK_TYPES] },
          { name: 'owner_id', label: 'Owner', type: 'select', options: ownerOptions(s), required: true },
          { name: 'due_date', label: 'Due date', type: 'date', required: true },
          { name: 'priority', label: 'Priority', type: 'select', options: ['High', 'Medium', 'Low'] },
          { name: 'status', label: 'Status', type: 'select', options: [['open', 'Open'], ['in_progress', 'In progress'], ['done', 'Done']] },
          { name: 'deal_id', label: 'Sponsor deal', type: 'select', optionalSelect: true, options: s.deals.map(d => [d.id, `${s.organizations.find(o => o.id === d.org_id)!.alias} — ${d.title}`]) },
          { name: 'initiative_id', label: 'Initiative', type: 'select', optionalSelect: true, options: s.initiatives.map(i => [i.id, i.name]) },
          { name: 'evidence_link', label: 'Evidence link (https://…)', wide: true },
          { name: 'description', label: 'Description', type: 'textarea', wide: true },
        ]}
        note="Completing a task never records a payment, invoice or signature. Record those on the sponsor."
        onSubmit={v => act('task.save', { ...defaults, ...v, id: task?.id })} />
      {task && <div className="small muted">Created by {task.creator} on {niceDate(task.created_at)} · updated {niceDate(task.updated_at)}{task.completed_at ? ` · completed ${niceDate(task.completed_at)}` : ''}</div>}
    </>
  );
}

export function TaskTable({ tasks, hideSponsor }: { tasks: Task[]; hideSponsor?: boolean }) {
  const { s, act } = useApp();
  const [edit, setEdit] = useState<Task | null>(null);
  const [error, setError] = useState('');
  const toggle = (t: Task) => act('task.save', { id: t.id, status: t.status === 'done' ? 'open' : 'done' }).then(() => setError('')).catch(e => setError(e.message));
  const columns: Column<Task>[] = [
    { label: 'Due', sort: t => t.due_date, cell: t => <><span className="num">{niceDate(t.due_date)}</span><br />{t.status !== 'done' && t.due_date < s.dataset.as_of && <Chip kind="risk">▲ Overdue</Chip>}</> },
    { label: 'Task', cell: t => <><b>{t.title}</b><div className="small muted">{t.type} · by {t.creator}{t.evidence_link && <> · <a href={t.evidence_link} target="_blank" rel="noreferrer noopener">evidence</a></>}</div></> },
    ...(hideSponsor ? [] : [{ label: 'Sponsor / initiative', cell: (t: Task) => t.org_id ? <OrgLink id={t.org_id} /> : <span className="muted">{s.initiatives.find(i => i.id === t.initiative_id)?.name ?? 'Team-wide'}</span> }]),
    { label: 'Owner', sort: t => ownerName(s, t.owner_id), cell: t => ownerName(s, t.owner_id) },
    { label: 'Priority', cell: t => t.priority },
    { label: 'Status', sort: t => t.status, cell: t => t.status === 'done' ? <Chip kind="ok">✓ Done</Chip> : t.status === 'in_progress' ? 'In progress' : 'Open' },
    { label: 'Actions', cell: t => <div className="row"><button className="btn mini" onClick={() => setEdit(t)}>Edit</button><button className="btn mini" onClick={() => toggle(t)}>{t.status === 'done' ? 'Reopen' : 'Complete'}</button></div> },
  ];
  return (
    <>
      {error && <div className="banner risk" role="alert">{error}</div>}
      <Table stack columns={columns} rows={tasks} rowKey={t => t.id} pageSize={20} empty="No tasks." />
      {edit && <Drawer narrow title={<h2>Edit task</h2>} onClose={() => setEdit(null)}><TaskForm task={edit} onDone={() => setEdit(null)} /></Drawer>}
    </>
  );
}

export function DeliverableForm({ item, dealId, onDone }: { item?: Deliverable; dealId?: string; onDone: () => void }) {
  const { s, act } = useApp();
  return (
    <Form submit="Save deliverable" onDone={onDone}
      initial={item ?? { status: 'awaiting_confirmation', evidence_status: 'not_due', due_date: addDays(s.dataset.as_of, 14), owner_id: s.deals.find(d => d.id === dealId)?.owner_id }}
      fields={[
        { name: 'title', label: 'Deliverable', required: true, wide: true },
        { name: 'owner_id', label: 'Owner', type: 'select', options: ownerOptions(s) },
        { name: 'due_date', label: 'Due', type: 'date', required: true },
        { name: 'status', label: 'Status', type: 'select', options: [['awaiting_confirmation', 'Awaiting confirmation'], ['confirmed', 'Confirmed'], ['in_progress', 'In progress'], ['done', 'Done']] },
        { name: 'evidence_status', label: 'Proof of branding', type: 'select', options: [['not_due', 'Not due'], ['missing', 'Missing'], ['captured', 'Captured']] },
      ]}
      onSubmit={v => act('deliverable.save', { ...v, id: item?.id, deal_id: dealId ?? item?.deal_id })} />
  );
}

const TABS = ['Tasks', 'Collections', 'MoU signatures', 'Deliverables'] as const;

export default function Execution() {
  const { s, me, mine, open } = useApp();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Tasks');
  const [view, setView] = useState<'list' | 'board'>('list');
  const [owner, setOwner] = useState('');
  const [status, setStatus] = useState('active');
  const [type, setType] = useState('');
  const [creating, setCreating] = useState(false);
  const [deliv, setDeliv] = useState<Deliverable | null>(null);
  const who = mine ? me : owner;
  const states = dealStates(s);
  const tasks = s.tasks.filter(t => (!who || t.owner_id === who) && (!type || t.type === type) && (!status || (status === 'active' ? t.status !== 'done' : status === 'overdue' ? t.status !== 'done' && t.due_date < s.dataset.as_of : t.status === status)))
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
  const byOwner = s.owners.map(o => ({ o, open: s.tasks.filter(t => t.owner_id === o.id && t.status !== 'done') })).filter(x => x.open.length);

  const payments = states.filter(d => !who || d.deal.owner_id === who).flatMap(d => d.schedule.filter(i => i.unpaid > 0).map(i => ({ d, i }))).sort((a, b) => a.i.due_date.localeCompare(b.i.due_date));
  const signing = states.filter(d => !d.signed && d.stage === 'mou_in_progress' && (!who || d.deal.owner_id === who));
  const deliverables = s.deliverables.filter(x => states.find(d => d.deal.id === x.deal_id)?.active && (!who || x.owner_id === who)).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const orgOf = (dealId: string) => states.find(d => d.deal.id === dealId)!.org.id;

  const weeks = [['Overdue', (d: string) => d < s.dataset.as_of], ['Next 7 days', (d: string) => d >= s.dataset.as_of && d <= addDays(s.dataset.as_of, 7)], ['Later', (d: string) => d > addDays(s.dataset.as_of, 7)]] as const;

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}><h1>Execution</h1><button className="btn primary" onClick={() => setCreating(true)}>+ New task</button></div>
      <div className="row" role="tablist">{TABS.map(t => <button key={t} role="tab" aria-selected={tab === t} className={`btn ${tab === t ? 'primary' : ''}`} onClick={() => setTab(t)}>{t}</button>)}
        {!mine && <Select label="Owner filter" value={owner} onChange={setOwner} options={ownerOptions(s)} all="All owners" />}
      </div>

      {tab === 'Tasks' && <>
        <Card title="Open work by owner" sub="Select an owner to filter.">
          <div className="row">{byOwner.map(({ o, open: list }) => { const late = list.filter(t => t.due_date < s.dataset.as_of).length; return <button key={o.id} className="btn" disabled={mine} onClick={() => setOwner(owner === o.id ? '' : o.id)} aria-pressed={owner === o.id}>{o.name}: {list.length}{late ? ` · ${late} overdue` : ''}</button>; })}</div>
        </Card>
        <Card title={`Tasks (${tasks.length})`} actions={<div className="row">
          <Select label="Status filter" value={status} onChange={setStatus} options={[['active', 'Not done'], ['overdue', 'Overdue'], ['open', 'Open'], ['in_progress', 'In progress'], ['done', 'Done']]} all="All statuses" />
          <Select label="Type filter" value={type} onChange={setType} options={[...TASK_TYPES]} all="All types" />
          <button className={`btn ${view === 'list' ? 'primary' : ''}`} aria-pressed={view === 'list'} onClick={() => setView('list')}>List</button>
          <button className={`btn ${view === 'board' ? 'primary' : ''}`} aria-pressed={view === 'board'} onClick={() => setView('board')}>Date board</button></div>}>
          {view === 'list' ? <TaskTable tasks={tasks} /> : <div className="board">{weeks.map(([label, match]) => <div key={label}><h3 style={{ marginBottom: 6 }}>{label}</h3><TaskCards tasks={tasks.filter(t => match(t.due_date))} /></div>)}</div>}
        </Card>
      </>}

      {tab === 'Collections' && <Card title="Unpaid instalments" sub="The deal-owning CR head chases payment. Only a posted receipt counts as cash.">
        <Table stack rows={payments} rowKey={r => r.i.id} pageSize={25} columns={[
          { label: 'Due', sort: r => r.i.due_date, cell: r => <span className="num">{niceDate(r.i.due_date)}</span> },
          { label: 'Sponsor', cell: r => <OrgLink id={r.d.org.id} /> },
          { label: 'Unpaid', right: true, sort: r => r.i.unpaid, cell: r => <Money v={r.i.unpaid} /> },
          { label: 'State', cell: r => <div className="row">{r.i.overdue && <Chip kind="risk">▲ Overdue</Chip>}{!r.i.invoiced && <Chip kind="risk">▲ Not invoiced</Chip>}{!r.i.beforeOpening && <Chip kind="na">After opening</Chip>}{!r.i.overdue && r.i.beforeOpening && <Chip kind="projected">◌ In projection</Chip>}</div> },
          { label: 'Owner', cell: r => ownerName(s, r.d.deal.owner_id) },
          { label: 'Record', cell: r => <button className="btn mini" onClick={() => open(r.d.org.id)}>Invoice / receipt / dates</button> },
        ]} /></Card>}

      {tab === 'MoU signatures' && <Card title="MoUs in progress" sub="A deal is signed only when all five signatures are recorded.">
        <Table stack rows={signing} rowKey={r => r.deal.id} columns={[
          { label: 'Sponsor', cell: r => <OrgLink id={r.org.id} /> },
          { label: 'Value', right: true, cell: r => <Money v={r.deal.contract_cash} /> },
          { label: 'Pending', cell: r => r.pendingParties.map(p => PARTY_LABEL[p]).join(', ') },
          { label: 'Next decision', cell: r => niceDate(r.deal.next_decision_date) },
          { label: 'Owner', cell: r => ownerName(s, r.deal.owner_id) },
          { label: 'Record', cell: r => <button className="btn mini" onClick={() => open(r.org.id)}>Record signature</button> },
        ]} /></Card>}

      {tab === 'Deliverables' && <Card title="Deliverables on signed deals">
        <Table stack rows={deliverables} rowKey={r => r.id} pageSize={25} columns={[
          { label: 'Due', sort: r => r.due_date, cell: r => <><span className="num">{niceDate(r.due_date)}</span>{r.status !== 'done' && r.due_date < s.dataset.as_of && <><br /><Chip kind="risk">▲ Late</Chip></>}</> },
          { label: 'Sponsor', cell: r => <OrgLink id={orgOf(r.deal_id)} /> },
          { label: 'Deliverable', cell: r => r.title },
          { label: 'Status', sort: r => r.status, cell: r => r.status.replaceAll('_', ' ') },
          { label: 'Proof', cell: r => r.evidence_status.replaceAll('_', ' ') },
          { label: 'Owner', cell: r => ownerName(s, r.owner_id) },
          { label: 'Actions', cell: r => <button className="btn mini" onClick={() => setDeliv(r)}>Update</button> },
        ]} /></Card>}

      {creating && <Drawer narrow title={<h2>New task</h2>} onClose={() => setCreating(false)}><TaskForm defaults={{ owner_id: me }} onDone={() => setCreating(false)} /></Drawer>}
      {deliv && <Drawer narrow title={<h2>Update deliverable</h2>} onClose={() => setDeliv(null)}><DeliverableForm item={deliv} onDone={() => setDeliv(null)} /></Drawer>}
    </>
  );
}

function TaskCards({ tasks }: { tasks: Task[] }) {
  const { s } = useApp();
  const [edit, setEdit] = useState<Task | null>(null);
  return (
    <div className="stack">
      {tasks.slice(0, 30).map(t => <button key={t.id} className="card" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => setEdit(t)}><b>{t.title}</b><div className="small muted">{niceDate(t.due_date)} · {ownerName(s, t.owner_id)} · {t.priority} · {t.status.replace('_', ' ')}</div></button>)}
      {!tasks.length && <div className="empty">None</div>}
      {edit && <Drawer narrow title={<h2>Edit task</h2>} onClose={() => setEdit(null)}><TaskForm task={edit} onDone={() => setEdit(null)} /></Drawer>}
    </div>
  );
}

'use client';
import { useState } from 'react';
import { initiativeSummaries } from '../../lib/metrics.ts';
import { inr, niceDate } from '../../lib/format.ts';
import benchmark from '../../data/cr-benchmark.json';
import { useApp, Card, Chip, Table, Form, Reveal, Money, ownerName, ownerOptions } from './kit.tsx';
import { TaskTable, TaskForm } from './Execution.tsx';

type Row = ReturnType<typeof initiativeSummaries>['rows'][number];
const DECISIONS = ['Scale', 'Change', 'Continue test', 'Stop'];
const tone = (d: string) => (d === 'Scale' ? 'ok' : d === 'Stop' ? 'risk' : d === 'Change' ? 'projected' : 'na') as 'ok' | 'risk' | 'projected' | 'na';
const median = (xs: number[]) => { const a = [...xs].sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };

export default function Campaigns() {
  const { s, ask } = useApp();
  const m = initiativeSummaries(s);
  const [openId, setOpenId] = useState('');
  const over = (a: number, b: number) => (a > b ? 'risk' : '');
  const amounts = benchmark.deals.map(d => d.cash_inr);
  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}><h1>Campaigns & Decisions</h1><button className="btn" onClick={() => ask('Compare the five initiatives. What should we scale, change or stop, and on what evidence?')}>Ask the analyst to compare</button></div>
      <div className="banner info">{m.phase}</div>
      <div className="tiles">
        <div className={`tile ${over(m.capacity.heads, m.capacity.maxHeads)}`}><span className="label">Heads allocated</span><span className="value">{m.capacity.heads} / {m.capacity.maxHeads}</span></div>
        <div className={`tile ${over(m.capacity.coordinators, m.capacity.maxCoordinators)}`}><span className="label">Coordinators allocated</span><span className="value">{m.capacity.coordinators} / {m.capacity.maxCoordinators}</span></div>
        <div className={`tile ${over(m.capacity.budget, m.capacity.maxBudget)}`}><span className="label">Acquisition budget planned</span><span className="value">{inr(m.capacity.budget)}</span><span className="small muted">ceiling {inr(m.capacity.maxBudget)} (assumption)</span></div>
        <div className="tile"><span className="label">Recorded spend</span><span className="value">{m.capacity.recordedSpend == null ? 'Unknown' : inr(m.capacity.recordedSpend)}</span><span className="small muted">only entered expenses; {s.dataset.cores} cores supervise</span></div>
      </div>
      {m.warnings.map(w => <div key={w} className="banner risk" role="alert">▲ {w}</div>)}

      <Card title="Recommended order of attention" sub="Ordered by urgency, then (value flagged + planned cash not yet projected) per person, then evidence quality, then seeded priority. All factors are shown; there is no hidden score.">
        <Table stack rows={m.ranked.map((r, i) => ({ ...r, rank: i + 1 }))} rowKey={r => r.ini.id} columns={[
          { label: '#', cell: r => r.rank },
          { label: 'Initiative', cell: r => <button className="linkbtn" onClick={() => { setOpenId(r.ini.id); document.getElementById(r.ini.id)?.scrollIntoView({ block: 'start' }); }}>{r.ini.name}</button> },
          { label: 'Urgency', cell: r => (r.urgency === 'High' ? <Chip kind="risk">▲ High</Chip> : r.urgency) },
          { label: 'Planned opening cash', right: true, cell: r => <Money v={r.ini.planned_cash} /> },
          { label: 'Value flagged now', right: true, cell: r => <><Money v={r.atStake} /><div className="small muted">{r.stalled} records</div></> },
          { label: 'Effort', right: true, cell: r => `${r.effort} people` },
          { label: 'Evidence', cell: r => r.rule.evidence },
          { label: 'Rule suggests', cell: r => <Chip kind={tone(r.rule.suggestion)}>{r.rule.suggestion}</Chip> },
          { label: 'Team decision', cell: r => <b>{r.ini.decision}</b> },
        ]} />
      </Card>

      {[...m.rows].sort((a, b) => a.ini.priority - b.ini.priority).map(r => <InitiativeCard key={r.ini.id} r={r} open={openId === r.ini.id} onToggle={() => setOpenId(openId === r.ini.id ? '' : r.ini.id)} />)}

      <Card title="Six sourcing lanes (preferred order)" sub="Lanes say where sponsors come from; initiatives say what the team is improving. Broad cold outreach and non-research-conference event pitches start lower, but current data can overturn that.">
        <ol style={{ paddingLeft: 18 }}>{s.lanes.map(l => <li key={l.id}>{l.name}: {s.organizations.filter(o => o.lane_id === l.id).length} organisations</li>)}</ol>
      </Card>

      <Card title="Pseudonymised deal-size benchmark" sub={benchmark.note}>
        <div className="small num">{amounts.length} entries · median {inr(median(amounts))} · mean {inr(Math.round(amounts.reduce((a, d) => a + d, 0) / amounts.length))}</div>
        <details className="small"><summary>Show amounts</summary><div className="row">{benchmark.deals.map(d => <span key={d.alias}>{d.alias}: <span className="num">{inr(d.cash_inr)}</span></span>)}</div></details>
      </Card>
    </>
  );
}

function InitiativeCard({ r, open, onToggle }: { r: Row; open: boolean; onToggle: () => void }) {
  const { s, act, drill } = useApp();
  const { ini, kpi, rule } = r;
  const isCollection = ini.kpi_key === 'invoice_timeliness';
  const unit = kpi.unit === 'percent' ? '%' : '';
  const history = s.decisions.filter(d => d.initiative_id === ini.id).sort((a, b) => b.decided_at.localeCompare(a.decided_at));
  const expenses = s.expenses.filter(e => e.initiative_id === ini.id);
  const tasks = s.tasks.filter(t => t.initiative_id === ini.id && !t.deal_id);
  const evidence = `${ini.kpi_label}: ${kpi.value}${unit}, cohort ${kpi.cohort}/${ini.cohort_size}`;
  const records = () => drill({ title: `${ini.name}: records behind the KPI`, orgIds: kpi.orgIds, dealIds: kpi.dealIds });
  const numeric = ['planned_signed', 'planned_cash', 'cohort_size', 'scale_at', 'stop_at'];
  const editable = ['name', 'hypothesis', 'eligible', 'risks', 'owner_id', 'start_date', 'end_date', ...numeric];
  return (
    <section className="card" id={ini.id}>
      <header>
        <div><h2>{ini.priority}. {ini.name}</h2><div className="small muted">{ini.hypothesis}</div></div>
        <div className="row"><span className="small">Team decision:</span><Chip kind={tone(ini.decision)}>{ini.decision}</Chip><button className="btn" aria-expanded={open} onClick={onToggle}>{open ? 'Hide detail' : 'Open detail'}</button></div>
      </header>
      <div className="tiles">
        <div className="tile"><span className="label">Planned incremental</span><span className="value">{inr(ini.planned_cash)}</span><span className="small muted">opening cash; {ini.planned_signed ? `${inr(ini.planned_signed)} signed` : 'no added signed value'}</span><Chip kind="modeled">ƒ Scenario estimate</Chip></div>
        <div className="tile signed"><span className="label">{isCollection ? 'Portfolio projected' : 'Tagged signed pipeline'}</span><span className="value">{inr(isCollection ? r.projection : r.signed)}</span><span className="small muted">{isCollection ? `${r.collectionShare == null ? '—' : Math.round(r.collectionShare * 100) + '%'} of signed by opening (plan 75%→80%)` : ini.kpi_key === 'renewal_proposals' ? `${inr(r.upgrade)} above previous packages` : 'actual; not causal lift'}</span><Chip kind="observed" /></div>
        <button className="tile" onClick={records}><span className="label">Leading KPI</span><span className="value">{kpi.value}{unit}</span><span className="small muted">{ini.kpi_label}. {kpi.note}</span></button>
        <div className="tile"><span className="label">Cost</span><span className="value">{ini.heads}H · {ini.coordinators}C</span><span className="small muted">{inr(ini.budget)} budget · spend {r.spend == null ? 'unknown' : inr(r.spend)}</span></div>
      </div>
      <div className="banner na" style={{ marginTop: 10 }}>
        <div><b>Recommendation: {rule.suggestion}</b> ({rule.fired}; evidence {rule.evidence}). {rule.reason}</div>
        <div className="small">Suggested action: {rule.action}</div>
        <div className="small muted">Factors: planned cash {inr(ini.planned_cash)} · urgency {r.urgency} ({r.stalled} flagged, {inr(r.atStake)}) · effort {r.effort} people · cohort {kpi.cohort}/{ini.cohort_size}. Thresholds are proposed management rules, not historical rates.</div>
        <div className="row" style={{ marginTop: 6 }}>
          <button className="btn mini" onClick={records}>Supporting records</button>
          <Reveal label="Accept recommendation">{done => <Form submit="Accept" onDone={done} initial={{ decision: rule.suggestion }} fields={[{ name: 'decision', label: 'Decision (modify if needed)', type: 'select', options: DECISIONS }, { name: 'reason', label: 'Reason', required: true, wide: true }]} onSubmit={v => act('recommendation.respond', { initiative_id: ini.id, accept: true, suggestion: rule.suggestion, evidence, ...v })} />}</Reveal>
          <Reveal label="Dismiss">{done => <Form submit="Dismiss recommendation" onDone={done} fields={[{ name: 'reason', label: 'Why dismiss?', required: true, wide: true }]} onSubmit={v => act('recommendation.respond', { initiative_id: ini.id, accept: false, suggestion: rule.suggestion, evidence, ...v })} />}</Reveal>
        </div>
      </div>
      {open && (
        <div className="stack" style={{ marginTop: 10 }}>
          <div className="grid2">
            <div className="stack small">
              <div><b>Eligible sponsors:</b> {ini.eligible}</div>
              <div><b>Owner:</b> {ownerName(s, ini.owner_id)} · <b>Timeline:</b> {niceDate(ini.start_date)} – {niceDate(ini.end_date)}</div>
              <div><b>Risks:</b> {ini.risks}</div>
              <div><b>Rules:</b> scale at ≥{ini.scale_at}{unit} · stop at ≤{ini.stop_at}{unit} · change in between · cohort {ini.cohort_size}</div>
              <div><b>Scale:</b> {ini.scale_action}<br /><b>Change:</b> {ini.change_action}<br /><b>Stop:</b> {ini.stop_action}</div>
              <div><b>Money:</b> {isCollection ? 'Changes payment timing on the whole signed portfolio; claims no signed value, so nothing is counted twice.' : `Received ${inr(r.received)}, opening projection ${inr(r.projection)} on tagged deals.`}</div>
            </div>
            <div className="stack">
              <h3>Decision history</h3>
              {history.map(h => <div key={h.id} className="small">{niceDate(h.decided_at)} · <b>{h.kind.replaceAll('_', ' ')}: {h.decision}</b>. {h.reason} ({h.decided_by}){h.evidence && <div className="muted">Evidence then: {h.evidence}</div>}</div>)}
              {!history.length && <div className="small muted">No decisions recorded yet.</div>}
              <h3>Acquisition expenses</h3>
              {expenses.map(e => <div key={e.id} className="small">{niceDate(e.spent_on)} · {inr(e.amount)} · {e.description}</div>)}
              {!expenses.length && <div className="small"><Chip kind="na">⊘ Spend unknown</Chip></div>}
              <Reveal label="+ Record expense">{done => <Form submit="Save expense" onDone={done} initial={{ spent_on: s.dataset.as_of }} fields={[{ name: 'amount', label: 'Amount (₹)', type: 'number', required: true }, { name: 'spent_on', label: 'Date', type: 'date', required: true }, { name: 'description', label: 'Description', required: true, wide: true }]} onSubmit={v => act('expense.add', { ...v, initiative_id: ini.id })} />}</Reveal>
            </div>
          </div>
          <div className="row">
            <Reveal label="Set decision" mini={false}>{done => <Form submit="Save decision" onDone={done} initial={{ decision: ini.decision }} fields={[{ name: 'decision', label: 'Decision', type: 'select', options: DECISIONS }, { name: 'reason', label: 'Reason', required: true, wide: true }]} onSubmit={v => act('initiative.update', { id: ini.id, evidence, ...v })} />}</Reveal>
            <Reveal label="Change allocation" mini={false}>{done => <Form submit="Save allocation" onDone={done} initial={ini} fields={[{ name: 'heads', label: 'Heads', type: 'number', required: true }, { name: 'coordinators', label: 'Coordinators', type: 'number', required: true }, { name: 'budget', label: 'Budget (₹)', type: 'number', required: true }, { name: 'reason', label: 'Reason', required: true, wide: true }]} note="Over-allocation is allowed but flagged." onSubmit={v => act('initiative.update', { id: ini.id, heads: Number(v.heads), coordinators: Number(v.coordinators), budget: Number(v.budget), reason: v.reason })} />}</Reveal>
            <Reveal label="Edit initiative" mini={false}>{done => <Form submit="Save initiative" onDone={done} initial={ini}
              fields={[{ name: 'name', label: 'Name', required: true, wide: true }, { name: 'hypothesis', label: 'Hypothesis', type: 'textarea', wide: true }, { name: 'eligible', label: 'Eligible sponsors', type: 'textarea', wide: true }, { name: 'risks', label: 'Risks', type: 'textarea', wide: true }, { name: 'owner_id', label: 'Owner', type: 'select', options: ownerOptions(s) }, { name: 'planned_signed', label: 'Planned signed (₹)', type: 'number' }, { name: 'planned_cash', label: 'Planned opening cash (₹)', type: 'number' }, { name: 'start_date', label: 'Start', type: 'date' }, { name: 'end_date', label: 'End', type: 'date' }, { name: 'cohort_size', label: 'Test cohort', type: 'number' }, { name: 'scale_at', label: `Scale at ≥ ${unit}`, type: 'number' }, { name: 'stop_at', label: `Stop at ≤ ${unit}`, type: 'number' }]}
              onSubmit={v => act('initiative.update', { id: ini.id, ...Object.fromEntries(editable.map(k => [k, numeric.includes(k) ? Number(v[k]) : v[k]])) })} />}</Reveal>
          </div>
          <div className="row" style={{ justifyContent: 'space-between' }}><h3>Initiative-level tasks ({r.openTasks} open including sponsor tasks)</h3><Reveal label="+ Task">{done => <TaskForm onDone={done} defaults={{ initiative_id: ini.id, owner_id: ini.owner_id }} />}</Reveal></div>
          <TaskTable tasks={tasks} />
        </div>
      )}
    </section>
  );
}

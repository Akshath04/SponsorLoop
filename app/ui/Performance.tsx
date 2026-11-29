'use client';
import { totals, funnel, trend, periodComparison, bottlenecks, initiativeSummaries, ownerWorkload, scope } from '../../lib/metrics.ts';
import { inr, pct, STAGE_LABEL } from '../../lib/format.ts';
import { useApp, Card, Chip, Table, Select, Money, LineChart, ownerOptions } from './kit.tsx';
import { MoneyTiles } from './Today.tsx';

export default function Performance() {
  const { s, filters, setFilters, drill } = useApp();
  const t = totals(s, filters);
  const f = funnel(s, filters);
  const sc = scope(s, filters);
  const set = (k: string, v: string) => setFilters({ ...filters, [k]: v || undefined });
  const ini = initiativeSummaries(s);
  const cohort = `Cohort: organisations added ${filters.from || 'since campaign start'} to ${filters.to || s.dataset.as_of}; stage events up to ${s.dataset.as_of}.`;
  const dealsFor = (ids: string[]) => ({ orgIds: ids, dealIds: sc.deals.filter(d => ids.includes(d.org.id)).map(d => d.deal.id) });
  const moneyDrill = (title: string, pick: (d: (typeof sc.deals)[number]) => boolean) => {
    const x = sc.deals.filter(pick);
    drill({ title, orgIds: x.map(d => d.org.id), dealIds: x.map(d => d.deal.id) });
  };
  const maxCount = Math.max(...f.stages.map(x => Math.max(x.count, x.target)));

  const lanes = s.lanes.map(l => {
    const ids = sc.orgs.filter(o => o.lane_id === l.id).map(o => o.id);
    const ds = sc.deals.filter(d => ids.includes(d.org.id));
    const stages = filters.lane && filters.lane !== l.id ? [0, 0, 0, 0] : funnel(s, { ...filters, lane: l.id }).stages.map(x => x.count);
    return { l, ids, stages, signed: ds.reduce((a, d) => a + d.signedCash, 0), received: ds.reduce((a, d) => a + d.received, 0), projection: ds.reduce((a, d) => a + d.projection, 0) };
  });

  const tva = [
    ...f.stages.map(x => ({ metric: x.label, actual: x.count, target: x.target, money: false })),
    { metric: 'Signed cash value', actual: t.signed, target: t.target.signed_value, money: true },
    { metric: 'Cash actually received', actual: t.received, target: t.target.cash, money: true },
    { metric: 'Opening-day cash (projection)', actual: t.projection, target: t.target.cash, money: true },
  ];
  const moved = s.audit_events.filter(e => e.impact && (e.impact.signed || e.impact.received || e.impact.projection)).slice(0, 5);

  return (
    <>
      <h1>Performance</h1>
      <Card title="Filters" sub={`${cohort} Filters apply to every chart, table and the analyst. Base/Stretch is set in the top bar.`}
        actions={<button className="btn mini" onClick={() => setFilters({ scenario: filters.scenario })}>Clear filters</button>}>
        <div className="row end">
          <label className="field">Added from<input type="date" value={filters.from ?? ''} onChange={e => set('from', e.target.value)} /></label>
          <label className="field">Added to<input type="date" value={filters.to ?? ''} onChange={e => set('to', e.target.value)} /></label>
          <Select label="Sourcing lane" value={filters.lane ?? ''} onChange={v => set('lane', v)} options={s.lanes.map(l => [l.id, l.name])} all="All lanes" />
          <Select label="Initiative" value={filters.initiative ?? ''} onChange={v => set('initiative', v)} options={s.initiatives.map(i => [i.id, i.name])} all="All initiatives" />
          <Select label="Owner" value={filters.owner ?? ''} onChange={v => set('owner', v)} options={ownerOptions(s)} all="All owners" />
          <Select label="Deal stage" value={filters.stage ?? ''} onChange={v => set('stage', v)} options={Object.entries(STAGE_LABEL)} all="All stages" />
          <Select label="Cash or in-kind" value={filters.support ?? ''} onChange={v => set('support', v)} options={[['cash', 'Cash deals'], ['in_kind', 'Has in-kind']]} all="All support" />
        </div>
        {filters.support === 'in_kind' && <div className="banner info" style={{ marginTop: 8 }}>In-kind view: cash totals show ₹0 by design. Signed in-kind value: <b>{inr(t.inKind)}</b>.</div>}
      </Card>
      <MoneyTiles />

      <div className="grid2">
        <Card title="Sponsor funnel (distinct organisations)" sub={<>Bar = actual, dashed mark = {filters.scenario ?? 'base'} target. <Chip kind="modeled">ƒ Stage targets are assumptions</Chip></>}>
          {f.stages.map(x => (
            <button key={x.key} className="funnel-row" onClick={() => drill({ title: `${x.label}: ${x.count} organisations`, ...dealsFor(x.orgIds) })} aria-label={`${x.label}: ${x.count} of target ${x.target}. Show records`}>
              <span><b>{x.label}</b></span>
              <span className="bar"><span style={{ width: `${(x.count / maxCount) * 100}%` }} /><i style={{ left: `calc(${(x.target / maxCount) * 100}% - 2px)` }} /></span>
              <span className="small num">{x.count} / {x.target} · gap {Math.max(0, x.gap)}<br />{x.previous != null ? `${pct(x.count, x.previous)} of ${x.previous}` : `${f.contacted} contacted so far`}</span>
            </button>
          ))}
          <button className="funnel-row" onClick={() => moneyDrill('Deals with posted receipts', d => d.received > 0)}>
            <span><b>Cash collected (₹)</b></span>
            <span className="bar cash"><span style={{ width: `${Math.min(100, (t.received / t.target.cash) * 100)}%` }} /></span>
            <span className="small num">{inr(t.received)} of {inr(t.target.cash)}<br />a value, not a count</span>
          </button>
          {f.skipped.length > 0 && <div className="banner risk small">Data quality: {f.skipped.length} organisations have a later stage without the earlier one recorded; they are excluded from the nested stage. <button className="linkbtn" onClick={() => drill({ title: 'Missing earlier stage', orgIds: f.skipped })}>View</button></div>}
        </Card>
        <Card title="Signed, received and opening-day projection over time" sub="Weekly. Signed and received are point-in-time facts. The projection line applies today’s saved schedules to deals signed by each date.">
          <LineChart points={trend(s, filters)} format={inr} series={[{ key: 'signed', label: 'Signed cash', color: '#1e2b4f' }, { key: 'received', label: 'Received', color: '#0d7a5f' }, { key: 'projection', label: 'Projection', color: '#b45309', dashed: true }]} />
        </Card>
      </div>

      <div className="grid2">
        <Card title="Target versus actual">
          <Table stack rows={tva} rowKey={r => r.metric} columns={[
            { label: 'Metric', cell: r => r.metric },
            { label: 'Actual', right: true, cell: r => (r.money ? <Money v={r.actual} /> : r.actual) },
            { label: 'Target', right: true, cell: r => (r.money ? <Money v={r.target} /> : r.target) },
            { label: 'Gap', right: true, cell: r => (r.actual >= r.target ? <Chip kind="ok">✓ Met</Chip> : r.money ? <Money v={r.target - r.actual} /> : r.target - r.actual) },
            { label: 'Attained', right: true, cell: r => pct(r.actual, r.target) },
          ]} />
          <div className="small muted" style={{ marginTop: 6 }}>Opening-day share of signed: {t.cashShare == null ? '—' : pct(t.projection, t.signed)} contractual vs {t.target.scenario === 'base' ? '75%' : '80%'} planned. Recalled history anchors only ~330 contacted, 35 sponsors, ~₹1.60Cr confirmed and ~₹1.20Cr received.</div>
        </Card>
        <Card title="What changed: last 30 days vs previous 30" sub={periodComparison(s, filters)[0]?.window}>
          <Table stack rows={periodComparison(s, filters)} rowKey={r => r.label} columns={[
            { label: 'Event', cell: r => r.label }, { label: 'Last 30d', right: true, cell: r => r.current }, { label: 'Prior 30d', right: true, cell: r => r.previous },
            { label: 'Change', right: true, cell: r => (r.change == null ? <Chip kind="na">⊘ Insufficient data</Chip> : `${r.change >= 0 ? '+' : ''}${Math.round(r.change * 100)}% (n=${r.current + r.previous})`) },
          ]} />
          <h3 style={{ margin: '10px 0 4px' }}>Saved edits that moved money</h3>
          {moved.map(e => <div key={e.id} className="small">{e.summary} <span className="num muted">[signed {inr(e.impact!.signed)}, received {inr(e.impact!.received)}, projection {inr(e.impact!.projection)}]</span></div>)}
          {!moved.length && <div className="small muted">None since the scenario was seeded.</div>}
        </Card>
      </div>

      <Card title="Bottlenecks: where value is delayed" sub="Counts and value at each blocked point. Select a row for the records.">
        <Table stack rows={bottlenecks(s, filters)} rowKey={r => r.key} empty="No bottlenecks in this selection." columns={[
          { label: 'Bottleneck', cell: r => <><b>{r.title}</b><div className="small muted">{r.detail}</div></> },
          { label: 'Records', right: true, sort: r => r.orgIds.length, cell: r => r.orgIds.length },
          { label: 'Value delayed', right: true, sort: r => r.value, cell: r => (r.value ? <><Money v={r.value} /> <span className="small muted">{r.valueLabel}</span></> : <Chip kind="na">⊘ No value recorded</Chip>) },
          { label: 'Drilldown', cell: r => <button className="btn mini" onClick={() => drill({ title: r.title, orgIds: r.orgIds, dealIds: r.dealIds })}>View records</button> },
        ]} />
      </Card>

      <Card title="Initiative (campaign) performance and resource use" sub="Team-wide (not narrowed by filters). “Tagged signed” is pipeline attributed to one primary initiative; it is not measured incremental lift.">
        <Table stack rows={ini.rows} rowKey={r => r.ini.id} columns={[
          { label: 'Initiative', cell: r => <b>{r.ini.name}</b> },
          { label: 'Leading KPI', cell: r => <span className="small"><b className="num">{r.kpi.value}{r.kpi.unit === 'percent' ? '%' : ''}</b> (cohort {r.kpi.cohort}/{r.ini.cohort_size}) · {r.rule.suggestion}</span> },
          { label: 'Tagged signed', right: true, cell: r => (r.ini.kpi_key === 'invoice_timeliness' ? <span className="small muted">timing only</span> : <><Money v={r.signed} /><div className="small muted">{r.signedDeals} deals / {r.proposals} proposals</div></>) },
          { label: 'Received', right: true, cell: r => <><Money v={r.received} />{r.ini.kpi_key === 'invoice_timeliness' && <div className="small muted">portfolio</div>}</> },
          { label: 'Opening proj.', right: true, cell: r => <><Money v={r.projection} /><div className="small muted">{r.collectionShare == null ? '' : `${Math.round(r.collectionShare * 100)}% of signed`}</div></> },
          { label: 'Planned incr. cash', right: true, cell: r => <Money v={r.ini.planned_cash} /> },
          { label: 'People', right: true, cell: r => `${r.ini.heads}H + ${r.ini.coordinators}C` },
          { label: 'Budget / spent', right: true, cell: r => <>{inr(r.ini.budget)} / {r.spend == null ? <Chip kind="na">⊘ Unknown</Chip> : inr(r.spend)}</> },
          { label: 'Records', cell: r => <button className="btn mini" onClick={() => drill({ title: r.ini.name, orgIds: s.deals.filter(d => r.dealIds.includes(d.id)).map(d => d.org_id), dealIds: r.dealIds })}>View</button> },
        ]} />
        <div className="small" style={{ marginTop: 6 }}>Acquisition budget: planned <b>{inr(ini.capacity.budget)}</b> of {inr(ini.capacity.maxBudget)} ceiling (assumption) · recorded spend <b>{ini.capacity.recordedSpend == null ? 'unknown' : inr(ini.capacity.recordedSpend)}</b>. Initiatives with no expense records are unknown, not ₹0. Festival logistics spend is excluded.</div>
      </Card>

      <div className="grid2">
        <Card title="Sourcing lanes" sub="Where sponsors come from. Lanes are not initiatives.">
          <Table stack rows={lanes} rowKey={r => r.l.id} columns={[
            { label: 'Lane', cell: r => <button className="linkbtn" onClick={() => drill({ title: r.l.name, ...dealsFor(r.ids) })}>{r.l.priority}. {r.l.name}</button> },
            { label: 'Prosp → Conv → Prop → Signed', cell: r => <span className="num">{r.stages.join(' → ')}</span> },
            { label: 'Conv→sign', right: true, cell: r => pct(r.stages[3], r.stages[1]) },
            { label: 'Signed', right: true, sort: r => r.signed, cell: r => <Money v={r.signed} /> },
            { label: 'Received', right: true, cell: r => <Money v={r.received} /> },
            { label: 'Projection', right: true, cell: r => <Money v={r.projection} /> },
          ]} />
        </Card>
        <Card title="Owner workload" sub="Open items per core and head (a proxy for head time; hours are not recorded).">
          <Table stack rows={ownerWorkload(s, filters)} rowKey={r => r.owner.id} columns={[
            { label: 'Owner', cell: r => r.owner.name },
            { label: 'Queue items', right: true, sort: r => r.queue, cell: r => r.queue },
            { label: 'Open deals', right: true, sort: r => r.openDeals, cell: r => r.openDeals },
            { label: 'Open tasks', right: true, cell: r => r.openTasks },
            { label: 'Overdue', right: true, cell: r => (r.overdueTasks ? <Chip kind="risk">▲ {r.overdueTasks}</Chip> : 0) },
            { label: 'Signed', right: true, sort: r => r.signed, cell: r => <Money v={r.signed} /> },
          ]} />
        </Card>
      </div>
    </>
  );
}

'use client';
import { useState } from 'react';
import type { historicalView } from '../../lib/historical.ts';
import { inr, niceDate } from '../../lib/format.ts';
import { Card, Chip, Table, Tile, Drawer, Money, LineChart, type Column } from './kit.tsx';

export type HistData = { view: ReturnType<typeof historicalView>; data: Record<string, any[]> };

export default function Historical({ screen, h, brandId, openBrand, ask }: { screen: string; h: HistData; brandId: string; openBrand: (id: string) => void; ask: (q: string) => void }) {
  const { view: v, data } = h;
  const [q, setQ] = useState('');
  const [list, setList] = useState<{ title: string; ids: string[] } | null>(null);
  const brandName = (id: string) => data.brands.find(b => b.brand_id === id)?.brand_name ?? id;
  const link = (id: string) => <button className="linkbtn" onClick={() => openBrand(id)}>{brandName(id)}</button>;
  const noConfirm = data.brands.filter(b => b.qualification_status === 'qualified' && !String(b.opportunity_stage).includes('partner_confirmed'));
  const silent = data.brands.filter(b => b.outreach_attempts >= 4 && !b.replies);
  const openOpps = data.opportunities.filter(o => ['proposal_sent', 'negotiating'].includes(o.stage));
  const observations: [string, string, string[]][] = [
    ['Qualified, no confirmed partnership', `${noConfirm.length} qualified brands have no confirmed partnership`, noConfirm.map(b => b.brand_id)],
    ['4+ attempts, no reply', `${silent.length} brands had 4+ outreach attempts and no reply`, silent.map(b => b.brand_id)],
    ['Open proposals or negotiations', `${openOpps.length} opportunities were still at proposal or negotiation`, openOpps.map(o => o.brand_id)],
  ];

  const unavailable = (
    <div className="banner na">
      <div className="row"><Chip kind="na">⊘ Receipt data unavailable</Chip> {v.cashReceivedNote}</div>
      <div className="row" style={{ marginTop: 4 }}><Chip kind="na">⊘ MoU</Chip> {v.mouNote} “partner_confirmed” is not treated as signed or paid.</div>
    </div>
  );
  const tiles = (
    <div className="tiles">
      <Tile tone="signed" label="Reported cash partnership value" value={inr(v.cash.value)} note={`${v.cash.count} confirmed cash partnerships. Reported value, not signed MoU value.`} chip={<Chip kind="observed" />} onClick={() => setList({ title: 'Confirmed cash partnerships', ids: data.opportunities.filter(o => o.stage === 'partner_confirmed' && o.support_type === 'cash').map(o => o.brand_id) })} />
      <Tile label="Reported in-kind value" value={inr(v.inKind.value)} note={`${v.inKind.count} confirmed in-kind. Never added to cash.`} chip={<Chip kind="observed" />} />
      <Tile label="Cash received" value="Unknown" note="No receipts in this dataset" chip={<Chip kind="na" />} />
      <Tile label="Confirmed partnerships" value={v.confirmedPartnerships} note={`Target ${v.target?.confirmed_partnerships_goal ?? '—'} (${v.target?.target_version ?? 'no target yet'})`} chip={<Chip kind="observed" />} />
      <Tile label="Qualified brands" value={v.qualified} note={`Target ${v.target?.qualified_brands_goal ?? '—'}`} chip={<Chip kind="observed" />} />
    </div>
  );
  const funnelCard = (
    <Card title="Funnel (distinct brands)" sub="Each stage is a subset of the previous one. “Any path” counts the stage regardless of earlier records.">
      {v.funnel.map(f => <button key={f.label} className="funnel-row" onClick={() => setList({ title: f.label, ids: f.brandIds })}>
        <b>{f.label}</b><span className="bar"><span style={{ width: `${(f.count / v.funnel[0].count) * 100}%` }} /></span>
        <span className="small num">{f.count}{f.previous != null ? ` · ${f.conversion} of ${f.previous}` : ''}<br />any path: {f.anyPath}</span>
      </button>)}
      <div className="small"><b>Cash collected:</b> receipt data unavailable.</div>
      {v.unmatched > 0 && <div className="banner na small">{v.unmatched} stage records lack an earlier stage record (for example a proposal with no logged two-way conversation). They are excluded from the nested counts and visible under “any path”.</div>}
    </Card>
  );
  const campaignCard = (
    <Card title="Six historical campaigns" sub="Kept separate from the five Techfest initiatives. Campaign association is observational, not causal." actions={<button className="btn" onClick={() => ask('Compare the six campaigns. Which is underperforming and what does the data not show?')}>Ask the analyst</button>}>
      <Table stack rows={v.campaigns} rowKey={r => r.id} columns={[
        { label: 'Campaign', sort: r => r.name, cell: r => <><b>{r.name}</b><div className="small muted">{r.channel} · {r.owner}</div></> },
        { label: 'Brands touched', right: true, sort: r => r.brandsTouched, cell: r => r.brandsTouched },
        { label: 'Attempts', right: true, sort: r => r.outreachAttempts, cell: r => r.outreachAttempts },
        { label: 'Replied', right: true, sort: r => r.brandsReplied, cell: r => `${r.brandsReplied} (${r.replyRate})` },
        { label: 'Met', right: true, cell: r => r.brandsMet },
        { label: 'Qualified', right: true, sort: r => r.qualifiedBrands, cell: r => r.qualifiedBrands },
        { label: 'Proposals', right: true, cell: r => r.proposalBrands },
        { label: 'Confirmed', right: true, sort: r => r.confirmed, cell: r => `${r.confirmed} of ${r.opportunities}` },
        { label: 'Cash value', right: true, sort: r => r.confirmedCash, cell: r => <Money v={r.confirmedCash} /> },
        { label: 'In-kind', right: true, cell: r => <Money v={r.confirmedInKind} /> },
        { label: 'Spend', cell: () => <Chip kind="na">⊘ Not in data</Chip> },
      ]} />
    </Card>
  );
  const brandCols: Column<any>[] = [
    { label: 'Brand', sort: r => r.brand_name, cell: r => link(r.brand_id) },
    { label: 'Industry', sort: r => r.industry, cell: r => r.industry },
    { label: 'Owner', cell: r => r.owner_name },
    { label: 'Qualification', sort: r => r.qualification_status, cell: r => r.qualification_status },
    { label: 'Attempts', right: true, sort: r => r.outreach_attempts, cell: r => r.outreach_attempts },
    { label: 'Replies', right: true, cell: r => r.replies },
    { label: 'Meetings', right: true, cell: r => r.meetings_held },
    { label: 'Opportunity stage', cell: r => r.opportunity_stage ?? '—' },
    { label: 'Reported value', right: true, sort: r => r.confirmed_value_inr, cell: r => (r.confirmed_value_inr ? <><Money v={r.confirmed_value_inr} /> <span className="small">{r.support_type}</span></> : '—') },
  ];
  const brand = brandId ? data.brands.find(b => b.brand_id === brandId) : null;
  const titles: Record<string, string> = { today: 'Snapshot', performance: 'Performance', campaigns: 'Campaigns', pipeline: 'Sponsor Pipeline', execution: 'Execution' };

  return (
    <>
      <h1>{titles[screen]}: CampusFest as of {niceDate(v.asOf)}</h1>
      {unavailable}
      {screen === 'today' && <>{tiles}
        <Card title="Computed observations">
          <ul style={{ paddingLeft: 18 }}>{observations.map(([title, text, ids]) => <li key={title}><button className="linkbtn" onClick={() => setList({ title, ids })}>{text}</button></li>)}</ul>
          <div className="small muted" style={{ marginTop: 6 }}>No operational queue: the dataset has no tasks, payment dates or deadlines.</div>
        </Card></>}
      {screen === 'performance' && <>{tiles}
        <div className="grid2">{funnelCard}
          <Card title="Weekly trend"><LineChart points={v.trend} format={n => String(n)} series={[{ key: 'conversations', label: 'Brands in conversation', color: '#1e2b4f' }, { key: 'confirmed', label: 'Confirmed partnerships', color: '#0d7a5f' }]} /></Card></div>
        {campaignCard}
        <Card title="Import and mapping notes" sub={`Source: ${v.provenance.source_file} · SHA-256 ${v.provenance.sha256.slice(0, 16)}…`}>
          <ul style={{ paddingLeft: 18 }}>{v.mappingNotes.map(n => <li key={n}>{n}</li>)}</ul>
          <Table rows={v.importNotes} rowKey={r => r.table} columns={[{ label: 'Table', cell: r => r.table }, { label: 'Source rows', right: true, cell: r => r.rows }, { label: 'Unique IDs', right: true, cell: r => r.unique }, { label: 'Exact retries removed', right: true, cell: r => r.removed }, { label: 'Conflicting IDs', right: true, cell: r => r.conflicts }]} />
        </Card></>}
      {screen === 'campaigns' && <>{campaignCard}<div className="banner info">Read-only: scale/change/stop decisions apply to the Techfest operating scenario only.</div></>}
      {screen === 'pipeline' && <Card title={`${data.brands.length} brands · ${data.contacts.length} contacts`} actions={<input aria-label="Search brands" placeholder="Search brand, industry, stage…" value={q} onChange={e => setQ(e.target.value)} />}>
        <Table stack rows={data.brands.filter(b => !q || `${b.brand_name} ${b.industry} ${b.opportunity_stage} ${b.qualification_status} ${b.brand_id}`.toLowerCase().includes(q.toLowerCase()))} rowKey={r => r.brand_id} columns={brandCols} pageSize={25} /></Card>}
      {screen === 'execution' && <>
        <div className="banner na">This dataset has no tasks, deadlines, invoices or deliverables. Switch to the operating scenario to manage execution.</div>
        <Card title="Sponsor activations" sub="Associations with attendee campaigns; they do not establish incremental impact.">
          <Table stack rows={data.activations} rowKey={r => r.activation_id} columns={[{ label: 'Brand', cell: r => link(r.brand_id) }, { label: 'Attendee campaign', cell: r => r.attendee_campaign_name }, { label: 'Linked', cell: r => niceDate(String(r.linked_at).slice(0, 10)) }, { label: 'Note', cell: r => <span className="small">{r.activation_note}</span> }]} />
        </Card></>}

      {list && <Drawer title={<h2>{list.title}</h2>} onClose={() => setList(null)}><Table rows={data.brands.filter(b => list.ids.includes(b.brand_id))} rowKey={r => r.brand_id} columns={brandCols} /></Drawer>}
      {brand && <Drawer title={<><h1>{brand.brand_name}</h1><div className="small muted">{brand.brand_id} · {brand.industry} · {brand.owner_name} · read-only</div></>} onClose={() => openBrand('')}>
        {unavailable}
        <Card title="Qualification and opportunities"><div>{brand.qualification_status}: {brand.qualification_reason}</div>
          {data.opportunities.filter(o => o.brand_id === brandId).map(o => <div key={o.opportunity_id} className="small">{o.opportunity_id} · {o.support_type} · {o.stage} · proposed {inr(o.proposed_value_inr ?? 0)} · reported confirmed {inr(o.confirmed_value_inr)}</div>)}</Card>
        <Card title="Contacts">{data.contacts.filter(c => c.brand_id === brandId).map(c => <div key={c.contact_id} className="small">{c.contact_name} · {c.job_title}</div>)}</Card>
        <Card title="Interactions"><Table rows={data.interactions.filter(i => i.brand_id === brandId).sort((a, b) => a.occurred_at.localeCompare(b.occurred_at))} rowKey={r => r.interaction_id} pageSize={100} columns={[{ label: 'When', cell: r => niceDate(r.occurred_at.slice(0, 10)) }, { label: 'Event', cell: r => r.event_type }, { label: 'Outcome', cell: r => r.outcome }, { label: 'Campaign', cell: r => r.campaign_name }, { label: 'Note', cell: r => <span className="small">{r.summary}</span> }]} /></Card>
      </Drawer>}
    </>
  );
}

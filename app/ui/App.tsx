'use client';
import { useCallback, useEffect, useState } from 'react';
import type { Snapshot } from '../../lib/types.ts';
import { dealStates, type Filters } from '../../lib/metrics.ts';
import { niceDate, inr, STAGE_LABEL } from '../../lib/format.ts';
import { AppCtx, Chip, Drawer, Select, Table, Money, ownerName, type Drill } from './kit.tsx';
import Today, { delta } from './Today.tsx';
import Performance from './Performance.tsx';
import Campaigns from './Campaigns.tsx';
import Pipeline from './Pipeline.tsx';
import Execution from './Execution.tsx';
import SponsorDrawer from './Sponsor.tsx';
import Historical, { type HistData } from './Historical.tsx';
import Assistant, { type Thread } from './Assistant.tsx';
import Walkthrough from './Walkthrough.tsx';

const SCREENS = [['today', 'Today'], ['performance', 'Performance'], ['campaigns', 'Campaigns & Decisions'], ['pipeline', 'Sponsor Pipeline'], ['execution', 'Execution']] as const;
type Dataset = 'techfest' | 'campusfest';

export default function App() {
  const [dataset, setDataset] = useState<Dataset>('techfest');
  const [screen, setScreen] = useState('today');
  const [s, setS] = useState<Snapshot | null>(null);
  const [hist, setHist] = useState<HistData | null>(null);
  const [histDate, setHistDate] = useState('');
  const [loadError, setLoadError] = useState('');
  const [filters, setFilters] = useState<Filters>({ scenario: 'base' });
  const [mine, setMine] = useState(false);
  const [me, setMe] = useState('head-1');
  const [orgId, setOrgId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [drill, setDrill] = useState<Drill | null>(null);
  const [ai, setAi] = useState(false);
  const [guide, setGuide] = useState(false);
  const [pending, setPending] = useState('');
  const [toast, setToast] = useState<{ text: string; err?: boolean } | null>(null);
  const [threads, setThreads] = useState<Record<Dataset, Thread>>({ techfest: { id: 'live', messages: [] }, campusfest: { id: 'history', messages: [] } });

  const load = useCallback(async () => {
    try {
      const res = await fetch(dataset === 'techfest' ? '/api/snapshot' : `/api/snapshot?dataset=campusfest&asOf=${histDate}`, { cache: 'no-store' });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error);
      if (dataset === 'techfest') setS(body); else setHist(body);
      setLoadError('');
    } catch (e) {
      setLoadError((e as Error).message || 'Could not load data.');
    }
  }, [dataset, histDate]);

  useEffect(() => { load(); }, [load]);
  // Another session's committed changes appear when this tab regains focus.
  useEffect(() => { addEventListener('focus', load); return () => removeEventListener('focus', load); }, [load]);
  useEffect(() => {
    const read = () => { const h = location.hash.slice(1); if (SCREENS.some(x => x[0] === h)) setScreen(h); };
    read();
    addEventListener('hashchange', read);
    return () => removeEventListener('hashchange', read);
  }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 9000); return () => clearTimeout(t); }, [toast]);

  const go = (x: string) => { setScreen(x); setOrgId(''); setDrill(null); history.replaceState(null, '', `#${x}`); scrollTo(0, 0); };
  const open = (id: string) => { setDrill(null); setOrgId(id); };
  const ask = (q: string) => { setAi(true); setPending(q); };

  const act = async (action: string, payload: any) => {
    const res = await fetch('/api/mutate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, payload, actor: ownerName(s!, me) }) });
    const body = await res.json().catch(() => ({ error: 'The server did not respond. The change may not have been saved.' }));
    if (!res.ok) throw new Error(body.error);
    await load();
    const i = body.impact;
    setToast({ text: `Saved: ${body.summary}${i ? ` · signed ${delta(i.signed)}, received ${delta(i.received)}, opening projection ${delta(i.projection)}` : ''}` });
  };

  const reset = async () => {
    if (!confirm('Restore the SIMULATED Techfest scenario to its initial state? All saved edits, tasks and chat proposals are removed. The historical dataset is not affected.')) return;
    try {
      await act('scenario.reset', {});
      setThreads(t => ({ ...t, techfest: { id: crypto.randomUUID(), messages: [] } }));
      setOrgId('');
    } catch (e) { setToast({ text: (e as Error).message, err: true }); }
  };

  const switchDataset = (d: Dataset) => { setDataset(d); setOrgId(''); setBrandId(''); setDrill(null); setMine(false); };
  const onRecord = (kind: string, id: string) => {
    if (kind === 'org') { if (dataset !== 'techfest') switchDataset('techfest'); open(id); } else setBrandId(id);
  };

  const simulated = dataset === 'techfest';
  const ready = simulated ? !!s : !!hist;
  const viewing = orgId && s ? s.organizations.find(o => o.id === orgId)?.alias ?? '' : brandId ? `brand ${brandId}` : SCREENS.find(x => x[0] === screen)![1];
  const states = drill && s ? dealStates(s) : [];

  return (
    <AppCtx.Provider value={{ s: s!, filters, setFilters, me, mine, act, open, drill: setDrill, go, ask }}>
      <div className={`shell ${ai ? 'with-ai' : ''}`}>
        <nav className="nav" aria-label="Primary">
          <div className="brand">Sponsorship<br />Growth Center</div>
          {SCREENS.map(([k, label]) => <button key={k} aria-current={screen === k ? 'page' : undefined} onClick={() => go(k)}>{label}</button>)}
          <button aria-pressed={ai} onClick={() => setAi(!ai)}>✦ AI Analyst</button>
          <div className="foot">SponsorLoop · all operating records are simulated; names are dummies.</div>
        </nav>
        <main className="main">
          <div className="topbar">
            <Select label="Dataset" value={dataset} onChange={v => switchDataset(v as Dataset)} options={[['techfest', 'Techfest IIT Madras — Operating Scenario'], ['campusfest', 'CampusFest — Historical Dataset']]} />
            {simulated ? <Chip kind="modeled">ƒ Simulated scenario</Chip> : <Chip kind="observed">● Provided historical dataset (read-only)</Chip>}
            {simulated && s && <>
              <span className="small">As of <b>{niceDate(s.dataset.as_of)}</b></span>
              <Select label="Target scenario" value={filters.scenario ?? 'base'} onChange={v => setFilters({ ...filters, scenario: v as 'base' })} options={[['base', 'Base target: ₹1.20Cr'], ['stretch', 'Stretch target: ₹1.68Cr']]} />
            </>}
            {!simulated && hist && <label className="row small">As of <input type="date" aria-label="Historical as-of date" min="2025-01-15" max="2025-04-20" value={histDate || hist.view.asOf} onChange={e => setHistDate(e.target.value)} /></label>}
            <span className="spacer" />
            {simulated && s && <>
              <div className="row" role="group" aria-label="Whose work">
                <button className={`btn ${!mine ? 'primary' : ''}`} aria-pressed={!mine} onClick={() => setMine(false)}>All team</button>
                <button className={`btn ${mine ? 'primary' : ''}`} aria-pressed={mine} onClick={() => setMine(true)}>My work</button>
              </div>
              <Select label="Acting as" value={me} onChange={setMe} options={s.owners.filter(o => o.role !== 'coordinator').map(o => [o.id, `I am ${o.name}`])} />
              <button className="btn" onClick={() => setGuide(true)}>Demo walkthrough</button>
              <button className="btn danger" onClick={reset}>Reset scenario</button>
            </>}
            <button className="btn primary" onClick={() => setAi(!ai)} aria-pressed={ai}>✦ Analyst</button>
          </div>
          <div className="content">
            {loadError && <div className="banner risk" role="alert">{loadError} <button className="btn mini" onClick={load}>Retry</button></div>}
            {!ready && !loadError && <div className="empty" role="status">Loading records…</div>}
            {simulated && s && (
              screen === 'today' ? <Today /> : screen === 'performance' ? <Performance /> : screen === 'campaigns' ? <Campaigns /> : screen === 'pipeline' ? <Pipeline /> : <Execution />
            )}
            {!simulated && hist && <Historical screen={screen} h={hist} brandId={brandId} openBrand={setBrandId} ask={ask} />}
          </div>
        </main>
        {ai && <Assistant dataset={dataset} s={simulated ? s ?? undefined : undefined} asOf={simulated ? undefined : hist?.view.asOf} filters={simulated ? filters : {}} viewing={viewing}
          thread={threads[dataset]} setThread={f => setThreads(t => ({ ...t, [dataset]: f(t[dataset]) }))} pending={pending} clearPending={() => setPending('')} onClose={() => setAi(false)} onRecord={onRecord} act={simulated ? act : undefined} />}
      </div>

      {simulated && s && drill && (
        <Drawer title={<><h2>{drill.title}</h2><div className="small muted">Source records. Select a sponsor for its full history.</div></>} onClose={() => setDrill(null)}>
          <div className="card">
            <Table stack pageSize={30} rowKey={r => r.key} rows={drill.dealIds?.length
              ? [...new Set(drill.dealIds)].map(id => states.find(d => d.deal.id === id)!).filter(Boolean).map(d => ({ key: d.deal.id, org: d.org, d }))
              : [...new Set(drill.orgIds)].map(id => ({ key: id, org: s.organizations.find(o => o.id === id)!, d: states.find(x => x.deal.org_id === id) }))}
              columns={[
                { label: 'Sponsor', sort: r => r.org.alias, cell: r => <button className="linkbtn" onClick={() => open(r.org.id)}>{r.org.alias}</button> },
                { label: 'Lane', cell: r => s.lanes.find(l => l.id === r.org.lane_id)?.name },
                { label: 'Stage', cell: r => (r.d ? STAGE_LABEL[r.d.stage] : 'No deal') },
                { label: 'Value', right: true, cell: r => (r.d ? <><Money v={r.d.signed ? r.d.signedCash : r.d.deal.estimated_value} /><div className="small muted">{r.d.signed ? 'signed' : 'estimate'}</div></> : '—') },
                { label: 'Received', right: true, cell: r => (r.d ? inr(r.d.received) : '—') },
                { label: 'Overdue', right: true, cell: r => (r.d?.overdueAmount ? <Money v={r.d.overdueAmount} /> : '—') },
                { label: 'Owner', cell: r => ownerName(s, r.d?.deal.owner_id ?? r.org.owner_id) },
                { label: 'Flags', cell: r => <span className="small">{r.d?.flags.join(', ')}</span> },
              ]} />
          </div>
        </Drawer>
      )}
      {simulated && s && orgId && <SponsorDrawer orgId={orgId} onClose={() => setOrgId('')} />}
      {guide && simulated && <Walkthrough onClose={() => setGuide(false)} onOpen={id => { setGuide(false); open(id); }} onGo={x => { setGuide(false); go(x); }} onAsk={q => { setGuide(false); setOrgId(''); ask(q); }} onHistory={q => { setGuide(false); switchDataset('campusfest'); ask(q); }} onReset={reset} />}
      {toast && <div className={`toast ${toast.err ? 'err' : ''}`} role="status"><span>{toast.text}</span><button onClick={() => setToast(null)}>Dismiss</button></div>}
    </AppCtx.Provider>
  );
}

'use client';
import { dealStates, totals } from '../../lib/metrics.ts';
import { inr } from '../../lib/format.ts';
import { Drawer, useApp } from './kit.tsx';

type Props = { onClose: () => void; onOpen: (orgId: string) => void; onGo: (screen: string) => void; onAsk: (q: string) => void; onHistory: (q: string) => void; onReset: () => void };

/** Navigation shortcuts only: every step uses the real records and the real calculation engine. */
export default function Walkthrough({ onClose, onOpen, onGo, onAsk, onHistory, onReset }: Props) {
  const { s } = useApp();
  const t = totals(s);
  const demo = dealStates(s).find(d => d.deal.id === 'D001');
  const name = demo?.org.alias ?? 'the demo sponsor';
  const steps: [string, string, () => void, string?][] = [
    ['See the starting point', `Performance shows signed ${inr(t.signed)}, received ${inr(t.received)}, projection ${inr(t.projection)}.`, () => onGo('performance'), 'Open Performance'],
    ['Inspect the deal', `${name}: signed ${inr(demo?.signedCash ?? 0)}, received ${inr(demo?.received ?? 0)}, projected ${inr(demo?.projection ?? 0)}.`, () => onOpen('O001'), 'Open sponsor record'],
    ['Split the payment', 'In the sponsor record choose “Edit schedule”. Set instalment 1 to 500000 due 15 Dec 2026, add instalment 2 of 500000 due 20 Jan 2027, then save. Projection falls by exactly ₹5L; signed and received do not change.', () => onOpen('O001'), 'Edit the schedule'],
    ['Ask why', '“Why did the opening-day forecast drop?” The analyst reads the saved change log.', () => onAsk('Why did the opening-day forecast drop?'), 'Put question in analyst'],
    ['Follow up', '“What should we do?” It proposes a task; earlier payment needs the sponsor’s agreement.', () => onAsk('What should we do?'), 'Put question in analyst'],
    ['Confirm the task', 'Press Confirm on the proposal, refresh the page, and find it under Execution and the sponsor.', () => onGo('execution'), 'Open Execution'],
    ['Test a claim', '“Did the sponsor pay the ₹5L?” With no receipt, the answer must be that none is recorded.', () => onAsk(`Did ${name} pay the ₹5L?`), 'Put question in analyst'],
    ['Ask what data cannot answer', 'Switch to CampusFest and ask for opening-day cash received.', () => onHistory('How much sponsorship cash had been received by opening day?'), 'Switch and ask'],
  ];
  return (
    <Drawer narrow title={<><h2>Demo walkthrough</h2><div className="small muted">Uses the live editable records. Reset first for a clean run.</div></>} onClose={onClose}>
      <div><button className="btn danger" onClick={onReset}>Reset simulated scenario</button></div>
      <ol style={{ paddingLeft: 18 }} className="stack">
        {steps.map(([title, text, run, label]) => <li key={title} className="card"><b>{title}</b><div className="small">{text}</div><button className="btn mini" style={{ marginTop: 6 }} onClick={run}>{label}</button></li>)}
      </ol>
    </Drawer>
  );
}

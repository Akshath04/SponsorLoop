import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, initDb, resetScenario, loadSnapshot, type Db } from '../lib/db.ts';
import { mutate } from '../lib/actions.ts';
import { runTool } from '../lib/ai/tools.ts';
import { totals, funnel, actionQueue, initiativeSummaries } from '../lib/metrics.ts';

let db: Db;
const L = 100000;
const snap = () => loadSnapshot(db.q);
const demoSplit = [{ amount: 5 * L, due_date: '2026-12-15' }, { amount: 5 * L, due_date: '2027-01-20' }];
before(async () => { db = await initDb(await openDb('', 'memory')); });
after(() => db.close());

test('seed is repeatable and coherent', async () => {
  await resetScenario(db);
  const s = await snap();
  const t = totals(s);
  assert.equal(s.organizations.length, 330);
  assert.deepEqual(funnel(s).stages.map(x => x.count), [330, 104, 62, 26]);
  assert.equal(funnel(s).skipped.length, 0);
  assert.deepEqual([t.signed, t.received, t.projection, t.gap], [126 * L, 5575000, 111 * L, 9 * L]);
  assert.equal(t.signed - t.received, t.outstanding);
  assert.equal(t.projection + t.afterOpening, t.signed);
  const i = initiativeSummaries(s);
  assert.deepEqual([i.capacity.heads, i.capacity.coordinators, i.capacity.budget, i.warnings.length], [9, 18, 15000, 0]);
});

test('demo: splitting 10L moves exactly 5L past opening, signed and received unchanged', async () => {
  await resetScenario(db);
  const a = totals(await snap());
  const r = await mutate(db, 'schedule.save', { deal_id: 'D001', installments: demoSplit });
  const s = await snap(), b = totals(s);
  assert.equal(b.projection, a.projection - 5 * L);
  assert.equal(b.signed, a.signed);
  assert.equal(b.received, a.received);
  assert.deepEqual(r.impact, { signed: 0, received: 0, projection: -5 * L });
  assert.match(s.audit_events[0].summary, /payment schedule changed/);
  // The hosted driver stores these as JSON strings; screens need objects back.
  await db.q('update audit_events set before = to_jsonb(before::text), after = to_jsonb(after::text), impact = to_jsonb(impact::text)');
  const [e] = (await snap()).audit_events;
  assert.deepEqual(e.impact, r.impact);
  assert.equal(e.before.contract_cash, 10 * L);
  const [c] = (await runTool({ db, dataset: 'techfest', filters: {}, conversationId: 'c', proposals: [] }, 'get_recent_changes', {})).changes;
  assert.deepEqual([c.total_projection_before, c.total_projection_after], [a.projection, b.projection]);
});

test('invoices, tasks and due dates do not become money', async () => {
  await resetScenario(db);
  const a = totals(await snap());
  const s = await snap();
  const uninvoiced = actionQueue(s).find(x => x.group === 'Invoices to send')!;
  const st = s.deals.find(d => d.id === uninvoiced.dealId)!;
  await mutate(db, 'invoice.add', { deal_id: st.id, number: 'T-1', amount: st.contract_cash, sent_at: '2026-11-29' });
  await mutate(db, 'task.save', { id: 'T002', status: 'done' });
  const b = totals(await snap());
  assert.deepEqual([b.signed, b.received, b.projection], [a.signed, a.received, a.projection]);
});

test('validation rejects bad writes and leaves data untouched', async () => {
  await resetScenario(db);
  const a = totals(await snap());
  const bad: [string, any, RegExp][] = [
    ['schedule.save', { deal_id: 'D001', installments: [{ amount: 4 * L, due_date: '2026-12-15' }] }, /must match/],
    ['schedule.save', { deal_id: 'D001', installments: [{ amount: -1, due_date: '2026-12-15' }] }, /greater than zero/],
    ['receipt.add', { deal_id: 'D001', amount: 11 * L, received_on: '2026-11-29', reference: 'X1' }, /Overpayment/],
    ['receipt.add', { deal_id: 'D001', amount: L, received_on: '2026-11-29', reference: 'SIM-UTR-0001' }, /duplicate/],
    ['receipt.add', { deal_id: 'D001', amount: L, received_on: '2027-01-01', reference: 'X2' }, /as-of/],
    ['deal.update', { id: 'D001', stage: 'lost' }, /signatures/],
    ['deal.update', { id: 'D001', contract_cash: 1 }, /signed/],
    ['schedule.save', { dataset: 'campusfest', deal_id: 'D001' }, /read-only/],
    ['nope', {}, /Unknown/],
    ['toString', {}, /Unknown/],
  ];
  for (const [action, payload, msg] of bad) await assert.rejects(mutate(db, action, payload), msg, action);
  assert.deepEqual(totals(await snap()), a);
});

test('receipt raises actual cash only; refund nets it off', async () => {
  await resetScenario(db);
  const a = totals(await snap());
  await mutate(db, 'receipt.add', { deal_id: 'D001', amount: 2 * L, received_on: '2026-11-29', reference: 'UTR-A' });
  let b = totals(await snap());
  assert.deepEqual([b.received - a.received, b.projection - a.projection, b.signed - a.signed], [2 * L, 0, 0]);
  await mutate(db, 'receipt.add', { deal_id: 'D001', kind: 'refund', amount: L, received_on: '2026-11-29', reference: 'UTR-B' });
  b = totals(await snap());
  assert.equal(b.received - a.received, L);
});

test('a deal counts as signed only when every signatory has signed', async () => {
  await resetScenario(db);
  const s = await snap();
  const d = s.deals.find(x => x.stage === 'mou_in_progress' && s.signatures.some(g => g.deal_id === x.id && !g.signed_at))!;
  const missing = s.signatures.filter(g => g.deal_id === d.id && !g.signed_at);
  const a = totals(s);
  for (const [i, g] of missing.entries()) {
    await mutate(db, 'signature.set', { deal_id: d.id, party: g.party, date: '2026-11-29' });
    assert.equal(totals(await snap()).signed, i === missing.length - 1 ? a.signed + d.contract_cash : a.signed);
  }
});

test('AI proposal creates a task only on confirmation, once', async () => {
  await resetScenario(db);
  const n = (await snap()).tasks.length;
  await db.q(`insert into ai_actions (id, dataset_id, proposal, status) values ('P1','techfest',$1,'proposed')`, [JSON.stringify({ title: 'Discuss earlier instalment', type: 'Collection', deal_id: 'D001', owner_id: 'head-1', due_date: '2026-12-01', priority: 'High' })]);
  assert.equal((await snap()).tasks.length, n);
  await mutate(db, 'ai.confirm', { action_id: 'P1' });
  const s = await snap();
  assert.equal(s.tasks.length, n + 1);
  const made = s.tasks.find(t => t.title === 'Discuss earlier instalment')!;
  assert.equal(made.org_id, 'O001');
  assert.ok(actionQueue(s, 'head-1').some(x => x.taskId === made.id), 'confirmed task shows in Today');
  await assert.rejects(mutate(db, 'ai.confirm', { action_id: 'P1' }), /already/);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { historicalView, importNotes, collections } from '../lib/historical.ts';
import { openDb, initDb, loadSnapshot } from '../lib/db.ts';
import { totals } from '../lib/metrics.ts';
import { runTool, declarations } from '../lib/ai/tools.ts';

test('historical import deduplicates exact retries only', () => {
  const by = Object.fromEntries(importNotes.map(n => [n.table, n]));
  assert.deepEqual([by.interactions.removed, by.qualifications.removed, by.opportunity_history.removed], [3, 1, 2]);
  assert.ok(importNotes.every(n => n.conflicts === 0));
});

test('historical totals: values reported, never cash received', () => {
  const v = historicalView();
  assert.equal(v.funnel[0].count, 180);
  assert.deepEqual([v.confirmedPartnerships, v.cash.count, v.cash.value, v.inKind.count, v.inKind.value], [24, 20, 2000000, 4, 240000]);
  assert.equal(v.cashReceived, null);
  assert.equal(v.campaigns.length, 6);
});

test('an earlier date does not leak later outcomes', () => {
  assert.ok(historicalView('2025-02-15').confirmedPartnerships < 24);
  assert.ok(collections('2025-02-15').interactions.every(i => i.occurred_at.slice(0, 10) <= '2025-02-15'));
});

test('copilot tools: historical is read-only; live tools compute and never write tasks', async () => {
  assert.ok(!declarations('campusfest').some(d => d.name === 'propose_task'));
  const db = await initDb(await openDb('', 'memory'));
  const ctx = { db, dataset: 'techfest' as const, filters: {}, conversationId: 'c', proposals: [] as any[] };
  const split = [{ amount: 500000, due_date: '2026-12-15' }, { amount: 500000, due_date: '2027-01-20' }];
  const sim = await runTool(ctx, 'simulate_schedule', { deal_id: 'D001', installments: split });
  assert.deepEqual([sim.saved, sim.change], [false, -500000]);
  assert.match((await runTool(ctx, 'get_sponsor', { name: 'Nimbus Forge' })).receipts_note, /No receipt/);
  const q = await runTool(ctx, 'query_records', { collection: 'deals', where: [{ field: 'stage', op: 'eq', value: 'signed' }], sum_field: 'signed_cash' });
  assert.deepEqual([q.count, q.sum_signed_cash], [26, 12600000]);
  const unsigned = await runTool(ctx, 'query_records', { collection: 'signatures', where: [{ field: 'signed', op: 'eq', value: 'false' }], distinct_field: 'sponsor' });
  const waiting = totals(await loadSnapshot(db.q)).awaitingSignature;
  assert.deepEqual([waiting.length, unsigned.count, unsigned.distinct_sponsor], [10, waiting.reduce((n, d) => n + d.pendingParties.length, 0), 10]);
  const listed = (await runTool(ctx, 'get_overview', {})).awaiting_signature;
  assert.deepEqual([listed.deals.length, listed.total_missing_signatures], [10, unsigned.count]);
  assert.match((await runTool(ctx, 'query_records', { collection: 'deals', where: [{ field: 'nope', op: 'eq', value: '1' }] })).error, /Unknown field/);
  for (const tool of ['get_overview', 'get_diagnosis', 'get_recent_changes', 'get_action_queue']) assert.ok(!(await runTool(ctx, tool, {})).error, tool);
  const count = async () => (await db.q('select count(*)::int as n from tasks'))[0].n;
  const n = await count();
  await runTool(ctx, 'propose_task', { title: 'Discuss instalment', deal_id: 'D001', owner_id: 'head-1', due_date: '2026-12-01', reason: 'move ₹5L (500000 rupees) earlier' });
  assert.equal(ctx.proposals[0].reason, 'move ₹5L earlier');
  assert.equal(await count(), n);
  assert.equal(ctx.proposals.length, 1);
  await db.close();
});

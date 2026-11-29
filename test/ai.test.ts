// The Gemini loop with the network stubbed: tool round-trip, signature echo, preview-only proposals, honest errors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, initDb } from '../lib/db.ts';
import { chat, AiUnavailable } from '../lib/ai/gemini.ts';

const context = { asOf: '2026-11-29', opening: '2027-01-03', filters: '{}' };

test('without a key the analyst says so instead of inventing an answer', async () => {
  delete process.env.GEMINI_API_KEY;
  const db = await initDb(await openDb('', 'memory'));
  await assert.rejects(chat({ db, dataset: 'techfest', filters: {}, conversationId: 'c', proposals: [] }, [{ role: 'user', text: 'hi' }], context), AiUnavailable);
  await db.close();
});

test('tool calls run against live records and model parts are returned verbatim', async () => {
  process.env.GEMINI_API_KEY = 'test-placeholder';
  const db = await initDb(await openDb('', 'memory'));
  const first = { role: 'model', parts: [{ functionCall: { id: 'f1', name: 'propose_task', args: { title: 'Discuss earlier instalment', deal_id: 'D001', owner_id: 'head-1', due_date: '2026-12-01', reason: 'split schedule' } }, thoughtSignature: 'sig' }] };
  const replies = [first, { role: 'model', parts: [{ text: 'Preview ready. Press Confirm.' }] }];
  const sent: any[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (_url: any, init: any) => { sent.push(JSON.parse(init.body)); return new Response(JSON.stringify({ candidates: [{ content: replies.shift() }] })); }) as typeof fetch;
  try {
    const before = (await db.q('select count(*)::int as n from tasks'))[0].n;
    const r = await chat({ db, dataset: 'techfest', filters: {}, conversationId: 'c', proposals: [] }, [{ role: 'user', text: 'What should we do?' }], context);
    assert.equal(r.proposals.length, 1);
    assert.equal((await db.q('select count(*)::int as n from tasks'))[0].n, before);
    assert.deepEqual(sent[1].contents.at(-2), first);
    assert.equal(sent[1].contents.at(-1).parts[0].functionResponse.id, 'f1');
  } finally {
    globalThis.fetch = real;
    delete process.env.GEMINI_API_KEY;
    await db.close();
  }
});

test('a busy model falls back to the backup model', async () => {
  process.env.GEMINI_API_KEY = 'test-placeholder';
  delete process.env.GEMINI_MODEL;
  const db = await initDb(await openDb('', 'memory'));
  const urls: string[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (url: any) => { urls.push(String(url)); return urls.length === 1 ? new Response('{}', { status: 503 }) : new Response(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: 'Done.' }] } }] })); }) as typeof fetch;
  try {
    const r = await chat({ db, dataset: 'techfest', filters: {}, conversationId: 'c', proposals: [] }, [{ role: 'user', text: 'hi' }], context);
    assert.equal(r.model, 'gemini-3.1-flash-lite');
    assert.equal(urls.length, 2);
  } finally {
    globalThis.fetch = real;
    delete process.env.GEMINI_API_KEY;
    await db.close();
  }
});

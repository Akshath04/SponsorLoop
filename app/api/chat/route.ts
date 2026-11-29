import { randomUUID } from 'node:crypto';
import { getDb, insert, loadSnapshot } from '../../../lib/db.ts';
import { chat, AiUnavailable, type ChatTurn } from '../../../lib/ai/gemini.ts';
import { clampDate, EVENT_OPENS } from '../../../lib/historical.ts';
import { crossSite, limited } from '../../../lib/http.ts';

export const maxDuration = 60;

export async function POST(req: Request) {
  if (crossSite(req)) return Response.json({ error: 'Cross-site request refused.' }, { status: 403 });
  if (limited(req))return Response.json({ error: 'Too many questions in a minute. Please wait.' }, { status: 429 });
  try {
    const body = await req.json();
    const dataset = body.dataset === 'campusfest' ? ('campusfest' as const) : ('techfest' as const);
    const turns: ChatTurn[] = (Array.isArray(body.messages) ? body.messages : []).slice(-12)
      .map((m: any) => ({ role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const), text: String(m.text ?? '').slice(0, 4000) }))
      .filter((m: ChatTurn) => m.text);
    if (!turns.length || turns.at(-1)!.role !== 'user') return Response.json({ error: 'Ask a question first.' }, { status: 400 });
    const conversationId = /^[\w-]{1,60}$/.test(body.conversationId ?? '') ? body.conversationId : randomUUID();
    const filters = Object.fromEntries(['from', 'to', 'lane', 'initiative', 'owner', 'stage', 'support', 'scenario']
      .filter(k => typeof body.filters?.[k] === 'string' && body.filters[k]).map(k => [k, String(body.filters[k]).slice(0, 40)]));
    const db = await getDb();
    const s = dataset === 'techfest' ? await loadSnapshot(db.q) : null;
    const asOf = s ? s.dataset.as_of : clampDate(body.asOf);
    const result = await chat({ db, dataset, filters, asOf, conversationId, proposals: [] }, turns,
      { asOf, opening: s?.dataset.festival_opening ?? EVENT_OPENS, viewing: String(body.viewing ?? '').slice(0, 120), filters: JSON.stringify(filters) });
    await insert(db.q, 'ai_messages', [turns.at(-1)!, { role: 'assistant', text: result.text }].map((m, i) => ({
      id: randomUUID(), dataset_id: dataset, conversation_id: conversationId, role: m.role, content: m.text, created_at: new Date(Date.now() + i).toISOString() })));
    return Response.json({ ...result, conversationId });
  } catch (e) {
    if (e instanceof AiUnavailable) return Response.json({ error: e.message }, { status: 503 });
    console.error(e);
    return Response.json({ error: 'The analyst could not answer. No data was changed.' }, { status: 500 });
  }
}

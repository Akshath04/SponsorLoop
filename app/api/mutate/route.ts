import { getDb, resetScenario } from '../../../lib/db.ts';
import { mutate, UserError } from '../../../lib/actions.ts';
import { crossSite } from '../../../lib/http.ts';

export async function POST(req: Request) {
  // Same-origin JSON only. This public demo has no user accounts (see README).
  if (crossSite(req)) return Response.json({ error: 'Cross-site request refused.' }, { status: 403 });
  if (!req.headers.get('content-type')?.startsWith('application/json')) return Response.json({ error: 'JSON required.' }, { status: 415 });
  try {
    const { action, payload, actor } = await req.json();
    const db = await getDb();
    if (action === 'scenario.reset') {
      await resetScenario(db);
      return Response.json({ summary: 'Simulated scenario restored to its initial state.' });
    }
    return Response.json(await mutate(db, String(action), payload, actor || 'Team member'));
  } catch (e) {
    if (e instanceof UserError || e instanceof SyntaxError) return Response.json({ error: e.message }, { status: 400 });
    console.error(e);
    return Response.json({ error: 'The change was not saved because of a server error.' }, { status: 500 });
  }
}

import { getDb, loadSnapshot } from '../../../lib/db.ts';
import { historicalView, collections } from '../../../lib/historical.ts';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  try {
    if (p.get('dataset') === 'campusfest') {
      const asOf = p.get('asOf') ?? undefined;
      const { qualification_history, opportunity_history, ...data } = collections(asOf);
      return Response.json({ view: historicalView(asOf), data });
    }
    const db = await getDb();
    return Response.json(await loadSnapshot(db.q));
  } catch (e) {
    console.error(e);
    return Response.json({ error: e instanceof Error && e.message.startsWith('DATABASE_URL') ? e.message : 'Could not load data from the database.' }, { status: 500 });
  }
}

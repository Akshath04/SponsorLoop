import { research, AiUnavailable } from '../../../lib/ai/gemini.ts';
import { crossSite, limited } from '../../../lib/http.ts';

export const maxDuration = 60;

export async function POST(req: Request) {
  if (crossSite(req)) return Response.json({ error: 'Cross-site request refused.' }, { status: 403 });
  if (limited(req)) return Response.json({ error: 'Too many requests in a minute. Please wait.' }, { status: 429 });
  try {
    const { company, angle } = await req.json();
    const name = String(company ?? '').trim().slice(0, 100);
    if (!name) return Response.json({ error: 'Enter a company name.' }, { status: 400 });
    return Response.json(await research(name, String(angle ?? '').slice(0, 300)));
  } catch (e) {
    if (e instanceof AiUnavailable) return Response.json({ error: e.message }, { status: 503 });
    console.error(e);
    return Response.json({ error: 'Research failed.' }, { status: 500 });
  }
}

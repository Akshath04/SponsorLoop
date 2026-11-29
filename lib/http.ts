export function crossSite(req: Request) {
  const origin = req.headers.get('origin');
  return !!origin && new URL(origin).host !== req.headers.get('host');
}

// ponytail: per-instance in-memory limiter protecting the free-tier quota; use a shared store if abused.
const hits = new Map<string, number[]>();
export function limited(req: Request, perMinute = 12) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0] ?? 'local';
  const now = Date.now(), list = (hits.get(ip) ?? []).filter(t => now - t < 60_000);
  list.push(now);
  hits.set(ip, list);
  return list.length > perMinute;
}

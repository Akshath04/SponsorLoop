// Postgres in both environments: Supabase when DATABASE_URL is set, embedded PGlite on disk otherwise.
import { readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildScenario, DATASET_ID } from './seed.ts';
import type { Snapshot } from './types.ts';

export type Q = (sql: string, params?: any[]) => Promise<any[]>;
export type Db = { q: Q; tx: <T>(fn: (q: Q) => Promise<T>) => Promise<T>; exec: (sql: string) => Promise<void>; close: () => Promise<void> };

// Insert order satisfies foreign keys.
export const TABLES = ['owners', 'lanes', 'initiatives', 'organizations', 'contacts', 'interactions', 'deals', 'proposals', 'blockers', 'signatures', 'invoices', 'installments', 'receipts', 'deliverables', 'tasks', 'decisions', 'expenses', 'targets', 'audit_events'] as const;
const EXTRA = ['ai_actions', 'ai_messages'];

export async function openDb(url = process.env.DATABASE_URL, dir?: string): Promise<Db> {
  if (url) {
    const { default: postgres } = await import('postgres');
    // prepare:false is required by Supabase's transaction pooler.
    const sql = postgres(url, { prepare: false, max: 3, idle_timeout: 20, onnotice: () => {} });
    const wrap = (c: any): Q => async (text, params = []) => [...(await c.unsafe(text, params))];
    return {
      q: wrap(sql), tx: fn => sql.begin(c => fn(wrap(c))) as any,
      exec: async s => { await sql.unsafe(s); }, close: () => sql.end(),
    };
  }
  if (process.env.VERCEL) throw new Error('DATABASE_URL is not set. A hosted deployment needs a Postgres database (see README).');
  const { PGlite } = await import('@electric-sql/pglite');
  if (!dir) { dir = join(process.cwd(), '.data', 'pglite'); mkdirSync(dir, { recursive: true }); }
  const pg = new PGlite(dir === 'memory' ? undefined : dir);
  const wrap = (c: any): Q => async (text, params = []) => (await c.query(text, params)).rows;
  return {
    q: wrap(pg), tx: fn => pg.transaction(t => fn(wrap(t))) as any,
    exec: async s => { await pg.exec(s); }, close: () => pg.close(),
  };
}

export async function insert(q: Q, table: string, rows: Record<string, any>[]) {
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200);
    const cols = Object.keys(chunk[0]);
    const params: any[] = [];
    const values = chunk.map(r => `(${cols.map(c => { params.push(r[c] ?? null); return `$${params.length}`; }).join(',')})`);
    await q(`insert into ${table} (${cols.map(c => `"${c}"`).join(',')}) values ${values.join(',')}`, params);
  }
}

/** Repeatable: wipes the simulated scenario and rewrites it. The historical dataset is a read-only file and is never touched. */
export async function resetScenario(db: Db) {
  const s = buildScenario();
  await db.tx(async q => {
    await q('select pg_advisory_xact_lock(7101)');
    await q(`truncate datasets, ${[...TABLES, ...EXTRA].join(', ')}`);
    await insert(q, 'datasets', [s.dataset]);
    for (const t of TABLES) if (s[t].length) await insert(q, t, s[t] as any[]);
  });
}

export async function initDb(db: Db) {
  const [{ ok }] = await db.q(`select to_regclass('public.datasets') is not null as ok`);
  if (!ok) await db.exec(readFileSync(join(process.cwd(), 'lib', 'schema.sql'), 'utf8'));
  const [{ n }] = await db.q('select count(*)::int as n from datasets');
  if (!n) await resetScenario(db);
  return db;
}

const g = globalThis as { __db?: Promise<Db> };
export function getDb() {
  g.__db ??= openDb().then(initDb).catch(e => { g.__db = undefined; throw e; });
  return g.__db;
}

/** One round trip. Postgres renders dates as YYYY-MM-DD and timestamps as ISO strings inside JSON. */
export async function loadSnapshot(q: Q, datasetId = DATASET_ID): Promise<Snapshot> {
  const part = (t: string) => `'${t}', (select coalesce(json_agg(x order by ${t === 'audit_events' ? 'x.at desc, x.id desc' : 'x.id'}), '[]'::json) from ${t} x)`;
  const [row] = await q(`select json_build_object('dataset', (select row_to_json(d) from datasets d where d.id = $1), ${TABLES.map(part).join(', ')}) as s`, [datasetId]);
  const s = typeof row.s === 'string' ? JSON.parse(row.s) : row.s;
  if (!s.dataset) throw new Error(`Unknown dataset ${datasetId}`);
  // The postgres driver stores our pre-stringified jsonb as a JSON string (PGlite does not), so hosted rows need parsing.
  for (const e of s.audit_events) for (const k of ['before', 'after', 'impact']) if (typeof e[k] === 'string') e[k] = JSON.parse(e[k]);
  return s;
}

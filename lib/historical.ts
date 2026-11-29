// CampusFest (supplied RISA dataset): read-only, computed from the untouched import. Nothing here can write.
import raw from '../data/risa-raw.json' with { type: 'json' };
import { addDays, pct } from './format.ts';
import { groupBy } from './metrics.ts';

type Row = Record<string, any>;
const T = (raw as any).tables as Record<string, Row[]>;
export const provenance = (raw as any).provenance as { source_file: string; sha256: string; note: string };

const KEYS: Record<string, string> = { brands: 'brand_id', contacts: 'contact_id', campaigns: 'sponsor_campaign_id', interactions: 'interaction_id', qualifications: 'history_id', opportunities: 'opportunity_id', opportunity_history: 'history_id', activations: 'activation_id' };
export const importNotes: { table: string; rows: number; unique: number; removed: number; conflicts: number }[] = [];
const D: Record<string, Row[]> = {};
for (const [name, key] of Object.entries(KEYS)) {
  const seen = new Map<string, string>(); let conflicts = 0;
  D[name] = T[name].filter(r => {
    const body = JSON.stringify(r), prev = seen.get(r[key]);
    if (prev === undefined) { seen.set(r[key], body); return true; }
    if (prev !== body) conflicts++; // same ID with a different payload would be ambiguous; reported, first kept
    return false;
  });
  importNotes.push({ table: name, rows: T[name].length, unique: D[name].length, removed: T[name].length - D[name].length, conflicts });
}

export const HISTORY_START = String(T.event[0].history_start).slice(0, 10);
export const HISTORY_END = String(T.event[0].history_end).slice(0, 10);
export const EVENT_OPENS = String(T.event[0].event_starts_at).slice(0, 10);
export const MAPPING_NOTES = [
  'All timestamps carry +05:30; a selected date means the end of that day in India. Later records are excluded.',
  'Histories are full-state versions: the latest version on or before the date is used per brand or opportunity.',
  'Conversation = a brand with a reply or a held meeting. Outreach, delivery, inbound form submissions and introductions alone do not count.',
  'Proposal = a brand with at least one opportunity version at stage "proposal_sent". Opportunities that jumped past that stage are listed as unmatched.',
  '"partner_confirmed" is shown as Partner confirmed. The dataset does not establish a signed MoU.',
  'confirmed_value_inr is a reported partnership value. It is not proof of bank receipt: receipt data is unavailable.',
  'The dataset has no invoices, instalments, payment dates, tasks or acquisition spend.',
];

export function clampDate(d?: string) {
  return !d || !/^\d{4}-\d{2}-\d{2}$/.test(d) || d > HISTORY_END ? HISTORY_END : d < HISTORY_START ? HISTORY_START : d;
}

const upTo = (rows: Row[], field: string, asOf: string) => rows.filter(r => String(r[field]).slice(0, 10) <= asOf);
const latest = (rows: Row[], key: string) => {
  const m = new Map<string, Row>();
  for (const r of rows) { const p = m.get(r[key]); if (!p || r.effective_at > p.effective_at || (r.effective_at === p.effective_at && r.history_id > p.history_id)) m.set(r[key], r); }
  return m;
};

/** Every collection as it stood at the end of the selected day. */
export function collections(asOfInput?: string): Record<string, Row[]> {
  const asOf = clampDate(asOfInput);
  const interactions = upTo(D.interactions, 'occurred_at', asOf);
  const qualHist = upTo(D.qualifications, 'effective_at', asOf), oppHist = upTo(D.opportunity_history, 'effective_at', asOf);
  const q = latest(qualHist, 'brand_id'), o = latest(oppHist, 'opportunity_id');
  const opportunities: Row[] = upTo(D.opportunities, 'created_at', asOf).map((x): Row => {
    const v = o.get(x.opportunity_id);
    return { ...x, stage: v?.stage ?? 'unknown', proposed_value_inr: v?.proposed_value_inr ?? null, confirmed_value_inr: v?.confirmed_value_inr ?? 0, current_owner: v?.owner_name ?? null, stage_as_of: v?.effective_at ?? null };
  });
  const byBrandI = groupBy(interactions, r => r.brand_id), byBrandO = groupBy(opportunities, r => r.brand_id), contacts = upTo(D.contacts, 'created_at', asOf);
  const brands = upTo(D.brands, 'created_at', asOf).map(b => {
    const ints = byBrandI.get(b.brand_id) ?? [], opps = byBrandO.get(b.brand_id) ?? [], v = q.get(b.brand_id);
    return {
      ...b, qualification_status: v?.qualification_status ?? 'unknown', qualification_reason: v?.reason ?? '', source_campaign: v?.source_campaign_name ?? null,
      outreach_attempts: ints.filter(i => i.event_type === 'outreach_sent').length, replies: ints.filter(i => i.event_type === 'replied').length,
      positive_replies: ints.filter(i => i.event_type === 'replied' && i.outcome === 'positive').length, meetings_held: ints.filter(i => i.event_type === 'meeting_held').length,
      last_interaction_at: ints.map(i => i.occurred_at).sort().at(-1) ?? null,
      opportunity_stage: opps.map(x => x.stage).join(', ') || null, support_type: opps.map(x => x.support_type).join(', ') || null,
      proposed_value_inr: opps.reduce((a, x) => a + (x.proposed_value_inr ?? 0), 0), confirmed_value_inr: opps.reduce((a, x) => a + (x.confirmed_value_inr ?? 0), 0),
    };
  });
  return { brands, contacts, campaigns: upTo(D.campaigns, 'created_at', asOf), interactions, qualification_history: qualHist, opportunities, opportunity_history: oppHist, activations: upTo(D.activations, 'linked_at', asOf), targets: upTo(T.targets, 'effective_at', asOf) };
}

export function historicalView(asOfInput?: string) {
  const asOf = clampDate(asOfInput);
  const c = collections(asOf);
  const convo = new Set(c.interactions.filter(i => i.event_type === 'replied' || i.event_type === 'meeting_held').map(i => i.brand_id));
  const proposed = new Set(c.opportunity_history.filter(h => h.stage === 'proposal_sent').map(h => h.brand_id));
  const confirmed = c.opportunities.filter(o => o.stage === 'partner_confirmed');
  const confirmedBrands = new Set(confirmed.map(o => o.brand_id));
  const s1 = c.brands.map(b => b.brand_id), s2 = s1.filter(i => convo.has(i)), s3 = s2.filter(i => proposed.has(i)), s4 = s3.filter(i => confirmedBrands.has(i));
  const stage = (label: string, ids: string[], prev: number | null, anyCount: number) => ({ label, count: ids.length, brandIds: ids, previous: prev, conversion: prev ? pct(ids.length, prev) : null, anyPath: anyCount });
  const funnel = [stage('Brands (prospects)', s1, null, s1.length), stage('Conversations', s2, s1.length, convo.size), stage('Proposal sent', s3, s2.length, proposed.size), stage('Partner confirmed (MoU not established)', s4, s3.length, confirmedBrands.size)];
  const value = (type: string) => confirmed.filter(o => o.support_type === type);
  const total = (xs: Row[]) => xs.reduce((a, o) => a + (o.confirmed_value_inr ?? 0), 0);
  const qualified = c.brands.filter(b => b.qualification_status === 'qualified').length;
  const target = c.targets.at(-1) ?? null;

  const campaigns = c.campaigns.map(k => {
    const ints = c.interactions.filter(i => i.sponsor_campaign_id === k.sponsor_campaign_id);
    const uniq = (f: (i: Row) => boolean) => new Set(ints.filter(f).map(i => i.brand_id)).size;
    const opps = c.opportunities.filter(o => o.sponsor_campaign_id === k.sponsor_campaign_id);
    const conf = opps.filter(o => o.stage === 'partner_confirmed');
    const touched = uniq(() => true), replied = uniq(i => i.event_type === 'replied');
    return {
      id: k.sponsor_campaign_id, name: k.campaign_name, channel: k.channel, objective: k.objective, audience: k.audience, owner: k.owner_name,
      brandsTouched: touched, outreachAttempts: ints.filter(i => i.event_type === 'outreach_sent').length, brandsReplied: replied, replyRate: pct(replied, touched),
      brandsMet: uniq(i => i.event_type === 'meeting_held'), qualifiedBrands: c.brands.filter(b => b.qualification_status === 'qualified' && b.source_campaign === k.campaign_name).length,
      opportunities: opps.length, proposalBrands: new Set(c.opportunity_history.filter(h => h.stage === 'proposal_sent' && opps.some(o => o.opportunity_id === h.opportunity_id)).map(h => h.brand_id)).size,
      confirmed: conf.length, confirmedCash: total(conf.filter(o => o.support_type === 'cash')), confirmedInKind: total(conf.filter(o => o.support_type === 'in_kind')),
    };
  });
  const trend: { date: string; conversations: number; confirmed: number; reportedCash: number }[] = [];
  for (let d = addDays(HISTORY_START, 7); ; d = addDays(d, 7)) {
    const date = d > asOf ? asOf : d;
    const opps = [...latest(upTo(D.opportunity_history, 'effective_at', date), 'opportunity_id').values()].filter(x => x.stage === 'partner_confirmed');
    const cashIds = new Set(D.opportunities.filter(o => o.support_type === 'cash').map(o => o.opportunity_id));
    trend.push({ date, conversations: new Set(upTo(D.interactions, 'occurred_at', date).filter(i => i.event_type === 'replied' || i.event_type === 'meeting_held').map(i => i.brand_id)).size, confirmed: opps.length, reportedCash: opps.filter(o => cashIds.has(o.opportunity_id)).reduce((a, o) => a + (o.confirmed_value_inr ?? 0), 0) });
    if (date === asOf) break;
  }
  return {
    asOf, eventOpens: EVENT_OPENS, funnel,
    unmatched: [...proposed].filter(i => !convo.has(i)).length + [...confirmedBrands].filter(i => !proposed.has(i)).length,
    confirmedPartnerships: confirmed.length,
    cash: { count: value('cash').length, value: total(value('cash')) }, inKind: { count: value('in_kind').length, value: total(value('in_kind')) },
    cashReceived: null as null, cashReceivedNote: 'Receipt data unavailable. This dataset records reported partnership values, not bank receipts.',
    mouNote: 'MoU signature not established by this dataset.',
    qualified, target, campaigns, trend, importNotes, mappingNotes: MAPPING_NOTES, provenance,
  };
}

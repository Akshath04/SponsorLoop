// The copilot's only view of the data. Each tool calls the same calculation layer as the dashboard.
import { randomUUID } from 'node:crypto';
import { insert, loadSnapshot, type Db } from '../db.ts';
import * as m from '../metrics.ts';
import { collections, historicalView } from '../historical.ts';
import { TASK_TYPES } from '../actions-shared.ts';
import { addDays, istDate, PARTIES, PARTY_LABEL } from '../format.ts';
import type { Snapshot } from '../types.ts';

type Row = Record<string, any>;
export type ToolContext = { db: Db; dataset: 'techfest' | 'campusfest'; filters: m.Filters; asOf?: string; conversationId: string; proposals: Row[] };

const link = (kind: 'org' | 'brand', id: string, label: string) => `[${label}](#${kind}:${id})`;

function liveCollections(s: Snapshot): Record<string, Row[]> {
  const states = m.dealStates(s);
  const own = new Map(s.owners.map(o => [o.id, o.name])), org = new Map(s.organizations.map(o => [o.id, o])), lane = new Map(s.lanes.map(l => [l.id, l.name]));
  const orgOfDeal = new Map(states.map(d => [d.deal.id, d.org]));
  const ref = (orgId: string | null | undefined) => (orgId ? { org_id: orgId, sponsor: org.get(orgId)!.alias, record: link('org', orgId, org.get(orgId)!.alias) } : {});
  const byDeal = (dealId: string) => ref(orgOfDeal.get(dealId)?.id);
  const verified = new Set(s.contacts.filter(c => c.verification === 'verified').map(c => c.org_id));
  const ints = m.groupBy(s.interactions, i => i.org_id);
  // Verbal agreements have no signature rows yet, so every awaiting deal gets all five; elsewhere only real signatures count.
  const signatureRows = () => {
    const waiting = m.totals(s).awaitingSignature, ids = new Set(waiting.map(d => d.deal.id));
    return [...s.signatures.filter(r => r.signed_at && !ids.has(r.deal_id)),
      ...waiting.flatMap(d => PARTIES.map(party => s.signatures.find(r => r.deal_id === d.deal.id && r.party === party) ?? { deal_id: d.deal.id, party, signed_at: null }))];
  };
  return {
    organizations: s.organizations.map(o => {
      const l = ints.get(o.id) ?? [], d = states.filter(x => x.deal.org_id === o.id);
      return { ...o, ...ref(o.id), lane: lane.get(o.lane_id), owner: own.get(o.owner_id), stage: d.map(x => x.stage).join(', ') || (l.length ? 'contacted' : 'not contacted'), has_verified_contact: verified.has(o.id),
        outreach_attempts: l.filter(i => i.type === 'outreach' || i.type === 'reminder').length, has_replied: l.some(i => i.type === 'reply' || i.type === 'inbound' || i.meaningful), contacted: l.some(i => i.type !== 'note'), last_interaction: l.map(i => i.occurred_at).sort().at(-1) ?? null, needs_response: l.some(i => i.needs_response) };
    }),
    deals: states.map(d => ({ deal_id: d.deal.id, ...ref(d.deal.org_id), title: d.deal.title, lane_id: d.org.lane_id, initiative_id: d.deal.initiative_id, owner_id: d.deal.owner_id, owner: own.get(d.deal.owner_id), stage: d.stage, estimated_value: d.deal.estimated_value, signed_cash: d.signedCash, in_kind: d.inKind, received: d.received, outstanding: d.outstanding, projection_by_opening: d.projection, after_opening: d.afterOpening, overdue_amount: d.overdueAmount, signed_on: d.signedAt, invoiced: d.invoiced, payment_terms: d.deal.payment_terms, previous_value: d.deal.previous_value, approver: d.deal.approver, next_decision_date: d.deal.next_decision_date, pending_signatures: d.signed ? '' : d.pendingParties.map(p => PARTY_LABEL[p]).join(', '), open_questions: d.openBlockers.length, flags: d.flags.join(', ') })),
    installments: states.flatMap(d => d.schedule.map(i => ({ deal_id: d.deal.id, ...byDeal(d.deal.id), seq: i.seq, amount: i.amount, due_date: i.due_date, paid: i.paid, unpaid: i.unpaid, overdue: i.overdue, due_before_opening: i.beforeOpening, invoiced: i.invoiced }))),
    receipts: s.receipts.map(r => ({ ...r, ...byDeal(r.deal_id) })),
    invoices: s.invoices.map(r => ({ ...r, ...byDeal(r.deal_id) })),
    proposals: s.proposals.map(r => ({ ...r, ...byDeal(r.deal_id) })),
    signatures: signatureRows().map(r => ({ ...r, party: PARTY_LABEL[r.party], signed: !!r.signed_at, ...byDeal(r.deal_id) })),
    approval_questions: s.blockers.map(r => ({ ...r, resolved: !!r.resolved_at, ...byDeal(r.deal_id) })),
    interactions: s.interactions.map(r => ({ ...r, date: istDate(r.occurred_at), ...ref(r.org_id) })),
    contacts: s.contacts.map(r => ({ ...r, ...ref(r.org_id) })),
    deliverables: s.deliverables.map(r => ({ ...r, owner: own.get(r.owner_id), ...byDeal(r.deal_id) })),
    tasks: s.tasks.map(r => ({ ...r, owner: own.get(r.owner_id), overdue: r.status !== 'done' && r.due_date < s.dataset.as_of, ...ref(r.org_id) })),
    expenses: s.expenses, owners: s.owners, targets: s.targets, decisions: s.decisions,
    initiatives: s.initiatives,
  };
}

/** Generic filter / group / aggregate so unfamiliar questions are answered by code, not model arithmetic. */
export function runQuery(data: Record<string, Row[]>, a: Row) {
  const rows = Object.hasOwn(data, a.collection) ? data[a.collection] : null;
  if (!rows) return { error: `Unknown collection. Available: ${Object.keys(data).join(', ')}` };
  const fields = Object.keys(rows[0] ?? {});
  const bad = [...(a.where ?? []).map((w: Row) => w.field), a.group_by, a.sum_field, a.distinct_field, a.sort_by].filter(f => f && rows.length && !rows.some(r => f in r));
  if (bad.length) return { error: `Unknown field(s) ${bad.join(', ')}. Fields in ${a.collection}: ${fields.join(', ')}` };
  const test = (r: Row, w: Row) => {
    const v = r[w.field], t = String(w.value ?? ''), s = v == null ? '' : String(v);
    const cmp = typeof v === 'number' ? v - Number(t) : s.localeCompare(t);
    switch (w.op) {
      case 'eq': return s.toLowerCase() === t.toLowerCase();
      case 'neq': return s.toLowerCase() !== t.toLowerCase();
      case 'contains': return s.toLowerCase().includes(t.toLowerCase());
      case 'gt': return s !== '' && cmp > 0; case 'gte': return s !== '' && cmp >= 0;
      case 'lt': return s !== '' && cmp < 0; case 'lte': return s !== '' && cmp <= 0;
      case 'empty': return s === ''; case 'not_empty': return s !== '';
      default: return false;
    }
  };
  let hit = rows.filter(r => (a.where ?? []).every((w: Row) => test(r, w)));
  const agg = (xs: Row[]) => ({
    count: xs.length,
    ...(a.sum_field ? { [`sum_${a.sum_field}`]: xs.reduce((n, r) => n + (Number(r[a.sum_field]) || 0), 0) } : {}),
    ...(a.distinct_field ? { [`distinct_${a.distinct_field}`]: new Set(xs.map(r => r[a.distinct_field])).size } : {}),
  });
  const out: Row = { collection: a.collection, total_in_collection: rows.length, ...agg(hit) };
  if (a.group_by) out.groups = [...m.groupBy(hit, r => String(r[a.group_by] ?? '(blank)'))].map(([k, xs]) => ({ [a.group_by]: k, ...agg(xs) })).sort((x, y) => y.count - x.count).slice(0, 60);
  if (a.sort_by) hit = [...hit].sort((x, y) => (typeof x[a.sort_by] === 'number' ? x[a.sort_by] - y[a.sort_by] : String(x[a.sort_by]).localeCompare(String(y[a.sort_by]))) * (a.descending ? -1 : 1));
  const limit = Math.min(Math.max(Number(a.limit) || 15, 0), 40);
  out.rows = hit.slice(0, limit);
  if (hit.length > limit) out.truncated = `Showing ${limit} of ${hit.length}. count and sums cover all matches.`;
  return out;
}

const S = (description: string) => ({ type: 'STRING', description });
const N = (description: string) => ({ type: 'NUMBER', description });
const obj = (properties: Row, required: string[] = []) => ({ type: 'OBJECT', properties, required });

const querySchema = obj({
  collection: S('Collection name'),
  where: { type: 'ARRAY', items: obj({ field: S('field'), op: { type: 'STRING', enum: ['eq', 'neq', 'contains', 'gt', 'gte', 'lt', 'lte', 'empty', 'not_empty'] }, value: S('value; omit for empty/not_empty') }, ['field', 'op']) },
  group_by: S('field to group by'), sum_field: S('numeric field to total'), distinct_field: S('field to count distinct values of'),
  sort_by: S('field to sort rows by'), descending: { type: 'BOOLEAN' }, limit: N('rows to return, max 40'),
}, ['collection']);

export function declarations(dataset: ToolContext['dataset']) {
  if (dataset === 'campusfest') return [
    { name: 'get_overview', description: 'Funnel, targets, confirmed partnership values, six campaign comparison, weekly trend and data-mapping limits as of the selected date.', parameters: obj({ as_of: S('YYYY-MM-DD, optional') }) },
    { name: 'query_records', description: 'Filter, group, count and sum the historical records. Collections: brands, contacts, campaigns, interactions, qualification_history, opportunities (latest stage per opportunity), opportunity_history, activations, targets. Call with limit 1 to discover field names.', parameters: querySchema },
    { name: 'get_sponsor', description: 'Full history of one brand by name or brand_id.', parameters: obj({ name: S('brand name or id') }, ['name']) },
  ];
  return [
    { name: 'get_overview', description: 'Money totals (proposed, signed, received, contractual projection, gap), every sponsor instalment due after festival opening with its total, every deal awaiting MoU signatures with its missing signatories (use this to say which MoUs lack signatures, and list all of them), funnel and targets, under the dashboard filters unless overridden.', parameters: obj({ scenario: { type: 'STRING', enum: ['base', 'stretch'] }, lane: S('lane id'), initiative: S('initiative id'), owner: S('owner id'), ignore_dashboard_filters: { type: 'BOOLEAN' } }) },
    { name: 'get_diagnosis', description: 'Bottlenecks with record ids, 30-day period comparison, weekly trend, the five initiatives with leading KPI, rule result, ranking factors and capacity.', parameters: obj({}) },
    { name: 'query_records', description: 'Filter, group, count and sum live records. Collections: organizations, deals, installments, receipts, invoices, proposals, signatures (signed=false rows are every missing signature on deals awaiting an MoU, verbal agreements included), approval_questions, interactions, contacts, deliverables, tasks, expenses, owners, targets, decisions, initiatives. Call with limit 1 to discover field names.', parameters: querySchema },
    { name: 'get_sponsor', description: 'Full timeline, deal, payment schedule, receipts, signatures, questions, deliverables, tasks and recorded changes for one sponsor, by name or org id or deal id.', parameters: obj({ name: S('sponsor name, org id or deal id') }, ['name']) },
    { name: 'get_recent_changes', description: 'Audit log of saved edits, newest first, each with before/after values, its exact effect on signed, received and opening-day projection, and the all-team projection total before and after it (quote these totals). Use this for any "what changed / why did it drop" question.', parameters: obj({ limit: N('max 30') }) },
    { name: 'get_action_queue', description: 'Computed operational queue, optionally for one owner id.', parameters: obj({ owner_id: S('owner id') }) },
    { name: 'simulate_schedule', description: 'What-if: effect of a different instalment schedule on one deal. Saves nothing.', parameters: obj({ deal_id: S('deal id'), installments: { type: 'ARRAY', items: obj({ amount: N('rupees'), due_date: S('YYYY-MM-DD') }, ['amount', 'due_date']) } }, ['deal_id', 'installments']) },
    { name: 'propose_task', description: 'Show the user a task preview. This does NOT create the task; the user must press Confirm.', parameters: obj({ title: S('task title'), type: { type: 'STRING', enum: [...TASK_TYPES] }, deal_id: S('deal id if sponsor-related'), org_id: S('org id if no deal'), initiative_id: S('initiative id'), owner_id: S('owner id; default is the deal owner'), due_date: S('YYYY-MM-DD'), priority: { type: 'STRING', enum: ['High', 'Medium', 'Low'] }, description: S('what to do'), reason: S('why, citing the records') }, ['title', 'owner_id', 'due_date', 'reason']) },
  ];
}

export async function runTool(ctx: ToolContext, name: string, a: Row): Promise<any> {
  if (ctx.dataset === 'campusfest') {
    const asOf = a.as_of || ctx.asOf;
    if (name === 'get_overview') {
      const v = historicalView(asOf);
      const { cash, inKind, confirmedPartnerships, funnel, provenance, ...rest } = v;
      // Self-describing names: a model once read the all-partnership count as the cash count.
      return {
        ...rest, funnel: funnel.map(({ brandIds, ...f }) => f),
        confirmed_cash_partnerships: { number_of_cash_partnerships: cash.count, reported_value_inr: cash.value },
        confirmed_in_kind_partnerships: { number_of_in_kind_partnerships: inKind.count, reported_value_inr: inKind.value },
        all_confirmed_partnerships_cash_and_in_kind_combined: confirmedPartnerships,
        combined_cash_and_in_kind_reported_value_inr: cash.value + inKind.value,
      };
    }
    const data = collections(asOf);
    data.brands = data.brands.map(b => ({ ...b, record: link('brand', b.brand_id, b.brand_name) }));
    if (name === 'query_records') return runQuery(data, a);
    if (name === 'get_sponsor') {
      const k = String(a.name).toLowerCase();
      const found = data.brands.filter(b => b.brand_id.toLowerCase() === k || b.brand_name.toLowerCase().includes(k));
      if (found.length !== 1) return { matches: found.slice(0, 10).map(b => ({ brand_id: b.brand_id, name: b.brand_name })), note: found.length ? 'Several matches; ask which one or use the id.' : 'No brand found.' };
      const id = found[0].brand_id, mine = (c: string) => data[c].filter(r => r.brand_id === id);
      return { brand: found[0], contacts: mine('contacts'), interactions: mine('interactions').sort((x, y) => x.occurred_at.localeCompare(y.occurred_at)).slice(-30), qualification_history: mine('qualification_history'), opportunities: mine('opportunities'), opportunity_history: mine('opportunity_history'), unavailable: ['bank receipts', 'MoU signature'] };
    }
    return { error: 'That tool is not available for the read-only historical dataset.' };
  }

  const s = await loadSnapshot(ctx.db.q);
  const data = () => liveCollections(s);
  const orgName = (id: string) => s.organizations.find(o => o.id === id)!.alias;
  const withLinks = (ids: string[]) => [...new Set(ids)].slice(0, 15).map(id => link('org', id, orgName(id)));
  switch (name) {
    case 'get_overview': {
      const f: m.Filters = { ...(a.ignore_dashboard_filters ? {} : ctx.filters), ...Object.fromEntries(['scenario', 'lane', 'initiative', 'owner'].filter(k => a[k]).map(k => [k, a[k]])) };
      const { awaitingSignature, overdueDeals, atRiskDeals, ...t } = m.totals(s, f);
      const fn = m.funnel(s, f);
      const late = m.scope(s, f).deals.filter(d => d.active).flatMap(d => d.schedule.filter(i => !i.beforeOpening && i.unpaid > 0).map(i => ({ record: link('org', d.org.id, d.org.alias), deal_id: d.deal.id, unpaid: i.unpaid, due_date: i.due_date })));
      return { as_of: s.dataset.as_of, festival_opening: s.dataset.festival_opening, data_status: 'SIMULATED scenario', filters_applied: f, totals: t,
        signed_cash_due_after_opening: { total_unpaid: late.reduce((n, x) => n + x.unpaid, 0), instalments: late }, // Complete, one row per deal: paged signature rows once made the model name only 4 of 10 sponsors.
        awaiting_signature: { number_of_deals: awaitingSignature.length, total_missing_signatures: awaitingSignature.reduce((n, d) => n + d.pendingParties.length, 0), deals: awaitingSignature.map(d => ({ record: link('org', d.org.id, d.org.alias), deal_id: d.deal.id, stage: d.stage, missing: d.pendingParties.map(p => PARTY_LABEL[p]).join(', ') })) }, overdue: overdueDeals.map(d => ({ record: link('org', d.org.id, d.org.alias), deal_id: d.deal.id, overdue: d.overdueAmount })), funnel: fn.stages.map(({ orgIds, ...x }) => x), organisations_contacted: fn.contacted,
        lanes: s.lanes, owners: s.owners.filter(o => o.role !== 'coordinator'), initiatives: s.initiatives.map(i => ({ id: i.id, name: i.name })),
        definitions: { projection: 'actual receipts + unpaid signed instalments due on or before festival opening. Contractual, not guaranteed.', gap: 'scenario cash target minus projection', receiptGap: 'target minus actually received', projectionExFlagged: 'projection without overdue or not-yet-invoiced amounts', targets: 'base anchors are recalled history; intermediate stages and stretch are assumptions' } };
    }
    case 'get_diagnosis': {
      const i = m.initiativeSummaries(s);
      return { bottlenecks: m.bottlenecks(s, ctx.filters).map(b => ({ key: b.key, title: b.title, detail: b.detail, value: b.value, value_label: b.valueLabel, records: withLinks(b.orgIds), total_records: b.orgIds.length })), period_comparison: m.periodComparison(s, ctx.filters), weekly_trend: m.trend(s, ctx.filters).slice(-8), phase: i.phase, capacity: i.capacity, capacity_warnings: i.warnings,
        initiatives_ranked: i.ranked.map(r => ({ id: r.ini.id, name: r.ini.name, current_decision: r.ini.decision, planned_incremental_signed: r.ini.planned_signed, planned_incremental_opening_cash: r.ini.planned_cash, planned_note: 'scenario estimate, not measured lift', tagged_signed_pipeline: r.signed, upgrade_over_previous: r.upgrade, received: r.received, projection: r.projection, leading_kpi: r.ini.kpi_label, kpi_value: r.kpi.value, kpi_unit: r.kpi.unit, cohort: `${r.kpi.cohort}/${r.ini.cohort_size}`, kpi_note: r.kpi.note, rule: r.rule, thresholds: { scale_at: r.ini.scale_at, stop_at: r.ini.stop_at }, urgency: r.urgency, effort_people: r.effort, flagged_records: r.stalled, value_at_stake: r.atStake, recorded_spend: r.spend ?? 'unknown (no expense records)', budget: r.ini.budget, records: withLinks(r.kpi.orgIds) })),
        ranking_rule: 'urgency, then value at stake plus remaining planned cash per person, then evidence quality, then seeded priority' };
    }
    case 'query_records': return runQuery(data(), a);
    case 'get_sponsor': {
      const k = String(a.name).toLowerCase();
      const viaDeal = s.deals.find(d => d.id.toLowerCase() === k)?.org_id;
      const found = s.organizations.filter(o => o.id.toLowerCase() === k || o.id === viaDeal || o.alias.toLowerCase().includes(k));
      if (found.length !== 1) return { matches: found.slice(0, 10).map(o => ({ org_id: o.id, name: o.alias })), note: found.length ? 'Several matches; ask which one or use the id.' : 'No sponsor found.' };
      const id = found[0].id, c = data(), mine = (n: string) => c[n].filter(r => r.org_id === id);
      const dealIds = new Set(s.deals.filter(d => d.org_id === id).map(d => d.id));
      return { organisation: c.organizations.find(r => r.id === id), contacts: mine('contacts'), deals: mine('deals'), payment_schedule: mine('installments'), receipts: mine('receipts'), receipts_note: mine('receipts').length ? undefined : 'No receipt has been recorded for this sponsor. A schedule, invoice or task is not proof of payment.', invoices: mine('invoices'), proposals: mine('proposals'), signatures: mine('signatures'), approval_questions: mine('approval_questions'), interactions: mine('interactions').slice(-20), deliverables: mine('deliverables'), tasks: mine('tasks'), recorded_changes: s.audit_events.filter(e => e.deal_id && dealIds.has(e.deal_id)).slice(0, 10) };
    }
    case 'get_recent_changes': {
      // Walk back from today's all-team projection so the model never has to invent the before and after totals.
      let projection = m.totals(s).projection;
      return { changes: s.audit_events.slice(0, Math.min(Number(a.limit) || 10, 30)).map(e => { const o = s.deals.find(d => d.id === e.deal_id)?.org_id; const total_projection_after = projection; projection -= e.impact?.projection ?? 0; return { total_projection_before: projection, total_projection_after, when: e.at, by: e.actor, summary: e.summary, entity: e.entity, deal_id: e.deal_id, record: o ? link('org', o, orgName(o)) : undefined, before: e.before, after: e.after, effect_on_totals_rupees: e.impact }; }), note: s.audit_events.length ? undefined : 'No edits have been saved since the scenario was seeded or reset, so no change can be explained.', festival_opening: s.dataset.festival_opening };
    }
    case 'get_action_queue': return { items: m.actionQueue(s, a.owner_id || undefined).slice(0, 30).map(x => ({ ...x, record: x.orgId ? link('org', x.orgId, orgName(x.orgId)) : undefined })), total: m.actionQueue(s, a.owner_id || undefined).length };
    case 'simulate_schedule': {
      const st = m.dealStates(s).find(d => d.deal.id === a.deal_id);
      if (!st?.active) return { error: 'Not an active signed deal.' };
      const inst = (a.installments ?? []).map((x: Row, i: number) => ({ id: `sim${i}`, deal_id: a.deal_id, seq: i + 1, amount: Number(x.amount), due_date: String(x.due_date), note: '' }));
      const total = inst.reduce((n: number, x: Row) => n + x.amount, 0);
      if (inst.some((x: Row) => !(x.amount > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(x.due_date)) || total !== st.signedCash) return { error: `Instalments must be positive, dated and total ${st.signedCash}; got ${total}.` };
      const next = { ...s, installments: [...s.installments.filter(i => i.deal_id !== a.deal_id), ...inst] };
      const before = m.totals(s), after = m.totals(next);
      return { saved: false, sponsor: link('org', st.org.id, st.org.alias), deal_projection_before: st.projection, deal_projection_after: m.dealStates(next).find(d => d.deal.id === a.deal_id)!.projection, total_projection_before: before.projection, total_projection_after: after.projection, change: after.projection - before.projection, signed_unchanged: after.signed, received_unchanged: after.received };
    }
    case 'propose_task': {
      const deal = a.deal_id ? s.deals.find(d => d.id === a.deal_id) : undefined;
      if (a.deal_id && !deal) return { error: 'Unknown deal_id. Look the sponsor up first.' };
      const orgId = deal?.org_id ?? (a.org_id || null);
      if (orgId && !s.organizations.some(o => o.id === orgId)) return { error: 'Unknown org_id.' };
      const ownerId = a.owner_id || deal?.owner_id;
      if (!s.owners.some(o => o.id === ownerId)) return { error: 'Unknown owner_id.' };
      if (a.initiative_id && !s.initiatives.some(i => i.id === a.initiative_id)) return { error: 'Unknown initiative_id.' };
      const due = /^\d{4}-\d{2}-\d{2}$/.test(a.due_date ?? '') ? a.due_date : addDays(s.dataset.as_of, 2);
      // The model copies money labels such as "₹5L (500000 rupees)" into task text; drop the helper part.
      const clean = (v: unknown) => String(v ?? '').replace(/ ?\(−?-?\d+ rupees\)/g, '');
      const proposal = { title: clean(a.title).slice(0, 160), type: TASK_TYPES.includes(a.type) ? a.type : 'Follow-up', deal_id: deal?.id ?? null, org_id: orgId, initiative_id: a.initiative_id || deal?.initiative_id || null, owner_id: ownerId, due_date: due, priority: ['High', 'Medium', 'Low'].includes(a.priority) ? a.priority : 'Medium', description: clean(a.description || a.reason).slice(0, 1000), reason: clean(a.reason).slice(0, 600) };
      const actionId = `AI-${randomUUID().slice(0, 8)}`;
      await insert(ctx.db.q, 'ai_actions', [{ id: actionId, dataset_id: 'techfest', conversation_id: ctx.conversationId, proposal: JSON.stringify(proposal), status: 'proposed' }]);
      ctx.proposals.push({ actionId, ...proposal });
      return { status: 'PREVIEW ONLY. Not saved. The user must press Confirm. It will change: one new task. It will not change payments, receipts or stages, and sends no message.', actionId, saved_preview: proposal, note: 'The app shows this preview as a card. Do not restate its title, owner or due date; just say a preview is ready for Confirm.' };
    }
    default: return { error: 'Unknown tool.' };
  }
}

// The one deterministic calculation layer. The UI and the AI tools both call these functions.
import type { Snapshot, Deal, Installment, Initiative, Org } from './types.ts';
import { addDays, daysBetween, istDate, inr, PARTY_LABEL, PARTIES } from './format.ts';

export type Filters = {
  from?: string; to?: string; lane?: string; initiative?: string; owner?: string; stage?: string;
  support?: 'cash' | 'in_kind'; scenario?: 'base' | 'stretch';
};

const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((a, x) => a + f(x), 0);
export function groupBy<T>(xs: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of xs) { const k = key(x); const a = m.get(k); if (a) a.push(x); else m.set(k, [x]); }
  return m;
}

export type DealState = {
  deal: Deal; org: Org; signedAt: string | null; signed: boolean; active: boolean; stage: string;
  signedCash: number; inKind: number; received: number; outstanding: number;
  schedule: (Installment & { paid: number; unpaid: number; overdue: boolean; beforeOpening: boolean; invoiced: boolean })[];
  projection: number; scheduledUnpaidBeforeOpening: number; overdueAmount: number; afterOpening: number; unscheduled: number;
  invoiced: number; invoiceLate: boolean; pendingParties: string[]; openBlockers: Snapshot['blockers']; flags: string[];
};

/** Everything derivable about each deal at a point in time. */
export function dealStates(s: Snapshot, asOf: string = s.dataset.as_of): DealState[] {
  const opening = s.dataset.festival_opening;
  const orgs = new Map(s.organizations.map(o => [o.id, o]));
  const sigs = groupBy(s.signatures, x => x.deal_id);
  const inst = groupBy(s.installments, x => x.deal_id);
  const rec = groupBy(s.receipts, x => x.deal_id);
  const inv = groupBy(s.invoices, x => x.deal_id);
  const blk = groupBy(s.blockers, x => x.deal_id);
  return s.deals.map(deal => {
    const ds = sigs.get(deal.id) ?? [];
    const done = PARTIES.map(p => ds.find(x => x.party === p));
    // Signed only when every required party has signed on or before asOf.
    const allSigned = done.every(x => x?.signed_at && istDate(x.signed_at) <= asOf);
    const signedAt = allSigned ? done.map(x => istDate(x!.signed_at!)).sort().at(-1)! : null;
    const cancelled = !!deal.cancelled_at && deal.cancelled_at <= asOf;
    const active = !!signedAt && !cancelled;
    const signedCash = active ? deal.contract_cash : 0;
    const received = sum((rec.get(deal.id) ?? []).filter(r => r.received_on <= asOf), r => (r.kind === 'receipt' ? r.amount : -r.amount));
    const invoices = (inv.get(deal.id) ?? []).filter(i => i.sent_at <= asOf);
    const invoiced = sum(invoices, i => i.amount);
    // Receipts settle installments oldest-due first. Invoices cover them in the same order.
    let pool = received, cover = invoiced;
    const schedule = (active ? inst.get(deal.id) ?? [] : []).slice().sort((a, b) => a.due_date.localeCompare(b.due_date) || a.seq - b.seq).map(i => {
      const paid = Math.max(0, Math.min(pool, i.amount)); pool -= paid;
      const unpaid = i.amount - paid;
      const isInvoiced = cover >= i.amount; cover -= i.amount;
      return { ...i, paid, unpaid, overdue: unpaid > 0 && i.due_date < asOf, beforeOpening: i.due_date <= opening, invoiced: isInvoiced };
    });
    const dueBefore = sum(schedule.filter(i => i.beforeOpening), i => i.unpaid);
    const openBlockers = (blk.get(deal.id) ?? []).filter(b => b.opened_at <= asOf && (!b.resolved_at || b.resolved_at > asOf));
    const overdueAmount = sum(schedule.filter(i => i.overdue), i => i.unpaid);
    const invoiceLate = active && invoiced === 0 && daysBetween(signedAt!, asOf) > 2;
    const flags: string[] = [];
    if (overdueAmount) flags.push('Overdue instalment');
    if (schedule.some(i => i.beforeOpening && i.unpaid > 0 && !i.invoiced)) flags.push('Due before opening, not invoiced');
    if (openBlockers.some(b => daysBetween(b.last_progress_at, asOf) >= 7)) flags.push('Approval stalled 7+ days');
    if (active && signedCash > 0 && sum(schedule, i => i.amount) !== signedCash) flags.push('Schedule does not match contract');
    return {
      deal, org: orgs.get(deal.org_id)!, signedAt, signed: !!signedAt, active,
      stage: cancelled ? 'cancelled' : signedAt ? 'signed' : deal.stage,
      signedCash, inKind: active ? deal.in_kind_value : 0, received,
      outstanding: Math.max(0, signedCash - received), schedule,
      projection: received + dueBefore, scheduledUnpaidBeforeOpening: dueBefore, overdueAmount,
      afterOpening: sum(schedule.filter(i => !i.beforeOpening), i => i.unpaid),
      unscheduled: active ? Math.max(0, signedCash - sum(schedule, i => i.amount)) : 0,
      invoiced, invoiceLate,
      pendingParties: PARTIES.filter(p => { const x = ds.find(y => y.party === p); return !x?.signed_at || istDate(x.signed_at) > asOf; }),
      openBlockers, flags,
    };
  });
}

/** Cohort: organisations added in the period, narrowed by the other filters. Used by every chart, table and AI tool. */
export function scope(s: Snapshot, f: Filters = {}, asOf: string = s.dataset.as_of) {
  const all = dealStates(s, asOf);
  const byOrg = groupBy(all, d => d.deal.org_id);
  const orgs = s.organizations.filter(o => {
    const ds = byOrg.get(o.id) ?? [];
    if (o.created_at > asOf) return false;
    if (f.from && o.created_at < f.from) return false;
    if (f.to && o.created_at > f.to) return false;
    if (f.lane && o.lane_id !== f.lane) return false;
    if (f.owner && o.owner_id !== f.owner && !ds.some(d => d.deal.owner_id === f.owner)) return false;
    if (f.initiative && o.initiative_id !== f.initiative && !ds.some(d => d.deal.initiative_id === f.initiative)) return false;
    if (f.stage && !ds.some(d => d.stage === f.stage)) return false;
    if (f.support === 'cash' && ds.length && !ds.some(d => d.deal.contract_cash > 0 || d.deal.in_kind_value === 0)) return false;
    if (f.support === 'in_kind' && !ds.some(d => d.deal.in_kind_value > 0)) return false;
    return true;
  });
  const ids = new Set(orgs.map(o => o.id));
  // Deal-level filters also apply to the money, so one sponsor's other deals don't leak into a filtered total.
  const deals = all.filter(d => ids.has(d.deal.org_id)
    && (!f.initiative || d.deal.initiative_id === f.initiative)
    && (!f.owner || d.deal.owner_id === f.owner)
    && (!f.stage || d.stage === f.stage)
    && (f.support !== 'in_kind' || d.deal.in_kind_value > 0));
  return { orgs, ids, deals, asOf };
}

export function totals(s: Snapshot, f: Filters = {}, asOf: string = s.dataset.as_of) {
  const { deals } = scope(s, f, asOf);
  const active = deals.filter(d => d.active);
  const cash = f.support !== 'in_kind';
  const signed = cash ? sum(active, d => d.signedCash) : 0;
  const received = cash ? sum(deals, d => d.received) : 0;
  const projection = cash ? sum(deals, d => d.projection) : 0;
  const overdue = deals.filter(d => d.overdueAmount > 0);
  const flagged = deals.filter(d => d.active && d.flags.some(x => x !== 'Approval stalled 7+ days'));
  const flaggedUnpaid = sum(flagged, d => sum(d.schedule.filter(i => i.beforeOpening && (i.overdue || !i.invoiced)), i => i.unpaid));
  const target = s.targets.find(t => t.scenario === (f.scenario ?? 'base'))!;
  const open = deals.filter(d => !d.signed && !['lost', 'paused', 'cancelled'].includes(d.stage));
  return {
    proposedValue: sum(open, d => d.deal.estimated_value), openDeals: open.length,
    signed, signedDeals: active.length, signedOrgs: new Set(active.map(d => d.deal.org_id)).size,
    inKind: sum(active, d => d.inKind), received, outstanding: sum(active, d => d.outstanding),
    projection, scheduledUnpaid: cash ? sum(deals, d => d.scheduledUnpaidBeforeOpening) : 0,
    afterOpening: sum(active, d => d.afterOpening), unscheduled: sum(active, d => d.unscheduled),
    gap: target.cash - projection, receiptGap: target.cash - received, target,
    awaitingSignature: deals.filter(d => !d.signed && ['mou_in_progress', 'verbal_agreement'].includes(d.stage)),
    overdueDeals: overdue, overdueAmount: sum(overdue, d => d.overdueAmount),
    atRiskDeals: flagged, flaggedUnpaid, projectionExFlagged: projection - flaggedUnpaid,
    cashShare: signed ? projection / signed : null,
  };
}

const meaningful = (t: string) => t === 'reply' || t === 'meeting' || t === 'call';

/** Distinct organisations. Each stage's cohort is a subset of the one before. */
export function funnel(s: Snapshot, f: Filters = {}, asOf: string = s.dataset.as_of) {
  const { orgs, ids, deals } = scope(s, f, asOf);
  const convo = new Set(s.interactions.filter(i => ids.has(i.org_id) && i.meaningful && meaningful(i.type) && istDate(i.occurred_at) <= asOf).map(i => i.org_id));
  const proposalDeals = new Set(s.proposals.filter(p => p.sent_at <= asOf).map(p => p.deal_id));
  const proposed = new Set(deals.filter(d => proposalDeals.has(d.deal.id)).map(d => d.deal.org_id));
  const signed = new Set(deals.filter(d => d.active).map(d => d.deal.org_id));
  const c = orgs.filter(o => convo.has(o.id)).map(o => o.id);
  const p = c.filter(id => proposed.has(id));
  const g = p.filter(id => signed.has(id));
  const t = s.targets.find(x => x.scenario === (f.scenario ?? 'base'))!;
  const stage = (key: string, label: string, list: string[], prev: number | null, target: number) =>
    ({ key, label, count: list.length, orgIds: list, previous: prev, conversion: prev ? list.length / prev : null, target, gap: target - list.length });
  const stages = [
    stage('prospects', 'Prospects', orgs.map(o => o.id), null, t.prospects),
    stage('conversations', 'Conversations', c, orgs.length, t.conversations),
    stage('proposals', 'Proposals', p, c.length, t.proposals),
    stage('signed', 'Signed MoUs', g, p.length, t.signed),
  ];
  // Anything outside the nesting is surfaced as a data-quality note instead of silently inflating a stage.
  const skipped = [...proposed].filter(id => !convo.has(id)).concat([...signed].filter(id => !proposed.has(id)));
  const contacted = new Set(s.interactions.filter(i => ids.has(i.org_id) && ['outreach', 'inbound', 'reply', 'meeting', 'call'].includes(i.type) && istDate(i.occurred_at) <= asOf).map(i => i.org_id));
  return { stages, skipped, contacted: contacted.size };
}

/** Weekly point-in-time series. Signed and received are historical facts; projection applies today's schedules. */
export function trend(s: Snapshot, f: Filters = {}) {
  const points: { date: string; signed: number; received: number; projection: number }[] = [];
  for (let d = addDays(s.dataset.campaign_start, 14); ; d = addDays(d, 7)) {
    const date = d > s.dataset.as_of ? s.dataset.as_of : d;
    const t = totals(s, f, date);
    points.push({ date, signed: t.signed, received: t.received, projection: t.projection });
    if (date === s.dataset.as_of) return points;
  }
}

/** Last 30 days vs the 30 before. Fewer than 5 events across both windows = insufficient data. */
export function periodComparison(s: Snapshot, f: Filters = {}) {
  const { ids, deals } = scope(s, f);
  const end = s.dataset.as_of, mid = addDays(end, -30), start = addDays(end, -60);
  const dealIds = new Set(deals.map(d => d.deal.id));
  const firstConvo = new Map<string, string>();
  for (const i of s.interactions) {
    if (!ids.has(i.org_id) || !i.meaningful || !meaningful(i.type)) continue;
    const d = istDate(i.occurred_at);
    if (!firstConvo.has(i.org_id) || d < firstConvo.get(i.org_id)!) firstConvo.set(i.org_id, d);
  }
  const firstProposal = new Map<string, string>();
  for (const p of s.proposals) if (dealIds.has(p.deal_id) && (!firstProposal.has(p.deal_id) || p.sent_at < firstProposal.get(p.deal_id)!)) firstProposal.set(p.deal_id, p.sent_at);
  const series: [string, string[]][] = [
    ['New conversations (organisations)', [...firstConvo.values()]],
    ['First proposals (deals)', [...firstProposal.values()]],
    ['MoUs fully signed (deals)', deals.filter(d => d.signedAt).map(d => d.signedAt!)],
    ['Receipts posted (count)', s.receipts.filter(r => dealIds.has(r.deal_id) && r.kind === 'receipt').map(r => r.received_on)],
  ];
  return series.map(([label, dates]) => {
    const current = dates.filter(d => d > mid && d <= end).length;
    const previous = dates.filter(d => d > start && d <= mid).length;
    const enough = current + previous >= 5 && previous > 0;
    return { label, current, previous, window: `${addDays(mid, 1)} to ${end} vs ${addDays(start, 1)} to ${mid}`, change: enough ? (current - previous) / previous : null };
  });
}

export type Finding = { key: string; title: string; detail: string; value: number; valueLabel: string; dealIds: string[]; orgIds: string[] };

/** Where value is stuck. Every row carries the records behind it. Statements are observations, not causes. */
export function bottlenecks(s: Snapshot, f: Filters = {}): Finding[] {
  const { orgs, ids, deals } = scope(s, f);
  const asOf = s.dataset.as_of;
  const out: Finding[] = [];
  const add = (key: string, title: string, ds: DealState[], detail: string, value = sum(ds, d => d.signed ? d.signedCash : d.deal.estimated_value), valueLabel = 'estimated value') => {
    if (ds.length) out.push({ key, title: `${ds.length} ${title}`, detail, value, valueLabel, dealIds: ds.map(d => d.deal.id), orgIds: ds.map(d => d.deal.org_id) });
  };
  const od = deals.filter(d => d.schedule.some(i => i.overdue && i.beforeOpening));
  add('overdue', 'signed deals have unpaid instalments past due', od, 'Instalments were due before today and no receipt covers them.', sum(od, d => d.overdueAmount), 'overdue');
  const noInv = deals.filter(d => d.invoiceLate);
  add('uninvoiced', 'signed MoUs have no invoice after 2 days', noInv, 'The team rule is to invoice within 1–2 days of full signing.', sum(noInv, d => d.signedCash), 'signed, not invoiced');
  const open = deals.filter(d => !d.signed && !['lost', 'paused', 'cancelled'].includes(d.stage));
  const stalled = open.filter(d => d.openBlockers.some(b => daysBetween(b.last_progress_at, asOf) >= 7));
  add('stalled', 'open deals have an approval question idle for 7+ days', stalled, 'A recorded blocker has had no progress for a week or more.');
  const sigWait = open.filter(d => ['mou_in_progress', 'verbal_agreement'].includes(d.stage));
  const iitmOnly = sigWait.filter(d => d.pendingParties.every(p => !p.startsWith('sponsor'))).length;
  add('signatures', 'agreed deals are waiting for MoU signatures', sigWait, `${sigWait.length - iitmOnly} still need the sponsor side; ${iitmOnly} wait only on IITM signatories.`);
  const propIds = new Set(s.proposals.filter(p => p.sent_at <= addDays(asOf, -7)).map(p => p.deal_id));
  const lastTouch = new Map<string, string>();
  for (const i of s.interactions) if (i.meaningful) { const d = istDate(i.occurred_at); if (d > (lastTouch.get(i.org_id) ?? '')) lastTouch.set(i.org_id, d); }
  add('quiet_proposals', 'proposals have had no two-way contact for 14+ days', open.filter(d => d.stage === 'proposal_sent' && propIds.has(d.deal.id) && daysBetween(lastTouch.get(d.deal.org_id) ?? s.dataset.campaign_start, asOf) >= 14), 'Proposal sent, then no recorded reply, call or meeting.');

  const ints = groupBy(s.interactions.filter(i => ids.has(i.org_id) && istDate(i.occurred_at) <= asOf), i => i.org_id);
  const unanswered = orgs.filter(o => {
    const list = ints.get(o.id) ?? [];
    return list.filter(i => i.type === 'outreach' || i.type === 'reminder').length >= 4 && !list.some(i => i.type === 'reply' || i.type === 'inbound' || i.meaningful);
  });
  if (unanswered.length) out.push({ key: 'unanswered', title: `${unanswered.length} organisations have 4+ unanswered attempts`, detail: 'Change the contact or route, or pause active pursuit. Do not delete the prospect.', value: 0, valueLabel: 'no deal value recorded', dealIds: [], orgIds: unanswered.map(o => o.id) });
  const verified = new Set(s.contacts.filter(c => c.verification === 'verified').map(c => c.org_id));
  const weak = orgs.filter(o => !verified.has(o.id) && (ints.get(o.id) ?? []).some(i => i.type === 'outreach') && !(ints.get(o.id) ?? []).some(i => i.meaningful));
  if (weak.length) out.push({ key: 'weak_contacts', title: `${weak.length} contacted organisations have no verified contact and no conversation`, detail: 'Outreach went to unverified routes. This is an observation; it does not prove the route caused the silence.', value: 0, valueLabel: 'no deal value recorded', dealIds: [], orgIds: weak.map(o => o.id) });
  const inbound = orgs.filter(o => (ints.get(o.id) ?? []).some(i => i.needs_response));
  if (inbound.length) out.push({ key: 'inbound', title: `${inbound.length} inbound messages are waiting for a response`, detail: 'Inbound interest should be answered promptly.', value: 0, valueLabel: '', dealIds: [], orgIds: inbound.map(o => o.id) });
  return out;
}

export type QueueItem = {
  key: string; group: string; due: string; orgId: string | null; dealId: string | null; initiativeId?: string | null;
  issue: string; action: string; ownerId: string; taskId: string | null; atRisk: boolean;
};
export const QUEUE_GROUPS = ['Inbound to answer', 'Follow-ups due', 'Approvals idle 7+ days', 'MoU signatures', 'Invoices to send', 'Payments due or overdue', 'Deliverables', 'Tasks due', 'On-site and event duties'];

/** Computed from records. An item disappears only when its underlying record changes, not when a task is ticked. */
export function actionQueue(s: Snapshot, ownerId?: string): QueueItem[] {
  const asOf = s.dataset.as_of, soon = addDays(asOf, 3), fortnight = addDays(asOf, 14);
  const states = dealStates(s);
  const orgs = new Map(s.organizations.map(o => [o.id, o]));
  const taskByKey = new Map(s.tasks.filter(t => t.source_key && t.status !== 'done').map(t => [t.source_key!, t]));
  const items: Omit<QueueItem, 'taskId'>[] = [];
  for (const i of s.interactions) {
    const o = orgs.get(i.org_id)!;
    if (i.needs_response) items.push({ key: `inbound:${i.id}`, group: 'Inbound to answer', due: istDate(i.occurred_at), orgId: o.id, dealId: i.deal_id, issue: i.summary, action: 'Reply and confirm who controls the budget', ownerId: o.owner_id, atRisk: istDate(i.occurred_at) < addDays(asOf, -1) });
    else if (i.next_action_due && i.next_action_due <= soon) {
      // A later interaction with the same organisation supersedes the planned follow-up.
      if (!s.interactions.some(j => j.org_id === i.org_id && j.occurred_at > i.occurred_at))
        items.push({ key: `followup:${i.id}`, group: 'Follow-ups due', due: i.next_action_due, orgId: o.id, dealId: i.deal_id, issue: `Follow-up from ${i.type} on ${istDate(i.occurred_at)}`, action: i.next_action, ownerId: o.owner_id, atRisk: i.next_action_due < asOf });
    }
  }
  for (const d of states) {
    const base = { orgId: d.deal.org_id, dealId: d.deal.id, ownerId: d.deal.owner_id };
    const closed = ['lost', 'paused', 'cancelled'].includes(d.stage);
    if (!closed) for (const b of d.openBlockers) if (daysBetween(b.last_progress_at, asOf) >= 7)
      items.push({ ...base, key: `blocker:${b.id}`, group: 'Approvals idle 7+ days', due: addDays(b.last_progress_at, 7), issue: `${b.side === 'iitm' ? 'IITM' : 'Sponsor'} ${b.category}: ${b.question}`, action: 'Answer directly if you can; otherwise ask a core to help', atRisk: true });
    if (!closed && !d.signed && d.stage === 'mou_in_progress')
      items.push({ ...base, key: `sign:${d.deal.id}`, group: 'MoU signatures', due: d.deal.next_decision_date ?? addDays(asOf, 7), issue: `Waiting on ${d.pendingParties.map(p => PARTY_LABEL[p]).join(', ')}`, action: 'Chase the next signatory', atRisk: !!d.deal.next_decision_date && d.deal.next_decision_date < asOf });
    if (d.active && d.signedCash > 0 && d.invoiced === 0)
      items.push({ ...base, key: `invoice:${d.deal.id}`, group: 'Invoices to send', due: addDays(d.signedAt!, 2), issue: `MoU fully signed ${d.signedAt}, no invoice`, action: `Send invoice for ${inr(d.signedCash)}`, atRisk: d.invoiceLate });
    for (const i of d.schedule) if (i.unpaid > 0 && i.due_date <= fortnight)
      items.push({ ...base, key: `payment:${d.deal.id}:${i.seq}`, group: 'Payments due or overdue', due: i.due_date, issue: `${inr(i.unpaid)} unpaid${i.overdue ? ' (overdue)' : ''}${i.invoiced ? '' : ' · not invoiced'}`, action: 'Remind the sponsor; record a receipt only when money arrives', atRisk: i.overdue || !i.invoiced });
    if (d.active) for (const x of s.deliverables) if (x.deal_id === d.deal.id && x.status !== 'done' && x.due_date <= fortnight)
      items.push({ ...base, ownerId: x.owner_id, key: `deliverable:${x.id}`, group: 'Deliverables', due: x.due_date, issue: `${x.title} (${x.status.replaceAll('_', ' ')})`, action: x.status === 'awaiting_confirmation' ? 'Confirm scope with sponsor' : 'Execute and capture proof of branding', atRisk: x.due_date < asOf });
  }
  const window = daysBetween(asOf, s.dataset.festival_opening) <= 45;
  if (window) for (const t of s.tasks) if (t.type === 'On-site duty' && t.status !== 'done')
    items.push({ key: `onsite:${t.id}`, group: 'On-site and event duties', due: t.due_date, orgId: t.org_id, dealId: t.deal_id, ownerId: t.owner_id, issue: t.title, action: t.description || 'Prepare for the visit', atRisk: t.due_date < asOf });
  // Open tasks due within two weeks, unless a computed item above already carries them.
  const computed = new Set(items.map(x => x.key));
  for (const t of s.tasks) if (t.status !== 'done' && t.type !== 'On-site duty' && t.due_date <= fortnight && !(t.source_key && computed.has(t.source_key)))
    items.push({ key: `task:${t.id}`, group: 'Tasks due', due: t.due_date, orgId: t.org_id, dealId: t.deal_id, initiativeId: t.initiative_id, ownerId: t.owner_id, issue: t.title, action: t.description || t.type, atRisk: t.due_date < asOf });
  return items
    .map(x => ({ ...x, taskId: x.key.startsWith('onsite:') ? x.key.slice(7) : x.key.startsWith('task:') ? x.key.slice(5) : taskByKey.get(x.key)?.id ?? null }))
    .filter(x => !ownerId || x.ownerId === ownerId)
    .sort((a, b) => Number(b.atRisk) - Number(a.atRisk) || a.due.localeCompare(b.due));
}

export type Kpi = { value: number; cohort: number; orgIds: string[]; dealIds: string[]; unit: 'count' | 'percent'; note: string };

/** Leading indicator for each initiative, measured on its test cohort. */
export function initiativeKpi(s: Snapshot, ini: Initiative, states = dealStates(s)): Kpi {
  const asOf = s.dataset.as_of;
  const ints = groupBy(s.interactions.filter(i => istDate(i.occurred_at) <= asOf), i => i.org_id);
  const first = (orgId: string, types: string[]) => (ints.get(orgId) ?? []).filter(i => types.includes(i.type)).map(i => i.occurred_at).sort()[0];
  const proposalDealIds = new Set(s.proposals.filter(p => p.sent_at <= asOf).map(p => p.deal_id));
  const firstN = (orgs: Org[], types: string[]) => orgs.map(o => ({ o, at: first(o.id, types) })).filter(x => x.at).sort((a, b) => a.at.localeCompare(b.at) || a.o.id.localeCompare(b.o.id)).slice(0, ini.cohort_size).map(x => x.o);
  const hasConvo = (id: string) => (ints.get(id) ?? []).some(i => i.meaningful && meaningful(i.type));
  const res = (cohort: { length: number }, hits: Org[], note: string): Kpi => ({ value: hits.length, cohort: cohort.length, orgIds: hits.map(o => o.id), dealIds: states.filter(d => hits.some(h => h.id === d.deal.org_id)).map(d => d.deal.id), unit: 'count', note });

  if (ini.kpi_key === 'renewal_proposals') {
    const c = firstN(s.organizations.filter(o => o.initiative_id === ini.id), ['outreach', 'inbound']);
    const convos = c.filter(o => hasConvo(o.id)).length;
    return res(c, c.filter(o => states.some(d => d.deal.org_id === o.id && proposalDealIds.has(d.deal.id))), `${convos} of ${c.length} had a conversation.`);
  }
  if (ini.kpi_key === 'inbound_meetings') {
    const c = firstN(s.organizations.filter(o => o.initiative_id === ini.id), ['inbound', 'outreach']);
    const quick = c.filter(o => { const a = first(o.id, ['inbound']); if (!a) return false; return (ints.get(o.id) ?? []).some(i => ['outreach', 'reply', 'call', 'meeting'].includes(i.type) && i.occurred_at > a && Date.parse(i.occurred_at) - Date.parse(a) <= 864e5); }).length;
    return res(c, c.filter(o => (ints.get(o.id) ?? []).some(i => i.type === 'meeting')), `${quick} of ${c.length} got a response within 24 hours.`);
  }
  if (ini.kpi_key === 'approval_clarity') {
    const c = states.filter(d => d.deal.initiative_id === ini.id && d.deal.approval_heavy && proposalDealIds.has(d.deal.id))
      .sort((a, b) => a.deal.created_at.localeCompare(b.deal.created_at) || a.deal.id.localeCompare(b.deal.id)).slice(0, ini.cohort_size);
    const hits = c.filter(d => d.signed || (d.deal.approver && d.deal.next_decision_date));
    return { value: hits.length, cohort: c.length, orgIds: hits.map(d => d.deal.org_id), dealIds: hits.map(d => d.deal.id), unit: 'count', note: 'Counts a named approver with a dated next step, or an already signed MoU.' };
  }
  if (ini.kpi_key === 'qualified_conversations') {
    const c = firstN(s.organizations.filter(o => o.initiative_id === ini.id), ['outreach']);
    const verified = new Set(s.contacts.filter(x => x.verification === 'verified').map(x => x.org_id));
    return res(c, c.filter(o => verified.has(o.id) && hasConvo(o.id)), `${c.filter(o => verified.has(o.id)).length} of ${c.length} have a verified contact. Qualified = verified contact plus a two-way conversation.`);
  }
  // invoice_timeliness: share of eligible signed deals invoiced within 2 days
  const eligible = states.filter(d => d.active && d.signedCash > 0 && daysBetween(d.signedAt!, asOf) >= 2);
  const onTime = eligible.filter(d => s.invoices.some(i => i.deal_id === d.deal.id && daysBetween(d.signedAt!, i.sent_at) <= 2));
  const late = eligible.filter(d => !onTime.includes(d));
  return { value: eligible.length ? Math.round((onTime.length / eligible.length) * 100) : 0, cohort: eligible.length, orgIds: late.map(d => d.deal.org_id), dealIds: late.map(d => d.deal.id), unit: 'percent', note: `${onTime.length} of ${eligible.length} eligible MoUs invoiced within 2 days. Linked records are the exceptions.` };
}

export function ruleResult(ini: Initiative, k: Kpi) {
  const needed = ini.cohort_size;
  const full = k.cohort >= needed;
  if (!full) return { suggestion: 'Continue test', evidence: k.cohort >= needed / 2 ? 'Medium' : 'Low', reason: `Only ${k.cohort} of the ${needed} needed in the test cohort. Too early to apply the threshold.`, action: ini.change_action, fired: 'Insufficient cohort' };
  const v = k.value, u = k.unit === 'percent' ? '%' : '';
  if (v >= ini.scale_at) return { suggestion: 'Scale', evidence: 'High', reason: `${v}${u} meets the scale threshold of ≥${ini.scale_at}${u}.`, action: ini.scale_action, fired: 'Scale rule' };
  if (v <= ini.stop_at) return { suggestion: 'Stop', evidence: 'High', reason: `${v}${u} is at or below the stop threshold of ${ini.stop_at}${u}. "Stop" pauses the tactic, not obligations to sponsors.`, action: ini.stop_action, fired: 'Stop rule' };
  return { suggestion: 'Change', evidence: 'High', reason: `${v}${u} sits between ${ini.stop_at}${u} and ${ini.scale_at}${u}.`, action: ini.change_action, fired: 'Change rule' };
}

export function initiativeSummaries(s: Snapshot) {
  const states = dealStates(s);
  const asOf = s.dataset.as_of;
  const daysLeft = daysBetween(asOf, s.dataset.festival_opening);
  const rows = s.initiatives.map(ini => {
    const mine = states.filter(d => d.deal.initiative_id === ini.id);
    const isCollection = ini.kpi_key === 'invoice_timeliness';
    // Collection acts on payment timing across the whole signed portfolio and claims no signed value of its own.
    const pool = isCollection ? states.filter(d => d.active) : mine;
    const active = pool.filter(d => d.active);
    const signed = isCollection ? 0 : sum(active, d => d.signedCash);
    const upgrade = sum(active.filter(d => d.deal.previous_value != null), d => d.signedCash - d.deal.previous_value!);
    const received = sum(pool, d => d.received), projection = sum(pool, d => d.projection);
    const stalled = pool.filter(d => d.flags.length && !['lost', 'paused', 'cancelled'].includes(d.stage));
    const atStake = sum(stalled, d => d.signed ? d.scheduledUnpaidBeforeOpening : d.deal.estimated_value);
    const kpi = initiativeKpi(s, ini, states), rule = ruleResult(ini, kpi);
    const spendRows = s.expenses.filter(e => e.initiative_id === ini.id);
    const urgency = stalled.length && daysLeft <= 45 ? 'High' : stalled.length ? 'Medium' : 'Low';
    const effort = ini.heads + ini.coordinators;
    return {
      ini, kpi, rule, signed, upgrade, received, projection, dealIds: pool.map(d => d.deal.id), signedDeals: isCollection ? 0 : active.length,
      orgCount: new Set(pool.map(d => d.deal.org_id)).size, proposals: new Set(s.proposals.filter(p => mine.some(d => d.deal.id === p.deal_id)).map(p => p.deal_id)).size,
      collectionShare: sum(active, d => d.signedCash) ? projection / sum(active, d => d.signedCash) : null,
      spend: spendRows.length ? sum(spendRows, e => e.amount) : null, stalled: stalled.length, atStake, urgency, effort,
      remainingPlannedCash: Math.max(0, ini.planned_cash - (isCollection ? 0 : projection)),
      openTasks: s.tasks.filter(t => t.initiative_id === ini.id && t.status !== 'done').length,
    };
  });
  const w = { High: 3, Medium: 2, Low: 1 } as Record<string, number>;
  // Transparent ordering: urgency, then money at stake per person, then evidence quality, then the seeded priority.
  const ranked = [...rows].sort((a, b) => w[b.urgency] - w[a.urgency] || (b.atStake + b.remainingPlannedCash) / Math.max(1, b.effort) - (a.atStake + a.remainingPlannedCash) / Math.max(1, a.effort) || w[b.rule.evidence] - w[a.rule.evidence] || a.ini.priority - b.ini.priority);
  const capacity = {
    heads: sum(s.initiatives, i => i.heads), coordinators: sum(s.initiatives, i => i.coordinators), budget: sum(s.initiatives, i => i.budget),
    maxHeads: s.dataset.heads, maxCoordinators: s.dataset.coordinators, maxBudget: s.dataset.acquisition_budget,
    recordedSpend: s.expenses.length ? sum(s.expenses, e => e.amount) : null,
  };
  const warnings = [
    capacity.heads > capacity.maxHeads && `Heads over-allocated: ${capacity.heads} of ${capacity.maxHeads}.`,
    capacity.coordinators > capacity.maxCoordinators && `Coordinators over-allocated: ${capacity.coordinators} of ${capacity.maxCoordinators}.`,
    capacity.budget > capacity.maxBudget && `Planned budget exceeds the ceiling: ${inr(capacity.budget)} of ${inr(capacity.maxBudget)}.`,
  ].filter(Boolean) as string[];
  const phase = daysLeft <= 60 ? `Closing and collection phase (${daysLeft} days to opening): move heads toward approvals, signatures and collections; keep a couple on high-quality prospecting.` : `Outreach phase (${daysLeft} days to opening): renewals and credible warm leads first.`;
  return { rows, ranked, capacity, warnings, phase, daysLeft };
}

export function ownerWorkload(s: Snapshot, f: Filters = {}) {
  const q = actionQueue(s);
  const { deals } = scope(s, f);
  return s.owners.filter(o => o.role !== 'coordinator').map(o => ({
    owner: o, openTasks: s.tasks.filter(t => t.owner_id === o.id && t.status !== 'done').length,
    overdueTasks: s.tasks.filter(t => t.owner_id === o.id && t.status !== 'done' && t.due_date < s.dataset.as_of).length,
    queue: q.filter(x => x.ownerId === o.id).length,
    openDeals: deals.filter(d => d.deal.owner_id === o.id && !d.signed && !['lost', 'paused', 'cancelled'].includes(d.stage)).length,
    signed: sum(deals.filter(d => d.deal.owner_id === o.id), d => d.signedCash),
  }));
}

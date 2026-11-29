// Every write goes through mutate(): validate → write → recalculate → audit, in one serialised transaction.
import { randomUUID } from 'node:crypto';
import { loadSnapshot, insert, type Db, type Q } from './db.ts';
import { dealStates, totals, type DealState } from './metrics.ts';
import { inr, exact, istDate, PARTIES, PARTY_LABEL, MOTIVATIONS, STAGE_LABEL } from './format.ts';
import type { Snapshot } from './types.ts';
import { STAGE_ORDER, TASK_TYPES } from './actions-shared.ts';

export class UserError extends Error {}
const fail = (m: string): never => { throw new UserError(m); };

const str = (v: unknown, name: string, max = 500, required = true): string => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (required && !s) fail(`${name} is required.`);
  if (s.length > max) fail(`${name} is too long (max ${max} characters).`);
  return s;
};
const money = (v: unknown, name: string, min = 0): number => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : (v as number);
  if (!Number.isInteger(n)) fail(`${name} must be a whole number of rupees.`);
  if (n < min) fail(min > 0 ? `${name} must be greater than zero.` : `${name} cannot be negative.`);
  if (n > 1_000_000_000) fail(`${name} is implausibly large.`);
  return n;
};
const count = (v: unknown, name: string) => money(v, name, 0);
const date = (v: unknown, name: string): string => {
  const s = String(v ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) !== s) fail(`${name} must be a valid date.`);
  return s;
};
const optDate = (v: unknown, name: string) => (v ? date(v, name) : null);
const oneOf = <T extends string>(v: unknown, list: readonly T[], name: string): T => (list.includes(v as T) ? (v as T) : fail(`${name} is not a valid choice.`));
const find = <T extends { id: string }>(xs: T[], id: unknown, name: string): T => xs.find(x => x.id === id) ?? fail(`${name} not found.`);

type Ctx = { q: Q; s: Snapshot; actor: string; now: string; asOf: string; state: (id: unknown) => DealState };
type Result = { entity: string; id: string; dealId?: string | null; summary: string; before?: any; after?: any };

const id = (prefix: string) => `${prefix}-${randomUUID().slice(0, 8)}`;
async function update(q: Q, table: string, rowId: string, patch: Record<string, any>) {
  const cols = Object.keys(patch);
  if (!cols.length) return;
  await q(`update ${table} set ${cols.map((c, i) => `"${c}" = $${i + 2}`).join(', ')} where id = $1`, [rowId, ...cols.map(c => patch[c])]);
}
/** Business events are stamped on the scenario's as-of date, keeping wall-clock time of day for ordering. */
const stamp = (asOf: string) => `${asOf}T${new Date().toISOString().slice(11)}`;
const notFuture = (d: string, ctx: Ctx, name: string) => (d > ctx.asOf ? fail(`${name} cannot be after the scenario as-of date (${ctx.asOf}).`) : d);
const owner = (ctx: Ctx, v: unknown) => find(ctx.s.owners, v, 'Owner').id;


const handlers: Record<string, (ctx: Ctx, p: any) => Promise<Result>> = {
  async 'org.save'(ctx, p) {
    const patch = {
      alias: str(p.alias, 'Organisation alias', 80), industry: str(p.industry, 'Industry', 80), lane_id: find(ctx.s.lanes, p.lane_id, 'Sourcing lane').id,
      initiative_id: p.initiative_id ? find(ctx.s.initiatives, p.initiative_id, 'Initiative').id : null,
      motivation: oneOf(p.motivation, MOTIVATIONS, 'Motivation'), owner_id: owner(ctx, p.owner_id), tags: str(p.tags, 'Tags', 200, false),
    };
    if (ctx.s.organizations.some(o => o.id !== p.id && o.alias.toLowerCase() === patch.alias.toLowerCase())) fail('An organisation with this alias already exists.');
    if (p.id) { const old = find(ctx.s.organizations, p.id, 'Organisation'); await update(ctx.q, 'organizations', old.id, patch); return { entity: 'organization', id: old.id, summary: `Updated ${patch.alias}`, before: old, after: patch }; }
    const row = { id: id('O'), dataset_id: ctx.s.dataset.id, created_at: ctx.asOf, ...patch };
    await insert(ctx.q, 'organizations', [row]);
    return { entity: 'organization', id: row.id, summary: `Added prospect ${row.alias}`, after: row };
  },
  async 'contact.save'(ctx, p) {
    const patch = {
      alias: str(p.alias, 'Contact alias', 80), role: str(p.role, 'Role', 80),
      decision_role: oneOf(p.decision_role, ['decision_maker', 'influencer', 'unknown'], 'Decision role'),
      verification: oneOf(p.verification, ['verified', 'unverified'], 'Verification'), verification_evidence: str(p.verification_evidence, 'Verification evidence', 300, false),
    };
    if (patch.verification === 'verified' && !patch.verification_evidence) fail('A contact cannot be marked verified without recording the evidence.');
    if (p.id) { const old = find(ctx.s.contacts, p.id, 'Contact'); await update(ctx.q, 'contacts', old.id, patch); return { entity: 'contact', id: old.id, summary: `Updated ${patch.alias}`, before: old, after: patch }; }
    const row = { id: id('C'), org_id: find(ctx.s.organizations, p.org_id, 'Organisation').id, ...patch };
    await insert(ctx.q, 'contacts', [row]);
    return { entity: 'contact', id: row.id, summary: `Added contact ${row.alias}`, after: row };
  },
  async 'interaction.log'(ctx, p) {
    const org = find(ctx.s.organizations, p.org_id, 'Organisation');
    const type = oneOf(p.type, ['outreach', 'reminder', 'inbound', 'reply', 'call', 'meeting', 'objection', 'note'] as const, 'Interaction type');
    const on = notFuture(p.date ? date(p.date, 'Date') : ctx.asOf, ctx, 'Interaction date');
    const due = optDate(p.next_action_due, 'Follow-up date');
    const next = str(p.next_action, 'Next action', 300, !!due);
    const row = {
      id: id('I'), dataset_id: ctx.s.dataset.id, org_id: org.id, contact_id: ctx.s.contacts.find(c => c.org_id === org.id)?.id ?? null,
      deal_id: p.deal_id ? find(ctx.s.deals, p.deal_id, 'Deal').id : null, type, channel: str(p.channel, 'Channel', 40, false) || 'email',
      meaningful: ['reply', 'call', 'meeting'].includes(type) && p.meaningful !== false,
      occurred_at: on === ctx.asOf ? ctx.now : `${on}T06:00:00.000Z`, summary: str(p.summary, 'Summary'),
      needs_response: type === 'inbound', next_action: next, next_action_due: due,
    };
    await insert(ctx.q, 'interactions', [row]);
    if (['outreach', 'reply', 'call', 'meeting'].includes(type)) await ctx.q('update interactions set needs_response = false where org_id = $1 and needs_response and occurred_at <= $2', [org.id, row.occurred_at]);
    return { entity: 'interaction', id: row.id, dealId: row.deal_id, summary: `Logged ${type} with ${org.alias}`, after: row };
  },
  async 'deal.create'(ctx, p) {
    const org = find(ctx.s.organizations, p.org_id, 'Organisation');
    const row = {
      id: id('D'), dataset_id: ctx.s.dataset.id, org_id: org.id, title: str(p.title, 'Deal title', 120),
      initiative_id: p.initiative_id ? find(ctx.s.initiatives, p.initiative_id, 'Initiative').id : null, owner_id: owner(ctx, p.owner_id ?? org.owner_id),
      stage: 'prospect', estimated_value: money(p.estimated_value, 'Estimated value'), created_at: ctx.asOf, simulated: true,
    };
    await insert(ctx.q, 'deals', [row]);
    return { entity: 'deal', id: row.id, dealId: row.id, summary: `Opened deal "${row.title}" for ${org.alias}`, after: row };
  },
  async 'deal.update'(ctx, p) {
    const st = ctx.state(p.id), d = st.deal;
    const patch: Record<string, any> = {};
    const set = (k: string, v: any) => { if (v !== (d as any)[k]) patch[k] = v; };
    if ('title' in p) set('title', str(p.title, 'Title', 120));
    if ('owner_id' in p) set('owner_id', owner(ctx, p.owner_id));
    if ('initiative_id' in p) set('initiative_id', p.initiative_id ? find(ctx.s.initiatives, p.initiative_id, 'Initiative').id : null);
    if ('estimated_value' in p) set('estimated_value', money(p.estimated_value, 'Estimated value'));
    if ('previous_value' in p) set('previous_value', p.previous_value === '' || p.previous_value == null ? null : money(p.previous_value, 'Previous value'));
    if ('payment_terms' in p) set('payment_terms', str(p.payment_terms, 'Payment terms', 300, false));
    if ('approver' in p) set('approver', str(p.approver, 'Approver', 120, false));
    if ('next_decision_date' in p) set('next_decision_date', optDate(p.next_decision_date, 'Next decision date'));
    if ('approval_heavy' in p) set('approval_heavy', !!p.approval_heavy);
    if ('contract_cash' in p) set('contract_cash', money(p.contract_cash, 'Cash commitment'));
    if ('in_kind_value' in p) set('in_kind_value', money(p.in_kind_value, 'In-kind value'));
    if ('contract_cash' in patch) {
      if (st.signed) fail('This deal is signed. Amend the cash commitment together with its instalment schedule.');
      const scheduled = ctx.s.installments.filter(i => i.deal_id === d.id).reduce((a, i) => a + i.amount, 0);
      if (scheduled && scheduled !== patch.contract_cash) fail(`The instalment schedule totals ${exact(scheduled)}. Edit the schedule and commitment together.`);
    }
    if ('stage' in p && p.stage !== st.stage && p.stage !== d.stage) {
      if (st.signed) fail('Signed status comes from MoU signatures. Cancel the deal if it fell through.');
      const next = oneOf(p.stage, [...STAGE_ORDER, 'paused', 'lost'], 'Stage');
      const rank = STAGE_ORDER.indexOf(next as any);
      if (rank >= 2 && !ctx.s.interactions.some(i => i.org_id === d.org_id && i.meaningful)) fail('Log a two-way conversation or meeting before moving past Contacted.');
      if (rank >= 3 && !ctx.s.proposals.some(x => x.deal_id === d.id)) fail('Record a sent proposal before moving to Proposal sent or later.');
      if (next === 'mou_in_progress' && !(patch.contract_cash ?? d.contract_cash) && !(patch.in_kind_value ?? d.in_kind_value)) fail('Enter the agreed cash or in-kind commitment before starting the MoU.');
      patch.stage = next;
    }
    if (!Object.keys(patch).length) fail('Nothing changed.');
    await update(ctx.q, 'deals', d.id, patch);
    const label = Object.keys(patch).map(k => k === 'stage' ? `stage → ${STAGE_LABEL[patch.stage]}` : k.replaceAll('_', ' ')).join(', ');
    return { entity: 'deal', id: d.id, dealId: d.id, summary: `${st.org.alias}: updated ${label}`, before: Object.fromEntries(Object.keys(patch).map(k => [k, (d as any)[k]])), after: patch };
  },
  async 'deal.cancel'(ctx, p) {
    const st = ctx.state(p.id);
    if (!st.signed) fail('Only a signed deal can be cancelled. Mark an unsigned deal as lost.');
    if (st.deal.cancelled_at) fail('This deal is already cancelled.');
    const patch = { cancelled_at: ctx.asOf, cancel_reason: str(p.reason, 'Reason') };
    await update(ctx.q, 'deals', st.deal.id, patch);
    return { entity: 'deal', id: st.deal.id, dealId: st.deal.id, summary: `${st.org.alias}: signed deal cancelled (${patch.cancel_reason}). Earlier history is kept.`, after: patch };
  },
  async 'proposal.add'(ctx, p) {
    const st = ctx.state(p.deal_id);
    const row = {
      id: id('P'), deal_id: st.deal.id, version: Math.max(0, ...ctx.s.proposals.filter(x => x.deal_id === st.deal.id).map(x => x.version)) + 1,
      sent_at: notFuture(date(p.sent_at, 'Sent date'), ctx, 'Sent date'), cash_value: money(p.cash_value, 'Quoted cash'),
      in_kind_value: money(p.in_kind_value || 0, 'Quoted in-kind'), package: str(p.package, 'Package'),
    };
    await insert(ctx.q, 'proposals', [row]);
    if (['prospect', 'contacted', 'conversation'].includes(st.deal.stage)) await update(ctx.q, 'deals', st.deal.id, { stage: 'proposal_sent' });
    return { entity: 'proposal', id: row.id, dealId: st.deal.id, summary: `${st.org.alias}: proposal v${row.version} sent (${inr(row.cash_value)} cash)`, after: row };
  },
  async 'blocker.save'(ctx, p) {
    if (p.id) {
      const old = find(ctx.s.blockers, p.id, 'Approval question');
      const patch: Record<string, any> = { last_progress_at: ctx.asOf };
      if (p.resolve) { patch.resolved_at = ctx.asOf; patch.resolution = str(p.resolution, 'Resolution'); }
      await update(ctx.q, 'blockers', old.id, patch);
      return { entity: 'blocker', id: old.id, dealId: old.deal_id, summary: `${ctx.state(old.deal_id).org.alias}: approval question ${p.resolve ? 'resolved' : 'progressed'}`, before: old, after: patch };
    }
    const st = ctx.state(p.deal_id);
    const row = { id: id('B'), deal_id: st.deal.id, side: oneOf(p.side, ['sponsor', 'iitm'], 'Side'), category: str(p.category, 'Category', 60), question: str(p.question, 'Question'), opened_at: ctx.asOf, last_progress_at: ctx.asOf };
    await insert(ctx.q, 'blockers', [row]);
    return { entity: 'blocker', id: row.id, dealId: st.deal.id, summary: `${st.org.alias}: new approval question`, after: row };
  },
  async 'signature.set'(ctx, p) {
    const st = ctx.state(p.deal_id), party = oneOf(p.party, PARTIES, 'Signatory');
    const existing = ctx.s.signatures.find(x => x.deal_id === st.deal.id && x.party === party);
    const on = p.date ? notFuture(date(p.date, 'Signature date'), ctx, 'Signature date') : null;
    if (on) {
      if (!ctx.s.proposals.some(x => x.deal_id === st.deal.id)) fail('Record a sent proposal before MoU signatures.');
      if (!st.deal.contract_cash && !st.deal.in_kind_value) fail('Enter the agreed commitment before MoU signatures.');
      if (['lost', 'paused', 'cancelled'].includes(st.stage)) fail('Reopen the deal before recording signatures.');
    } else if (ctx.s.receipts.some(r => r.deal_id === st.deal.id) || ctx.s.invoices.some(i => i.deal_id === st.deal.id)) fail('This deal has an invoice or receipt, so a signature cannot be removed. Cancel the deal instead.');
    const signed_at = on ? (on === ctx.asOf ? ctx.now : `${on}T09:00:00.000Z`) : null;
    if (existing) await update(ctx.q, 'signatures', existing.id, { signed_at });
    else await insert(ctx.q, 'signatures', [{ id: id('S'), deal_id: st.deal.id, party, signed_at }]);
    if (on && !st.signed && ['proposal_sent', 'verbal_agreement', 'conversation'].includes(st.deal.stage)) await update(ctx.q, 'deals', st.deal.id, { stage: 'mou_in_progress' });
    return { entity: 'signature', id: existing?.id ?? party, dealId: st.deal.id, summary: `${st.org.alias}: ${PARTY_LABEL[party]} ${on ? `signed ${on}` : 'signature removed'}`, before: existing, after: { party, signed_at } };
  },
  async 'invoice.add'(ctx, p) {
    const st = ctx.state(p.deal_id);
    if (!st.active) fail('Invoices can only be recorded after the MoU is fully signed.');
    const row = { id: id('V'), deal_id: st.deal.id, number: str(p.number, 'Invoice number', 60), amount: money(p.amount, 'Invoice amount', 1), sent_at: notFuture(date(p.sent_at, 'Sent date'), ctx, 'Sent date') };
    if (ctx.s.invoices.some(i => i.number === row.number)) fail('That invoice number is already recorded.');
    if (st.invoiced + row.amount > st.signedCash) fail(`Invoices would total more than the ${exact(st.signedCash)} commitment.`);
    if (row.sent_at < st.signedAt!) fail('An invoice cannot be dated before the MoU was fully signed.');
    await insert(ctx.q, 'invoices', [row]);
    return { entity: 'invoice', id: row.id, dealId: st.deal.id, summary: `${st.org.alias}: invoice ${row.number} sent (${inr(row.amount)}). No receipt implied.`, after: row };
  },
  async 'schedule.save'(ctx, p) {
    const st = ctx.state(p.deal_id);
    const contract = p.contract_cash != null && p.contract_cash !== '' ? money(p.contract_cash, 'Cash commitment') : st.deal.contract_cash;
    if (!contract) fail('Enter the cash commitment before scheduling instalments.');
    if (!Array.isArray(p.installments) || !p.installments.length || p.installments.length > 12) fail('Provide between 1 and 12 instalments.');
    const rows = p.installments.map((x: any, i: number) => ({ id: id('N'), deal_id: st.deal.id, seq: i + 1, amount: money(x.amount, `Instalment ${i + 1} amount`, 1), due_date: date(x.due_date, `Instalment ${i + 1} due date`), note: str(x.note, 'Note', 200, false) }));
    const total = rows.reduce((a: number, r: any) => a + r.amount, 0);
    if (total !== contract) fail(`Instalments total ${exact(total)} but the cash commitment is ${exact(contract)}. They must match.`);
    if (contract < st.received) fail(`${exact(st.received)} has already been received, more than the new commitment.`);
    if (contract < st.invoiced) fail(`Invoices already total ${exact(st.invoiced)}, more than the new commitment.`);
    const old = ctx.s.installments.filter(i => i.deal_id === st.deal.id);
    const view = (xs: any[], c: number) => ({ contract_cash: c, installments: xs.map(x => ({ amount: x.amount, due_date: x.due_date })) });
    await ctx.q('delete from installments where deal_id = $1', [st.deal.id]);
    await insert(ctx.q, 'installments', rows);
    if (contract !== st.deal.contract_cash) await update(ctx.q, 'deals', st.deal.id, { contract_cash: contract });
    const text = (xs: any[]) => [...xs].sort((a, b) => a.due_date.localeCompare(b.due_date)).map(x => `${inr(x.amount)} due ${x.due_date}`).join(' + ') || 'none';
    return { entity: 'payment_schedule', id: st.deal.id, dealId: st.deal.id, summary: `${st.org.alias}: payment schedule changed from [${text(old)}] to [${text(rows)}]${p.reason ? `. Reason: ${str(p.reason, 'Reason', 200)}` : ''}`, before: view(old, st.deal.contract_cash), after: view(rows, contract) };
  },
  async 'receipt.add'(ctx, p) {
    const st = ctx.state(p.deal_id);
    const kind = oneOf(p.kind ?? 'receipt', ['receipt', 'refund', 'reversal'] as const, 'Type');
    if (!st.signed) fail('Receipts can only be posted against a signed deal.');
    const row = { id: id('R'), dataset_id: ctx.s.dataset.id, deal_id: st.deal.id, kind, amount: money(p.amount, 'Amount', 1), received_on: notFuture(date(p.received_on, 'Date'), ctx, 'Receipt date'), reference: str(p.reference, 'Reference', 80) };
    if (ctx.s.receipts.some(r => r.reference.toLowerCase() === row.reference.toLowerCase())) fail('A receipt with this reference already exists (possible duplicate).');
    if (kind === 'receipt') {
      if (!st.active) fail('This deal is cancelled; only refunds or reversals can be posted.');
      if (st.received + row.amount > st.signedCash) fail(`Overpayment: only ${exact(st.signedCash - st.received)} is outstanding.`);
    } else if (row.amount > st.received) fail(`Cannot refund more than the ${exact(st.received)} received.`);
    await insert(ctx.q, 'receipts', [row]);
    return { entity: 'receipt', id: row.id, dealId: st.deal.id, summary: `${st.org.alias}: ${kind} of ${inr(row.amount)} posted (ref ${row.reference})`, after: row };
  },
  async 'deliverable.save'(ctx, p) {
    const patch = {
      title: str(p.title, 'Deliverable', 160), owner_id: owner(ctx, p.owner_id), due_date: date(p.due_date, 'Due date'),
      status: oneOf(p.status, ['awaiting_confirmation', 'confirmed', 'in_progress', 'done'], 'Status'), evidence_status: oneOf(p.evidence_status, ['not_due', 'missing', 'captured'], 'Evidence status'),
    };
    if (p.id) { const old = find(ctx.s.deliverables, p.id, 'Deliverable'); await update(ctx.q, 'deliverables', old.id, patch); return { entity: 'deliverable', id: old.id, dealId: old.deal_id, summary: `Deliverable "${patch.title}" updated (${patch.status.replaceAll('_', ' ')})`, before: old, after: patch }; }
    const row = { id: id('L'), deal_id: ctx.state(p.deal_id).deal.id, ...patch };
    await insert(ctx.q, 'deliverables', [row]);
    return { entity: 'deliverable', id: row.id, dealId: row.deal_id, summary: `Added deliverable "${row.title}"`, after: row };
  },
  async 'task.save'(ctx, p) {
    const old = p.id ? find(ctx.s.tasks, p.id, 'Task') : null;
    const v = { ...old, ...p };
    const deal = v.deal_id ? find(ctx.s.deals, v.deal_id, 'Deal') : null;
    const org_id = deal?.org_id ?? (v.org_id ? find(ctx.s.organizations, v.org_id, 'Organisation').id : null);
    const status = oneOf(v.status ?? 'open', ['open', 'in_progress', 'done'], 'Status');
    const patch = {
      title: str(v.title, 'Title', 160), type: oneOf(v.type ?? 'Follow-up', TASK_TYPES, 'Type'), org_id, deal_id: deal?.id ?? null,
      initiative_id: v.initiative_id ? find(ctx.s.initiatives, v.initiative_id, 'Initiative').id : null,
      owner_id: owner(ctx, v.owner_id), due_date: date(v.due_date, 'Due date'), priority: oneOf(v.priority ?? 'Medium', ['High', 'Medium', 'Low'], 'Priority'),
      status, description: str(v.description, 'Description', 1000, false), evidence_link: str(v.evidence_link, 'Evidence link', 400, false),
      updated_at: ctx.now, completed_at: status === 'done' ? old?.completed_at ?? ctx.now : null,
    };
    if (patch.evidence_link && !/^https?:\/\//i.test(patch.evidence_link)) fail('Evidence link must start with http:// or https://');
    if (old) {
      await update(ctx.q, 'tasks', old.id, patch);
      const what = old.status !== status ? (status === 'done' ? 'completed' : old.status === 'done' ? 'reopened' : 'status changed') : 'updated';
      return { entity: 'task', id: old.id, dealId: patch.deal_id, summary: `Task ${what}: ${patch.title}`, before: old, after: patch };
    }
    const row = { id: id('T'), dataset_id: ctx.s.dataset.id, ...patch, creator: ctx.actor, source_key: str(p.source_key, 'Source', 120, false) || null, created_at: ctx.now };
    await insert(ctx.q, 'tasks', [row]);
    return { entity: 'task', id: row.id, dealId: row.deal_id, summary: `Task created: ${row.title}`, after: row };
  },
  async 'initiative.update'(ctx, p) {
    const old = find(ctx.s.initiatives, p.id, 'Initiative');
    const patch: Record<string, any> = {};
    for (const k of ['name', 'hypothesis', 'eligible', 'risks'] as const) if (k in p) patch[k] = str(p[k], k, 600);
    for (const k of ['planned_signed', 'planned_cash', 'budget'] as const) if (k in p) patch[k] = money(p[k], k.replace('_', ' '));
    for (const k of ['heads', 'coordinators', 'scale_at', 'stop_at', 'cohort_size'] as const) if (k in p) patch[k] = count(p[k], k.replace('_', ' '));
    if ('owner_id' in p) patch.owner_id = owner(ctx, p.owner_id);
    for (const k of ['start_date', 'end_date'] as const) if (k in p) patch[k] = date(p[k], k.replace('_', ' '));
    if ('decision' in p) patch.decision = oneOf(p.decision, ['Scale', 'Change', 'Continue test', 'Stop'], 'Decision');
    for (const k of Object.keys(patch)) if (patch[k] === (old as any)[k]) delete patch[k];
    const merged = { ...old, ...patch };
    if (merged.cohort_size < 1) fail('Test cohort must be at least 1.');
    if (merged.stop_at >= merged.scale_at) fail('The stop threshold must be below the scale threshold.');
    if (merged.end_date < merged.start_date) fail('End date is before start date.');
    if (!Object.keys(patch).length) fail('Nothing changed.');
    const decided = 'decision' in patch;
    const reason = str(p.reason, 'A reason', 400, decided || 'heads' in patch || 'coordinators' in patch || 'budget' in patch);
    if (decided) patch.decision_reason = reason;
    await update(ctx.q, 'initiatives', old.id, patch);
    if (reason) await insert(ctx.q, 'decisions', [{ id: id('DC'), dataset_id: ctx.s.dataset.id, initiative_id: old.id, kind: decided ? 'decision' : 'allocation', decision: decided ? patch.decision : `Heads ${merged.heads}, coordinators ${merged.coordinators}, budget ${exact(merged.budget)}`, reason, evidence: str(p.evidence, 'Evidence', 400, false), decided_by: ctx.actor, decided_at: ctx.now }]);
    return { entity: 'initiative', id: old.id, summary: `${old.name}: ${decided ? `decision set to ${patch.decision}` : `updated ${Object.keys(patch).join(', ').replaceAll('_', ' ')}`}`, before: Object.fromEntries(Object.keys(patch).map(k => [k, (old as any)[k]])), after: patch };
  },
  async 'recommendation.respond'(ctx, p) {
    const ini = find(ctx.s.initiatives, p.initiative_id, 'Initiative');
    const accept = !!p.accept;
    const suggestion = oneOf(p.suggestion, ['Scale', 'Change', 'Continue test', 'Stop'], 'Suggestion');
    const decision = accept ? oneOf(p.decision ?? suggestion, ['Scale', 'Change', 'Continue test', 'Stop'], 'Decision') : suggestion;
    const reason = str(p.reason, 'A reason', 400);
    await insert(ctx.q, 'decisions', [{ id: id('DC'), dataset_id: ctx.s.dataset.id, initiative_id: ini.id, kind: accept ? 'recommendation_accepted' : 'recommendation_dismissed', decision, reason, evidence: str(p.evidence, 'Evidence', 400, false), decided_by: ctx.actor, decided_at: ctx.now }]);
    if (accept) await update(ctx.q, 'initiatives', ini.id, { decision, decision_reason: reason });
    return { entity: 'initiative', id: ini.id, summary: `${ini.name}: ${accept ? 'accepted' : 'dismissed'} recommendation (${decision})` };
  },
  async 'expense.add'(ctx, p) {
    const row = { id: id('E'), dataset_id: ctx.s.dataset.id, initiative_id: find(ctx.s.initiatives, p.initiative_id, 'Initiative').id, amount: money(p.amount, 'Amount', 1), spent_on: notFuture(date(p.spent_on, 'Date'), ctx, 'Expense date'), description: str(p.description, 'Description', 200) };
    await insert(ctx.q, 'expenses', [row]);
    return { entity: 'expense', id: row.id, summary: `Acquisition expense ${exact(row.amount)}: ${row.description}`, after: row };
  },
  /** The only path by which the copilot changes data: a human confirming a stored proposal. */
  async 'ai.confirm'(ctx, p) {
    const [a] = await ctx.q('select * from ai_actions where id = $1 for update', [str(p.action_id, 'Proposal', 60)]);
    if (!a) fail('Proposal not found. It may have been cleared by a scenario reset.');
    if (a.status !== 'proposed') fail(`This proposal was already ${a.status}.`);
    const proposal = { ...(typeof a.proposal === 'string' ? JSON.parse(a.proposal) : a.proposal), ...(p.edits ?? {}) };
    const created = await handlers['task.save']({ ...ctx, actor: `AI proposal, confirmed by ${ctx.actor}` }, { ...proposal, id: undefined, status: 'open' });
    await ctx.q(`update ai_actions set status = 'confirmed', task_id = $2, resolved_at = now() where id = $1`, [a.id, created.id]);
    return { ...created, summary: `${created.summary} (from AI proposal, confirmed)` };
  },
  async 'ai.cancel'(ctx, p) {
    const rows = await ctx.q(`update ai_actions set status = 'cancelled', resolved_at = now() where id = $1 and status = 'proposed' returning id`, [str(p.action_id, 'Proposal', 60)]);
    if (!rows.length) fail('Proposal is no longer pending.');
    return { entity: 'ai_action', id: rows[0].id, summary: 'AI proposal cancelled; no data changed' };
  },
};

export async function mutate(db: Db, action: string, payload: any, actor = 'Team member') {
  const handler = Object.hasOwn(handlers, action) ? handlers[action] : fail('Unknown action.');
  if (payload?.dataset && payload.dataset !== 'techfest') fail('The historical dataset is read-only.');
  return db.tx(async q => {
    await q('select pg_advisory_xact_lock(7101)');
    const s = await loadSnapshot(q);
    const before = totals(s);
    const states = dealStates(s);
    const ctx: Ctx = { q, s, actor: String(actor).slice(0, 80), asOf: s.dataset.as_of, now: stamp(s.dataset.as_of), state: v => states.find(x => x.deal.id === v) ?? fail('Deal not found.') };
    const r = await handler(ctx, payload ?? {});
    const after = totals(await loadSnapshot(q));
    const impact = { signed: after.signed - before.signed, received: after.received - before.received, projection: after.projection - before.projection };
    await insert(q, 'audit_events', [{
      id: id('A'), dataset_id: s.dataset.id, entity: r.entity, entity_id: r.id, deal_id: r.dealId ?? null, action, summary: r.summary,
      before: r.before ? JSON.stringify(r.before) : null, after: r.after ? JSON.stringify(r.after) : null, impact: JSON.stringify(impact), actor: ctx.actor, at: new Date().toISOString(),
    }]);
    return { id: r.id, summary: r.summary, impact, totals: { signed: after.signed, received: after.received, projection: after.projection, gap: after.gap }, asOfIst: istDate(ctx.now) };
  });
}

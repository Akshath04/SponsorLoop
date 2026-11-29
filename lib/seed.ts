// Builds the SIMULATED Techfest operating scenario. Deterministic: same output every run.
// Every organisation, person, deal and payment here is invented. Only the base targets come from recalled history.
import type { Snapshot, Deal, Initiative, Org } from './types.ts';
import { addDays, PARTIES, MOTIVATIONS } from './format.ts';

export const DATASET_ID = 'techfest';
const START = '2026-07-03', AS_OF = '2026-11-29', OPENING = '2027-01-03';
const L = 100000;

type Profile = 'demo' | 'paid' | 'half' | 'half_after' | 'after' | 'due' | 'uninvoiced' | 'overdue' | 'split_after';
const LANES: { id: string; name: string; ini: string; orgs: number; conv: number; prop: number; mou: number; uncontacted: number; signed: [number, Profile][]; motives: string[]; industry: string[]; suffix: string[] }[] = [
  { id: 'returning', name: 'Returning sponsors', ini: 'ini-renewal', orgs: 30, conv: 27, prop: 24, mou: 2, uncontacted: 0,
    signed: [[10, 'demo'], [8, 'paid'], [7.5, 'half'], [6, 'paid'], [6, 'after'], [5, 'paid'], [5, 'paid'], [5, 'due'], [4.5, 'paid'], [4, 'overdue'], [4, 'half_after'], [4, 'paid'], [3.5, 'due'], [3, 'paid'], [3, 'overdue'], [2.5, 'paid'], [2, 'uninvoiced'], [1, 'paid']],
    motives: ['Hiring', 'Institutional association'], industry: ['Deep tech', 'Manufacturing', 'Software', 'Finance'], suffix: ['Technologies', 'Labs', 'Systems', 'Industries'] },
  { id: 'warm', name: 'Warm and inbound leads', ini: 'ini-inbound', orgs: 35, conv: 19, prop: 10, mou: 1, uncontacted: 0, signed: [[6, 'half'], [5, 'uninvoiced'], [4, 'paid']],
    motives: ['Brand visibility', 'Hiring', 'Event ownership'], industry: ['Consumer', 'Software', 'Education', 'Mobility'], suffix: ['Works', 'Digital', 'Collective', 'Studios'] },
  { id: 'embassy', name: 'Embassies and cultural institutions', ini: 'ini-approval', orgs: 40, conv: 12, prop: 5, mou: 1, uncontacted: 0, signed: [[3, 'after']],
    motives: ['Institutional association', 'Student engagement'], industry: ['Culture', 'Education'], suffix: ['Cultural Forum', 'Exchange Office', 'Council'] },
  { id: 'bank', name: 'Banks and PSUs', ini: 'ini-approval', orgs: 65, conv: 14, prop: 7, mou: 1, uncontacted: 3, signed: [[8, 'split_after']],
    motives: ['Account openings or loans', 'Brand visibility', 'Institutional association'], industry: ['Banking', 'Public sector'], suffix: ['Bank', 'Public Corporation', 'Finance Board'] },
  { id: 'comparable', name: 'Comparable-festival sponsors', ini: 'ini-verified', orgs: 100, conv: 17, prop: 8, mou: 0, uncontacted: 6, signed: [[4, 'overdue']],
    motives: ['Brand visibility', 'Student engagement', 'Product launch'], industry: ['Consumer', 'Media', 'Food and beverage', 'Mobility'], suffix: ['Foods', 'Media', 'Wear', 'Motors', 'Devices'] },
  { id: 'research', name: 'Event-specific (research conference)', ini: 'ini-verified', orgs: 60, conv: 15, prop: 8, mou: 1, uncontacted: 3, signed: [[8, 'half'], [4, 'due']],
    motives: ['Relevant research topic', 'Event ownership', 'Hiring'], industry: ['Smart manufacturing', 'Semiconductors', 'Industrial automation'], suffix: ['Robotics', 'Semicon', 'Automation', 'Precision'] },
];
const FIRST = ['Quartz', 'Falcon', 'Cobalt', 'Lantern', 'Meridian', 'Sable', 'Tundra', 'Vertex', 'Ochre', 'Zephyr', 'Basalt', 'Comet', 'Delta', 'Ember', 'Fjord', 'Granite', 'Harbor', 'Ivory', 'Juniper', 'Kestrel', 'Lumen', 'Mosaic', 'Nova', 'Onyx'];
const SECOND = ['Ridge', 'Peak', 'Arc', 'Field', 'Gate', 'Crest', 'Wave', 'Spire', 'Grove', 'Point', 'Line', 'Forge', 'Bridge', 'Harvest'];

export function buildScenario(): Snapshot {
  let state = 42;
  const rnd = () => (state = (state * 1103515245 + 12345) % 2147483648) / 2147483648;
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const day = (n: number) => addDays(START, n);
  const clamp = (d: string) => (d > AS_OF ? AS_OF : d);
  const ts = (d: string, h = 11) => `${d}T${String(h - 5).padStart(2, '0')}:30:00.000Z`; // h = IST hour

  const s: Snapshot = {
    dataset: { id: DATASET_ID, name: 'Techfest IIT Madras — Operating Scenario', kind: 'simulated', read_only: false, as_of: AS_OF, campaign_start: START, festival_opening: OPENING,
      provenance: 'Simulated operating records. Base targets are anchored to a recalled prior-festival benchmark (~330 contacted, 35 sponsors, ~₹1.60Cr confirmed cash, ~₹1.20Cr received by opening). Intermediate stages, stretch targets and every deal-level record are model assumptions or invented.',
      acquisition_budget: 15000, cores: 2, heads: 9, coordinators: 18 },
    owners: [], lanes: LANES.map((l, i) => ({ id: l.id, name: l.name, priority: i + 1 })), initiatives: [], organizations: [], contacts: [], interactions: [], deals: [], proposals: [], blockers: [], signatures: [], invoices: [], installments: [], receipts: [], deliverables: [], tasks: [], decisions: [], expenses: [], targets: [], audit_events: [],
  };
  const ds = DATASET_ID;
  const heads = ['Aster', 'Banyan', 'Cedar', 'Deodar', 'Elm', 'Fir', 'Gulmohar', 'Hazel', 'Indigo'];
  ['Orion', 'Vega'].forEach((n, i) => s.owners.push({ id: `core-${i + 1}`, dataset_id: ds, name: `Core ${n}`, role: 'core' }));
  heads.forEach((n, i) => s.owners.push({ id: `head-${i + 1}`, dataset_id: ds, name: `Head ${n}`, role: 'head' }));
  for (let i = 1; i <= 18; i++) s.owners.push({ id: `coord-${i}`, dataset_id: ds, name: `Coordinator ${String(i).padStart(2, '0')}`, role: 'coordinator' });
  const laneHeads: Record<string, string[]> = { returning: ['head-1', 'head-2'], warm: ['head-3'], embassy: ['head-4'], bank: ['head-5', 'head-6'], comparable: ['head-7', 'head-8'], research: ['head-9'] };

  const ini = (x: Partial<Initiative> & Pick<Initiative, 'id' | 'name' | 'priority'>) => s.initiatives.push({
    dataset_id: ds, start_date: START, end_date: OPENING, decision: 'Continue test', decision_reason: '', ...x,
  } as Initiative);
  ini({ id: 'ini-renewal', name: 'Returning sponsor renewal and upgrade sprint', priority: 1, planned_signed: 13 * L, planned_cash: 975000, heads: 2, coordinators: 4, budget: 2000, owner_id: 'head-1', end_date: day(90),
    hypothesis: 'A satisfied past sponsor with a hiring need will accept a relevant upgrade (for example ₹5L → ₹7.5L with an extra event). If declined after one more thoughtful attempt, keep the previous package.', eligible: 'Past sponsors with a good prior experience, an active hiring need and a realistic budget.', risks: 'Pushing the upgrade could endanger a sound renewal. Never trade the renewal for the uplift.',
    kpi_key: 'renewal_proposals', kpi_label: 'Tailored proposals in the first 10 past sponsors approached', cohort_size: 10, scale_at: 7, stop_at: 4,
    scale_action: 'Approach the rest of the renewal list with the tested upgrade offer.', change_action: 'Revise the hiring proposition and ask previous heads for context.', stop_action: 'Stop pushing the upgrade pitch; continue ordinary renewals.' });
  ini({ id: 'ini-collection', name: 'Invoice and collection sprint', priority: 2, planned_signed: 0, planned_cash: 1050000, heads: 1, coordinators: 2, budget: 2000, owner_id: 'head-2', start_date: day(45),
    hypothesis: 'Invoicing within 1–2 days of a fully signed MoU plus personal reminders by the deal owner raises the opening-day collection share from 75% toward 80%. It changes timing only; it adds no signed value.', eligible: 'Every signed cash deal.', risks: 'Sponsor payment terms may place cash after opening regardless of reminders.',
    kpi_key: 'invoice_timeliness', kpi_label: '% of eligible MoUs invoiced within 2 days', cohort_size: 10, scale_at: 90, stop_at: 60,
    scale_action: 'Keep the cadence and apply it to every new MoU.', change_action: 'Assign an owner to each late invoice and escalate instalments due soon.', stop_action: 'Replace the cadence: cores review every unsigned and uninvoiced MoU daily.' });
  ini({ id: 'ini-inbound', name: 'Warm and inbound response desk', priority: 3, planned_signed: 14 * L, planned_cash: 1050000, heads: 1, coordinators: 2, budget: 1000, owner_id: 'head-3',
    hypothesis: 'Responding immediately and reaching whoever controls the budget keeps interested companies from going cold.', eligible: 'Inbound enquiries and warm introductions.', risks: 'A developer or product manager may be interested but unable to approve; ask for the HR, marketing or managerial decision-maker.',
    kpi_key: 'inbound_meetings', kpi_label: 'Meetings from the first 10 warm leads', cohort_size: 10, scale_at: 6, stop_at: 3,
    scale_action: 'Keep dedicated ownership.', change_action: 'Revise the response and qualification questions.', stop_action: 'Drop the standard sequence and handle leads individually.' });
  ini({ id: 'ini-approval', name: 'Approval-ready proposal kit', priority: 4, planned_signed: 11 * L, planned_cash: 825000, heads: 3, coordinators: 6, budget: 4000, owner_id: 'head-5',
    hypothesis: 'Mapping approvers early and answering legal, finance, audience and deliverable questions upfront shortens approval.', eligible: 'Deals that need internal approval, especially banks, PSUs and institutions.', risks: 'Sponsor-side legal is slow and outside our control; IITM signatures also take time.',
    kpi_key: 'approval_clarity', kpi_label: 'Of the first 10 approval-heavy proposals, those with a named approver and dated next step', cohort_size: 10, scale_at: 8, stop_at: 4,
    scale_action: 'Use the kit on all approval-heavy deals.', change_action: 'Add the missing finance, legal or deliverable answers.', stop_action: 'Replace the generic pack with sponsor-specific answers.' });
  ini({ id: 'ini-verified', name: 'Verified-contact prospecting (incl. research conference)', priority: 5, planned_signed: 12 * L, planned_cash: 9 * L, heads: 2, coordinators: 4, budget: 6000, owner_id: 'head-7', end_date: day(120),
    hypothesis: 'LinkedIn-first research, then contact tools, to reach the real budget owner outperforms generic cold outreach. Event pitches stay selective and focused on the research conference.', eligible: 'Comparable-festival sponsors, timely launch signals and research-conference fits.', risks: 'Cold outreach often gets no response. Generic cold outreach and non-research event pitches start at low priority.',
    kpi_key: 'qualified_conversations', kpi_label: 'Qualified conversations from the first 40 companies', cohort_size: 40, scale_at: 10, stop_at: 5,
    scale_action: 'Expand this prospect segment.', change_action: 'Change the contact role, introduction route or pitch.', stop_action: 'Pause this cold segment and move head time to stronger sources.' });

  let nOrg = 0, nName = 0, nDeal = 0, nInt = 0, nSig = 0, nInv = 0, nRec = 0;
  const addInt = (org: Org, type: Snapshot['interactions'][number]['type'], date: string, summary: string, extra: Partial<Snapshot['interactions'][number]> = {}) =>
    s.interactions.push({ id: `I${String(++nInt).padStart(4, '0')}`, dataset_id: ds, org_id: org.id, contact_id: `C-${org.id}`, deal_id: null, type, channel: type === 'meeting' ? 'video call' : type === 'call' ? 'phone' : 'email',
      meaningful: ['reply', 'meeting', 'call'].includes(type), occurred_at: ts(clamp(date), 9 + (nInt % 8)), summary: `${summary} (simulated)`, needs_response: false, next_action: '', next_action_due: null, ...extra });

  let heavyOpen = 0, blockerCount = 0;
  for (const lane of LANES) {
    for (let k = 0; k < lane.orgs; k++) {
      const n = ++nOrg;
      const demo = lane.id === 'returning' && k === 0;
      const alias = demo ? 'Nimbus Forge Technologies' : `${FIRST[nName % 24]} ${SECOND[(Math.floor(nName / 24) + nName) % 14]} ${lane.suffix[k % lane.suffix.length]}`;
      nName++;
      const nSigned = lane.signed.length;
      const level = k < nSigned ? 'signed' : k < nSigned + lane.mou ? 'mou' : k < lane.prop ? 'proposal' : k < lane.conv ? 'conversation' : k < lane.orgs - lane.uncontacted ? 'contacted' : 'new';
      // First-contact day. Prospecting lanes are spread out so test cohorts mix outcomes.
      const firstDay = lane.id === 'returning' ? int(1, 25) : lane.id === 'warm' ? int(2, 100) : int(5, 95);
      const owner = demo ? 'head-1' : laneHeads[lane.id][k % laneHeads[lane.id].length];
      const org: Org = { id: `O${String(n).padStart(3, '0')}`, dataset_id: ds, alias, industry: pick(lane.industry), lane_id: lane.id, initiative_id: lane.ini,
        motivation: demo ? 'Hiring' : lane.motives[k % lane.motives.length] ?? MOTIVATIONS[0], owner_id: owner, created_at: day(Math.max(0, firstDay - int(1, 5))), tags: lane.id === 'returning' && k % 9 === 4 ? 'bank' : '' };
      s.organizations.push(org);
      const verified = level === 'signed' || level === 'mou' || level === 'proposal' ? true : level === 'conversation' ? k % 4 !== 0 : level === 'new' ? k % 2 === 0 : k % 4 === 1;
      const weakRole = lane.id === 'warm' && level === 'conversation' && k % 3 === 0;
      s.contacts.push({ id: `C-${org.id}`, org_id: org.id, alias: `Contact ${String(n).padStart(3, '0')}`,
        role: weakRole ? 'Product Manager' : pick(['HR Manager', 'Marketing Manager', 'Brand Lead', 'Partnerships Manager']),
        decision_role: weakRole ? 'influencer' : verified ? 'decision_maker' : 'unknown', verification: verified ? 'verified' : 'unverified',
        verification_evidence: verified ? 'Role confirmed in a recorded exchange or profile check (simulated)' : '' });
      if (level === 'new') continue;

      const d0 = day(firstDay);
      if (lane.id === 'warm') addInt(org, 'inbound', d0, 'Inbound interest in partnering');
      addInt(org, 'outreach', lane.id === 'warm' ? d0 : d0, 'Outreach with the sponsorship deck');
      if (level === 'contacted') {
        const tries = k % 5 === 0 ? 4 : int(0, 2);
        for (let t = 1; t <= tries; t++) addInt(org, 'reminder', addDays(d0, t * 6), `Reminder ${t}, no reply`);
        continue;
      }
      addInt(org, 'reply', addDays(d0, int(1, 6)), 'Contact replied and asked for details');
      if (lane.id === 'warm' ? k % 3 !== 1 : level !== 'conversation' || k % 3 === 0) addInt(org, 'meeting', addDays(d0, int(7, 12)), 'Discovery meeting on sponsor goals');
      if (level === 'conversation') {
        if (k % 4 === 1) addInt(org, 'call', clamp(addDays(AS_OF, -int(5, 12))), 'Call on fit', { next_action: 'Send a tailored package', next_action_due: addDays(AS_OF, int(-4, 3)) });
        continue;
      }

      const spec = level === 'signed' ? lane.signed[k] : null;
      const value = spec ? spec[0] * L : (lane.id === 'returning' ? int(4, 12) : lane.id === 'bank' ? int(6, 14) : int(3, 10)) * 50000;
      const dealId = `D${String(++nDeal).padStart(3, '0')}`;
      const heavy = lane.id === 'bank' || lane.id === 'embassy';
      const mouIdx = level === 'mou' ? k - nSigned : -1;
      const profile = spec?.[1];
      const signedDay = !profile ? '' : demo ? addDays(AS_OF, -24) : profile === 'uninvoiced' ? addDays(AS_OF, lane.id === 'warm' ? -4 : -6) : profile === 'paid' ? addDays(AS_OF, -int(40, 70)) : addDays(AS_OF, -int(22, 38));
      const proposalDay = profile ? addDays(signedDay, -int(14, 28)) : addDays(AS_OF, -int(3, 45));
      const propAt = proposalDay < addDays(d0, 8) ? clamp(addDays(d0, 8)) : proposalDay;
      let approver = '', nextDecision: string | null = null;
      if (heavy && !profile && heavyOpen++ % 2 === 0) { approver = 'Regional approval committee (simulated)'; nextDecision = addDays(AS_OF, int(3, 14)); }
      if (level === 'mou') nextDecision = addDays(AS_OF, mouIdx === 0 && lane.id === 'returning' ? -2 : int(2, 10));
      const deal: Deal = { id: dealId, dataset_id: ds, org_id: org.id, title: demo ? 'Associate sponsorship renewal and upgrade' : lane.id === 'research' ? 'Research conference partnership' : 'Festival partnership',
        initiative_id: lane.ini, owner_id: owner,
        stage: level === 'signed' ? 'mou_in_progress' : level === 'mou' ? 'mou_in_progress' : k % 7 === 3 ? 'verbal_agreement' : k % 11 === 10 ? 'lost' : 'proposal_sent',
        estimated_value: value, contract_cash: level === 'signed' || level === 'mou' ? value : 0, in_kind_value: k % 8 === 5 ? 50000 : 0,
        previous_value: lane.id === 'returning' ? (demo ? 750000 : Math.max(50000, value - (k % 3 === 0 ? 100000 : k % 3 === 1 ? 50000 : 0))) : null,
        payment_terms: profile === 'after' ? 'Full payment after proof of branding' : profile === 'half_after' || profile === 'split_after' ? '50% before opening, 50% after proof of branding' : level === 'signed' || level === 'mou' ? 'Payable before festival opening' : '',
        approval_heavy: heavy, approver, next_decision_date: nextDecision, cancelled_at: null, cancel_reason: '', simulated: true, created_at: propAt };
      s.deals.push(deal);
      s.proposals.push({ id: `P-${dealId}-1`, deal_id: dealId, version: 1, sent_at: propAt, cash_value: value, in_kind_value: deal.in_kind_value, package: lane.id === 'research' ? 'Conference title or associate slot, talk, student reach' : 'Tiered branding, stall and student engagement' });
      if (k % 6 === 2) s.proposals.push({ id: `P-${dealId}-2`, deal_id: dealId, version: 2, sent_at: clamp(addDays(propAt, 5)), cash_value: value, in_kind_value: deal.in_kind_value, package: 'Revised deliverables after sponsor feedback' });
      const quiet = deal.stage === 'proposal_sent' && k % 3 === 0;
      if (!profile && !quiet) addInt(org, 'call', addDays(AS_OF, -int(2, 9)), 'Follow-up call on the proposal', { deal_id: dealId, next_action: k % 2 ? 'Confirm decision timeline' : '', next_action_due: k % 2 ? addDays(AS_OF, int(-3, 4)) : null });

      if (!profile && heavy && blockerCount < 7 && deal.stage !== 'lost') {
        const stale = blockerCount % 2 === 0;
        s.blockers.push({ id: `B${++blockerCount}`, deal_id: dealId, side: blockerCount % 4 === 0 ? 'iitm' : 'sponsor', category: pick(['legal review', 'finance approval', 'audience question']),
          question: pick(['Legal wants changes to the indemnity clause', 'Finance asks for a footfall break-up', 'Needs confirmation of branding placements']), opened_at: addDays(AS_OF, -20), last_progress_at: addDays(AS_OF, stale ? -int(8, 15) : -int(1, 5)), resolved_at: null, resolution: '' });
      }
      PARTIES.forEach((party, p) => {
        if (profile) s.signatures.push({ id: `S${++nSig}`, deal_id: dealId, party, signed_at: ts(p === 4 ? signedDay : addDays(signedDay, p - 5), 15) });
        else if (level === 'mou') {
          // Two of the agreed deals wait only on IITM signatories.
          const done = (lane.id === 'returning' || lane.id === 'bank') && mouIdx === 0 ? p < 2 : p < 1;
          s.signatures.push({ id: `S${++nSig}`, deal_id: dealId, party, signed_at: done ? ts(addDays(AS_OF, -int(3, 12)), 15) : null });
        }
      });
      if (!profile) continue;

      addInt(org, 'meeting', addDays(signedDay, -6), 'Scope and payment terms agreed', { deal_id: dealId });
      const inst = (seq: number, amount: number, due: string) => s.installments.push({ id: `N-${dealId}-${seq}`, deal_id: dealId, seq, amount, due_date: due, note: 'Simulated schedule' });
      const receipt = (amount: number, on: string) => s.receipts.push({ id: `R${++nRec}`, dataset_id: ds, deal_id: dealId, kind: 'receipt', amount, received_on: clamp(on), reference: `SIM-UTR-${String(nRec).padStart(4, '0')}` });
      const half = value / 2;
      if (profile === 'demo') inst(1, value, '2026-12-15');
      else if (profile === 'paid') { inst(1, value, addDays(signedDay, 20)); receipt(value, addDays(signedDay, int(10, 22))); }
      else if (profile === 'half') { inst(1, half, addDays(signedDay, 15)); inst(2, half, '2026-12-22'); receipt(half, addDays(signedDay, 14)); }
      else if (profile === 'half_after') { inst(1, half, addDays(signedDay, 15)); inst(2, half, '2027-01-20'); receipt(half, addDays(signedDay, 13)); }
      else if (profile === 'split_after') { inst(1, half, '2026-12-24'); inst(2, half, '2027-01-25'); }
      else if (profile === 'after') inst(1, value, '2027-01-22');
      else if (profile === 'overdue') inst(1, value, addDays(AS_OF, -int(4, 15)));
      else inst(1, value, profile === 'uninvoiced' ? '2026-12-12' : '2026-12-18');
      if (profile !== 'uninvoiced') {
        const lag = !demo && k % 5 === 3 ? int(4, 7) : 1 + (k % 2);
        s.invoices.push({ id: `V${++nInv}`, deal_id: dealId, number: `SIM-INV-${String(nInv).padStart(3, '0')}`, amount: value, sent_at: clamp(addDays(signedDay, lag)) });
      }
      const items = ['Banner and standee placement', lane.id === 'research' ? 'Conference talk slot' : 'Stall allocation', 'Proof-of-branding photographs'];
      items.forEach((title, j) => {
        const due = j === 2 ? '2027-01-10' : addDays(AS_OF, int(4, 30));
        s.deliverables.push({ id: `L-${dealId}-${j}`, deal_id: dealId, title, owner_id: owner, due_date: due, status: j === 2 ? 'confirmed' : pick(['awaiting_confirmation', 'confirmed', 'in_progress']), evidence_status: 'not_due' });
      });
    }
  }
  // Three inbound messages still waiting for a reply.
  s.organizations.filter(o => o.lane_id === 'warm').slice(20, 23).forEach((o, i) => addInt(o, 'inbound', addDays(AS_OF, -i), 'Asked about stall options and pricing', { needs_response: true }));

  const task = (title: string, type: string, orgIdx: number | null, owner: string, due: string, priority = 'Medium', extra: Partial<Snapshot['tasks'][number]> = {}) => {
    const o = orgIdx == null ? null : s.organizations[orgIdx];
    s.tasks.push({ id: `T${String(s.tasks.length + 1).padStart(3, '0')}`, dataset_id: ds, title, type, org_id: o?.id ?? null, deal_id: o ? s.deals.find(d => d.org_id === o.id)?.id ?? null : null, initiative_id: o?.initiative_id ?? null,
      owner_id: owner, due_date: due, priority, status: 'open', description: 'Seeded simulated task', evidence_link: '', creator: 'Scenario seed', source_key: null, created_at: ts(addDays(AS_OF, -6)), updated_at: ts(addDays(AS_OF, -6)), completed_at: null, ...extra });
  };
  task('Monthly pipeline review: all five initiatives', 'Review', null, 'core-1', addDays(AS_OF, 2), 'High');
  task('Collect updated payment dates from unpaid signed sponsors', 'Collection', null, 'head-2', addDays(AS_OF, -2), 'High', { initiative_id: 'ini-collection' });
  task('Confirm stall plan with sponsor', 'Deliverable', 1, 'head-2', addDays(AS_OF, 5));
  task('Prepare approval question pack', 'Approval', null, 'head-5', addDays(AS_OF, 4), 'Medium', { initiative_id: 'ini-approval' });
  task('Find verified decision-makers for research conference list', 'Prospecting', null, 'head-9', addDays(AS_OF, -1), 'Medium', { initiative_id: 'ini-verified' });
  task('Share sponsor deck with new warm lead', 'Follow-up', 31, 'head-3', addDays(AS_OF, 1), 'Medium', { status: 'in_progress' });
  task('Thank-you note after MoU', 'Follow-up', 3, 'head-2', addDays(AS_OF, -12), 'Low', { status: 'done', completed_at: ts(addDays(AS_OF, -11)) });
  task('Host sponsor contact on opening day', 'On-site duty', 0, 'head-1', OPENING, 'Medium', { description: 'Receive the visiting contact and walk through branding placements' });
  task('Conference partner arrival and talk slot', 'On-site duty', s.organizations.findIndex(o => o.lane_id === 'research'), 'head-9', addDays(OPENING, 1));

  s.expenses.push(
    { id: 'E1', dataset_id: ds, initiative_id: 'ini-renewal', amount: 1100, spent_on: day(20), description: 'Proposal printing (simulated)' },
    { id: 'E2', dataset_id: ds, initiative_id: 'ini-verified', amount: 2400, spent_on: day(35), description: 'Contact-tool credits (simulated)' },
    { id: 'E3', dataset_id: ds, initiative_id: 'ini-verified', amount: 1400, spent_on: day(96), description: 'Contact-tool credits (simulated)' },
    { id: 'E4', dataset_id: ds, initiative_id: 'ini-approval', amount: 1500, spent_on: day(60), description: 'Proposal kit design (simulated)' });
  const target = (scenario: 'base' | 'stretch', p: number, c: number, pr: number, sg: number, v: number, cash: number) =>
    s.targets.push({ id: `TG-${scenario}`, dataset_id: ds, scenario, prospects: p, conversations: c, proposals: pr, signed: sg, signed_value: v, cash, version: 'Six-month plan v1', effective_at: START });
  target('base', 330, 116, 70, 35, 160 * L, 120 * L);
  target('stretch', 390, 140, 84, 42, 210 * L, 168 * L);
  return s;
}

export type Dataset = {
  id: string; name: string; kind: string; read_only: boolean; as_of: string; campaign_start: string;
  festival_opening: string; provenance: string; acquisition_budget: number; cores: number; heads: number; coordinators: number;
};
export type Owner = { id: string; dataset_id: string; name: string; role: 'core' | 'head' | 'coordinator' };
export type Lane = { id: string; name: string; priority: number };
export type Initiative = {
  id: string; dataset_id: string; name: string; priority: number; hypothesis: string; eligible: string; risks: string;
  planned_signed: number; planned_cash: number; heads: number; coordinators: number; budget: number; owner_id: string;
  start_date: string; end_date: string; kpi_key: string; kpi_label: string; cohort_size: number; scale_at: number; stop_at: number;
  scale_action: string; change_action: string; stop_action: string; decision: string; decision_reason: string;
};
export type Org = {
  id: string; dataset_id: string; alias: string; industry: string; lane_id: string; initiative_id: string | null;
  motivation: string; owner_id: string; created_at: string; tags: string;
};
export type Contact = {
  id: string; org_id: string; alias: string; role: string; decision_role: 'decision_maker' | 'influencer' | 'unknown';
  verification: 'verified' | 'unverified'; verification_evidence: string;
};
export type Interaction = {
  id: string; dataset_id: string; org_id: string; contact_id: string | null; deal_id: string | null;
  type: 'outreach' | 'reminder' | 'inbound' | 'reply' | 'call' | 'meeting' | 'objection' | 'note';
  channel: string; meaningful: boolean; occurred_at: string; summary: string; needs_response: boolean;
  next_action: string; next_action_due: string | null;
};
export type Deal = {
  id: string; dataset_id: string; org_id: string; title: string; initiative_id: string | null; owner_id: string;
  stage: string; estimated_value: number; contract_cash: number; in_kind_value: number; previous_value: number | null;
  payment_terms: string; approval_heavy: boolean; approver: string; next_decision_date: string | null;
  cancelled_at: string | null; cancel_reason: string; simulated: boolean; created_at: string;
};
export type Proposal = { id: string; deal_id: string; version: number; sent_at: string; cash_value: number; in_kind_value: number; package: string };
export type Blocker = {
  id: string; deal_id: string; side: 'sponsor' | 'iitm'; category: string; question: string; opened_at: string;
  last_progress_at: string; resolved_at: string | null; resolution: string;
};
export type Signature = { id: string; deal_id: string; party: string; signed_at: string | null };
export type Invoice = { id: string; deal_id: string; number: string; amount: number; sent_at: string };
export type Installment = { id: string; deal_id: string; seq: number; amount: number; due_date: string; note: string };
export type Receipt = { id: string; dataset_id: string; deal_id: string; kind: 'receipt' | 'refund' | 'reversal'; amount: number; received_on: string; reference: string };
export type Deliverable = { id: string; deal_id: string; title: string; owner_id: string; due_date: string; status: string; evidence_status: string };
export type Task = {
  id: string; dataset_id: string; title: string; type: string; org_id: string | null; deal_id: string | null; initiative_id: string | null;
  owner_id: string; due_date: string; priority: string; status: string; description: string; evidence_link: string; creator: string;
  source_key: string | null; created_at: string; updated_at: string; completed_at: string | null;
};
export type Decision = { id: string; dataset_id: string; initiative_id: string; kind: string; decision: string; reason: string; evidence: string; decided_by: string; decided_at: string };
export type Expense = { id: string; dataset_id: string; initiative_id: string; amount: number; spent_on: string; description: string };
export type Target = {
  id: string; dataset_id: string; scenario: 'base' | 'stretch'; prospects: number; conversations: number; proposals: number;
  signed: number; signed_value: number; cash: number; version: string; effective_at: string;
};
export type AuditEvent = {
  id: string; dataset_id: string; entity: string; entity_id: string; deal_id: string | null; action: string; summary: string;
  before: any; after: any; impact: { signed: number; received: number; projection: number } | null; actor: string; at: string;
};

export type Snapshot = {
  dataset: Dataset; owners: Owner[]; lanes: Lane[]; initiatives: Initiative[]; organizations: Org[]; contacts: Contact[];
  interactions: Interaction[]; deals: Deal[]; proposals: Proposal[]; blockers: Blocker[]; signatures: Signature[];
  invoices: Invoice[]; installments: Installment[]; receipts: Receipt[]; deliverables: Deliverable[]; tasks: Task[];
  decisions: Decision[]; expenses: Expense[]; targets: Target[]; audit_events: AuditEvent[];
};

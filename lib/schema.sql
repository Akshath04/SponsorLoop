-- Operating-scenario tables. Money = whole rupees. Business dates = date, events = timestamptz.
-- The CampusFest dataset is deliberately NOT here: it is served read-only from data/risa-raw.json.

create table if not exists datasets (
  id text primary key, name text not null, kind text not null, read_only boolean not null default false,
  as_of date not null, campaign_start date not null, festival_opening date not null, provenance text not null,
  acquisition_budget integer not null check (acquisition_budget >= 0),
  cores integer not null, heads integer not null, coordinators integer not null
);
create table if not exists owners (
  id text primary key, dataset_id text not null references datasets, name text not null,
  role text not null check (role in ('core','head','coordinator'))
);
create table if not exists lanes (id text primary key, name text not null, priority integer not null);
create table if not exists initiatives (
  id text primary key, dataset_id text not null references datasets, name text not null, priority integer not null,
  hypothesis text not null, eligible text not null, risks text not null,
  planned_signed integer not null check (planned_signed >= 0), planned_cash integer not null check (planned_cash >= 0),
  heads integer not null check (heads >= 0), coordinators integer not null check (coordinators >= 0),
  budget integer not null check (budget >= 0), owner_id text not null references owners,
  start_date date not null, end_date date not null,
  kpi_key text not null, kpi_label text not null, cohort_size integer not null check (cohort_size > 0),
  scale_at integer not null, stop_at integer not null,
  scale_action text not null, change_action text not null, stop_action text not null,
  decision text not null default 'Continue test' check (decision in ('Scale','Change','Continue test','Stop')),
  decision_reason text not null default ''
);
create table if not exists organizations (
  id text primary key, dataset_id text not null references datasets, alias text not null, industry text not null,
  lane_id text not null references lanes, initiative_id text references initiatives,
  motivation text not null, owner_id text not null references owners, created_at date not null,
  tags text not null default '',
  unique (dataset_id, alias)
);
create table if not exists contacts (
  id text primary key, org_id text not null references organizations, alias text not null, role text not null,
  decision_role text not null check (decision_role in ('decision_maker','influencer','unknown')),
  verification text not null check (verification in ('verified','unverified')),
  verification_evidence text not null default ''
);
create table if not exists interactions (
  id text primary key, dataset_id text not null references datasets, org_id text not null references organizations,
  contact_id text references contacts, deal_id text,
  type text not null check (type in ('outreach','reminder','inbound','reply','call','meeting','objection','note')),
  channel text not null, meaningful boolean not null default false, occurred_at timestamptz not null,
  summary text not null, needs_response boolean not null default false,
  next_action text not null default '', next_action_due date
);
create table if not exists deals (
  id text primary key, dataset_id text not null references datasets, org_id text not null references organizations,
  title text not null, initiative_id text references initiatives, owner_id text not null references owners,
  stage text not null check (stage in ('prospect','contacted','conversation','proposal_sent','verbal_agreement','mou_in_progress','paused','lost')),
  estimated_value integer not null check (estimated_value >= 0),
  contract_cash integer not null default 0 check (contract_cash >= 0),
  in_kind_value integer not null default 0 check (in_kind_value >= 0),
  previous_value integer check (previous_value >= 0),
  payment_terms text not null default '', approval_heavy boolean not null default false,
  approver text not null default '', next_decision_date date,
  cancelled_at date, cancel_reason text not null default '', simulated boolean not null default true,
  created_at date not null
);
create table if not exists proposals (
  id text primary key, deal_id text not null references deals, version integer not null, sent_at date not null,
  cash_value integer not null check (cash_value >= 0), in_kind_value integer not null default 0 check (in_kind_value >= 0),
  package text not null, unique (deal_id, version)
);
create table if not exists blockers (
  id text primary key, deal_id text not null references deals, side text not null check (side in ('sponsor','iitm')),
  category text not null, question text not null, opened_at date not null, last_progress_at date not null,
  resolved_at date, resolution text not null default ''
);
create table if not exists signatures (
  id text primary key, deal_id text not null references deals,
  party text not null check (party in ('sponsor_legal','sponsor_signatory','dean_students','cocurricular_advisor','cocurricular_secretary')),
  signed_at timestamptz, unique (deal_id, party)
);
create table if not exists invoices (
  id text primary key, deal_id text not null references deals, number text not null unique,
  amount integer not null check (amount > 0), sent_at date not null
);
create table if not exists installments (
  id text primary key, deal_id text not null references deals, seq integer not null,
  amount integer not null check (amount > 0), due_date date not null, note text not null default '',
  unique (deal_id, seq)
);
-- Receipts and adjustments: refunds/reversals are rows with kind <> 'receipt' and a positive amount.
create table if not exists receipts (
  id text primary key, dataset_id text not null references datasets, deal_id text not null references deals,
  kind text not null check (kind in ('receipt','refund','reversal')),
  amount integer not null check (amount > 0), received_on date not null, reference text not null,
  unique (dataset_id, reference)
);
create table if not exists deliverables (
  id text primary key, deal_id text not null references deals, title text not null, owner_id text not null references owners,
  due_date date not null, status text not null check (status in ('awaiting_confirmation','confirmed','in_progress','done')),
  evidence_status text not null check (evidence_status in ('not_due','missing','captured'))
);
create table if not exists tasks (
  id text primary key, dataset_id text not null references datasets, title text not null, type text not null,
  org_id text references organizations, deal_id text references deals, initiative_id text references initiatives,
  owner_id text not null references owners, due_date date not null,
  priority text not null check (priority in ('High','Medium','Low')),
  status text not null check (status in ('open','in_progress','done')),
  description text not null default '', evidence_link text not null default '', creator text not null,
  source_key text, created_at timestamptz not null, updated_at timestamptz not null, completed_at timestamptz
);
create table if not exists decisions (
  id text primary key, dataset_id text not null references datasets, initiative_id text not null references initiatives,
  kind text not null check (kind in ('decision','recommendation_accepted','recommendation_dismissed','allocation')),
  decision text not null, reason text not null, evidence text not null default '', decided_by text not null,
  decided_at timestamptz not null
);
create table if not exists expenses (
  id text primary key, dataset_id text not null references datasets, initiative_id text not null references initiatives,
  amount integer not null check (amount > 0), spent_on date not null, description text not null
);
create table if not exists targets (
  id text primary key, dataset_id text not null references datasets, scenario text not null check (scenario in ('base','stretch')),
  prospects integer not null, conversations integer not null, proposals integer not null, signed integer not null,
  signed_value integer not null, cash integer not null, version text not null, effective_at date not null
);
create table if not exists ai_messages (
  id text primary key, dataset_id text not null, conversation_id text not null,
  role text not null, content text not null, created_at timestamptz not null default now()
);
create table if not exists ai_actions (
  id text primary key, dataset_id text not null references datasets, conversation_id text not null default '',
  proposal jsonb not null, status text not null check (status in ('proposed','confirmed','cancelled')),
  task_id text references tasks, created_at timestamptz not null default now(), resolved_at timestamptz
);
create table if not exists audit_events (
  id text primary key, dataset_id text not null references datasets, entity text not null, entity_id text not null,
  deal_id text, action text not null, summary text not null, before jsonb, after jsonb, impact jsonb,
  actor text not null, at timestamptz not null default now()
);

-- Supabase exposes the public schema through its REST API. RLS with no policies blocks that path;
-- the app's server connects as the table owner and is unaffected.
alter table datasets enable row level security;
alter table owners enable row level security;
alter table lanes enable row level security;
alter table initiatives enable row level security;
alter table organizations enable row level security;
alter table contacts enable row level security;
alter table interactions enable row level security;
alter table deals enable row level security;
alter table proposals enable row level security;
alter table blockers enable row level security;
alter table signatures enable row level security;
alter table invoices enable row level security;
alter table installments enable row level security;
alter table receipts enable row level security;
alter table deliverables enable row level security;
alter table tasks enable row level security;
alter table decisions enable row level security;
alter table expenses enable row level security;
alter table targets enable row level security;
alter table ai_messages enable row level security;
alter table ai_actions enable row level security;
alter table audit_events enable row level security;

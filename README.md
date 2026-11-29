# SponsorLoop: Sponsorship Growth Center

**RISA Labs Growth APM assignment · Challenge B: Sponsorship Growth**  
**Akshath M · IIT Madras**  
**Festival scenario:** Techfest IIT Madras, Chennai; six-month planning window

SponsorLoop is a working command center for increasing **sponsorship cash received before festival opening**. It distinguishes a prospect's estimated value, a fully signed cash commitment, a contractual opening-day projection, and money actually received. Only cash counts toward the target; in-kind support is tracked separately.

- **Live product:** https://sponsorloop-eta.vercel.app
- **Evaluator walkthrough:** [docs/DEMO.md](docs/DEMO.md), about six minutes
- **Scenario:** ₹1.20Cr base opening-day cash; ₹1.68Cr stretch opening-day cash
- **Demo data:** Simulated and publicly editable. Use **Reset scenario** before the walkthrough. Do not enter real sponsor information.

## 1. Research and evidence

This plan combines operating experience, a pseudonymised deal-size benchmark, and the fictional dataset supplied with the assignment. It does **not** claim new sponsor interviews, external market sizing, or measured causal effects.

| Input | What it shows | Evidential limit |
| --- | --- | --- |
| Recalled prior IIT Madras festival tenure | Approximately 330 organisations contacted; 35 sponsors, including 23 returners; about ₹1.60Cr confirmed cash and ₹1.20Cr received by opening; roughly ₹10–20k annual acquisition spend | Recalled, unaudited figures; expense records unavailable |
| [Deal-size benchmark](data/cr-benchmark.json) | 35 cash amounts total ₹1,68,29,500; median ₹4L; mean about ₹4.81L; five largest contribute about 39% | Identities replaced, but distinctive amounts may still be recognisable; incomplete MoU and payment columns cannot establish collection timing |
| [CampusFest 2025](data/risa-raw.json) | Fictional assignment dataset: 180 brands, 24 confirmed partnerships, of which 20 report ₹20L cash value and four report ₹2.4L in-kind value | Partner confirmation does not establish a signed MoU or bank receipt; its conversion rates are not used to forecast Techfest |

The workbook total of ₹1.68295Cr and the rounded recollection of ₹1.60Cr differ. The **base signed-value assumption uses the rounded recollection**. The numerical similarity between the workbook total and the ₹1.68Cr stretch *cash* target is coincidental; the stretch cash target is derived from ₹2.10Cr signed value and 80% collection.

In the supplied CampusFest records, confirmed partnerships are associated with warm introductions, inbound interest and creator referrals; broad email, LinkedIn and revival campaigns show no confirmed partnerships at the dataset's end date. This supports testing warm routes first, but it is an association in fictional records, not proof that the channel caused conversion. The app interprets a conversation as a reply or held meeting and a proposal as a recorded `proposal_sent` history state. It keeps the funnel nested by distinct brand; records that skip a stage are disclosed separately. Exact duplicate import retries are removed at read time (three interactions, one qualification and two opportunity-history rows, with no conflicting IDs).

## 2. Assumptions

| Variable | Base | Stretch | Basis |
| --- | ---: | ---: | --- |
| Planning period | 6 months | 6 months | Chosen for the festival cycle |
| Team | 2 cores, 9 corporate-relations heads, 18 coordinators | Same | Operating design |
| Acquisition budget | ₹15,000 | ₹15,000 | Within recalled ₹10–20k; spending is not audited |
| Prospects | 330 | 390 | Base recollection; stretch scenario |
| Conversations | 116 | 140 | Model assumption |
| Proposals | 70 | 84 | Model assumption |
| Fully signed MoUs | 35 | 42 | Base recollection; stretch scenario |
| Mean signed cash per MoU | About ₹4.57L | ₹5.00L | ₹160L / 35; stretch assumption |
| Signed cash | ₹1.60Cr | ₹2.10Cr | Deal count × mean deal |
| Share received by opening | 75% | 80% | Base follows the recollection; five-point improvement assumed |
| Cash received by opening | **₹1.20Cr** | **₹1.68Cr** | Signed cash × collection share |

Intermediate funnel counts, source mix, incremental value from the five initiatives, and stretch conversion are planning assumptions, not historical measurements. No head-hour estimates are available; “cash per person” is a coarse allocation proxy.

## 3. Detailed calculations

### 3.1 Complete funnel

| Stage | Base | Base stage conversion | Stretch | Stretch stage conversion |
| --- | ---: | ---: | ---: | ---: |
| Prospects | 330 | — | 390 | — |
| Conversations | 116 | 116 / 330 = 35.2% | 140 | 140 / 390 = 35.9% |
| Proposals | 70 | 70 / 116 = 60.3% | 84 | 84 / 140 = 60.0% |
| Signed MoUs | 35 | 35 / 70 = 50.0% | 42 | 42 / 84 = 50.0% |
| Signed cash | ₹160L | 35 × ₹4.5714L | ₹210L | 42 × ₹5L |
| Opening-day cash | ₹120L | ₹160L × 75% | ₹168L | ₹210L × 80% |

The stretch requires 60 more prospects (18.2%), seven more signed MoUs, a mean deal 9.4% larger, and collection five percentage points higher. It holds the modeled middle-stage conversion rates roughly steady.

### 3.2 Base case by sponsor source

Each organisation belongs to one primary source, preventing duplicate counting. Prioritise a credible contact, a clear sponsor motivation, suitable festival inventory, and an approval path that can finish before opening.

| Source | Sponsor motivation | Prospects | Conversations | Proposals | Signed | Mean deal | Signed cash |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Returning sponsors | Existing ties, hiring, relevant upgrades | 30 | 27 | 25 | 23 | ₹4L | ₹92L |
| Warm and inbound | Visibility, hiring, event ownership | 35 | 20 | 10 | 4 | ₹5L | ₹20L |
| Embassies and cultural institutions | Cultural reach, institutional association | 40 | 14 | 6 | 2 | ₹3L | ₹6L |
| Banks and public-sector undertakings | Accounts, loans, visibility, IIT Madras association | 65 | 16 | 8 | 2 | ₹8L | ₹16L |
| Comparable-festival sponsors | Demonstrated festival spending | 100 | 22 | 10 | 2 | ₹7L | ₹14L |
| Research-conference fit | Topic relevance and event ownership | 60 | 17 | 11 | 2 | ₹6L | ₹12L |
| **Total** | | **330** | **116** | **70** | **35** | **₹4.57L** | **₹160L** |

The source allocation is a scenario, not an observed channel breakdown. Returning sponsors account for ₹92L / ₹160L = **57.5% of base signed value**, creating concentration risk.

### 3.3 Bridge from base to stretch

```text
Base opening cash                                             ₹120.0L
Additional signed value: (₹210L − ₹160L) × 75%                +₹37.5L
Faster collection: (80% − 75%) × ₹210L                        +₹10.5L
Stretch opening cash                                           ₹168.0L
```

The ₹10.5L collection improvement depends on actually signing ₹210L. If signed value remains ₹160L, five additional collection points yield ₹8L.

### 3.4 Five initiatives that account for the ₹48L bridge

| Initiative | Added signed value | Added opening cash | Heads + coordinators | Cash per assigned person | Budget |
| --- | ---: | ---: | ---: | ---: | ---: |
| Returning sponsor renewal and upgrade sprint | ₹13L | ₹13L × 75% = ₹9.75L | 2 + 4 | ₹1.63L | ₹2k |
| Invoice and collection sprint | ₹0 | 5% × ₹210L = ₹10.50L | 1 + 2 | ₹3.50L | ₹2k |
| Warm and inbound response desk | ₹14L | ₹14L × 75% = ₹10.50L | 1 + 2 | ₹3.50L | ₹1k |
| Approval-ready proposal kit | ₹11L | ₹11L × 75% = ₹8.25L | 3 + 6 | ₹0.92L | ₹4k |
| Verified-contact prospecting | ₹12L | ₹12L × 75% = ₹9.00L | 2 + 4 | ₹1.50L | ₹6k |
| **Total** | **₹50L** | **₹48.00L** | **9 + 18** | | **₹15k** |

The four selling initiatives receive mutually exclusive credit for additional signed value at 75% collection. The collection initiative receives only the extra five points on the resulting ₹210L. These are scenario estimates, not experimentally measured uplifts.

### 3.5 Sensitivity

| Stretch lever missing | Calculation | Opening cash |
| --- | --- | ---: |
| No extra deal count: 35 deals at ₹5L | 35 × ₹5L × 80% | ₹1.40Cr |
| No deal-size gain: 42 deals at the base mean | 42 × (₹160L / 35) × 80% | ₹1.536Cr |
| No collection improvement | ₹210L × 75% | ₹1.575Cr |

Within these one-variable scenarios, deal count has the largest effect. These cases hold the other stretch inputs fixed; they are not probability forecasts.

## 4. Product data and metric definitions

| Data | Origin and treatment |
| --- | --- |
| Editable Techfest operating scenario | Invented organisations, contacts, interactions, deals, schedules, receipts and tasks generated by [lib/seed.ts](lib/seed.ts). As seeded on 29 Nov 2026: 330 prospects, 26 fully signed MoUs, ₹1.26Cr signed, ₹55.75L received, ₹1.11Cr projected, ₹9L below the ₹1.20Cr base target. These are **demo records**, not historical performance. |
| CampusFest 2025 | Supplied fictional assignment data imported by [scripts/import_risa.py](scripts/import_risa.py) into [data/risa-raw.json](data/risa-raw.json), with source hash; displayed read-only and date-filtered. Reported partnership value is not cash collected. |
| Prior-tenure amount benchmark | [data/cr-benchmark.json](data/cr-benchmark.json); 35 amounts only, not included in the simulated scenario totals. |
| Recalled operating figures | Unaudited planning anchor described in Section 1; no real agreements, contacts, emails or sponsor logos are included. |

[lib/metrics.ts](lib/metrics.ts) supplies the dashboard and the analyst's data tools:

- **Proposed:** estimated cash value on open deals. It is a pipeline estimate.
- **Signed:** cash contract value only after all five required signatories have recorded signatures, excluding cancelled deals. Signatories are the sponsor's legal and authorised representatives plus three IIT Madras signatories.
- **Received:** posted cash receipts less refunds and reversals. An invoice, instalment, or completed task is not a receipt.
- **Contractual opening-day projection:** received cash plus unpaid signed instalments due by or on the festival opening date. Receipts settle oldest due instalments first. This is a schedule-based projection, **not a guarantee**; the product also shows a figure excluding overdue and uninvoiced flagged amounts.
- **Gap:** chosen cash target minus the projection. In-kind value is excluded.
- **Funnel:** nested groups of distinct organisations; the date filter selects records by date added.
- **Spend:** entered expenses only. No recorded expenses means **unknown**, not zero.

Worked example: Nimbus Forge Technologies has a signed ₹10L deal with ₹10L due 15 Dec 2026. Change its schedule to ₹5L due 15 Dec and ₹5L due 20 Jan 2027, after the 3 Jan 2027 opening. The projection falls from ₹1.11Cr to ₹1.06Cr, exactly ₹5L. Signed value stays ₹1.26Cr and received value stays ₹55.75L. The edit persists after reload.

## 5. Prioritisation and operating decisions

Rank initiatives by likely cash before opening, confidence from relationships or evidence, and opportunity cost in team time. This is a judgement ranking, **not** a calibrated weighted score. The live app separately recomputes suggestions from urgency, cash per assigned person, evidence quality and the preset order; it shows its factors and lets the team accept or dismiss with a reason.

| Rank | Initiative and decision | Timing | Main uncertainty |
| ---: | --- | --- | --- |
| 1 | Renew and thoughtfully upgrade returning sponsors; keep the previous package if an upgrade fails | Months 1–3 | Upgrade pitch could slow a dependable renewal |
| 2 | Send invoices within 1–2 days after full MoU signing; the deal-owning head follows up on payment | First signed MoU through opening | Sponsor payment terms may remain after opening |
| 3 | Respond promptly to warm/inbound interest and identify the budget decision-maker | Months 1–6 | Warm lead volume is finite |
| 4 | Prepare reusable answers to approval and legal questions, with a named approver and next step | Prepare month 1; use months 2–5 | Sponsor-side approval remains outside team control |
| 5 | Pilot verified-contact prospecting, including research-conference fits, before expanding | Months 1–4 | Cold response may be poor |

Deprioritise broad untargeted cold outreach, weaker event pitches beyond the research conference, and deals payable only after the festival **for this opening-day cash goal**. In-kind support can reduce costs but cannot satisfy the cash metric.

The submitted slide rules use first-cohort management checks: seven or more conversations among ten returning sponsors by week four; invoicing every signed MoU within two days and seeking at least 75% due before opening; one-workday inbound response and three qualified calls among ten enquiries; escalation of high-value approval blocks after seven idle days; and eight meaningful conversations among a 40-company, two-week prospecting pilot. Small cohorts guide action, not statistical proof. Monthly planning, weekly blocker checks and daily closing reviews near opening support execution.

The app's **automatic** initiative indicators are narrower and have editable cohort sizes and cut-offs: tailored renewal proposals (first ten); timely invoices (eligible MoUs); warm meetings (first ten); approval clarity (first ten); and verified-contact conversations (first 40). These indicators do **not** exactly implement every slide rule. Before a full cohort the app says “Continue test”; “Stop” pauses a tactic, not sponsor obligations.

## 6. What the product does

| Requirement | Product surface |
| --- | --- |
| Measure | Performance: funnel and stage denominators, targets versus actuals, weekly trend, initiative metrics, recorded budget/spend, owner workload and filters |
| Diagnose | Today and Performance: overdue payments, signature and approval bottlenecks, at-risk projection, change log and linked underlying records; thin comparisons report insufficient data |
| Decide | Campaigns & Decisions: five initiatives, test cohorts, adjustable thresholds, resource warnings, visible ranking factors and decision log |
| Execute | Sponsor Pipeline and Execution: contacts and interactions, proposals, blockers, five signatures, invoices, instalments, receipts, deliverables, tasks and owners |
| Embedded AI | Data-backed analyst side panel with follow-up questions, visible tool lookups and task preview requiring **Confirm** before saving |

Writes are validated and run in serialised database transactions with an audit event recording effects on signed, received and projected cash. The app rejects, among other invalid entries, instalment totals that differ from the contract, overpayments, duplicate bank references, future-dated receipts, invoices before full signature and manually asserted “signed” stages.

The AI calls Gemini on the server via [lib/ai/gemini.ts](lib/ai/gemini.ts). It uses read tools in [lib/ai/tools.ts](lib/ai/tools.ts) for the same current records and calculations as the dashboard, including a no-save schedule what-if and task preview. It cannot edit money, stages or payment records, or send outreach. The historical dataset is read-only. The model retrieves current app data through tools; it is not fine-tuned on the dataset. Its answer displays **Data used** and should distinguish observation from inference and say when receipt or causal evidence is unavailable.

**Complete workflow:** split the demo payment → see a ₹5L projection drop → ask why → ask what to do → review a task preview → click Confirm → see the saved task in Execution → ask whether the sponsor paid → receive “no receipt has been recorded.” Switch to CampusFest and ask for bank receipts to see “receipt data unavailable.”

AI safeguards include preformatted rupee fields, warnings for monetary figures absent from looked-up data, filtering invented record links, and correcting unsupported claims that a task preview was made. These checks are incomplete: a correct new calculation may be flagged and a real number can still be attached to the wrong label. Review the supporting records.

## 7. Setup and deployment

Requires **Node.js 22.18 or newer**.

```bash
git clone https://github.com/Akshath04/SponsorLoop.git
cd SponsorLoop
npm install
npm run build
npm start          # http://localhost:3000
npm test           # automated suite
npm run seed       # optional: reset simulated data; stop the app first
```

With no environment configuration, the application uses PGlite in `.data/` and creates/seeds the local database on first use. Stop the server before `npm run seed` because local PGlite permits one process on the data directory.

To use the analyst, copy `.env.example` to `.env.local` and set `GEMINI_API_KEY`. Without a key, the app still works but the analyst reports that it is unconfigured; it does not return scripted answers. `GEMINI_MODEL` optionally overrides the configured default, with a backup model in code. Keep `.env.local` out of version control.

| Variable | Requirement | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Hosted deployments | Postgres connection; unset locally uses PGlite. A local URL pointing to production will modify live records. |
| `GEMINI_API_KEY` | AI only | Server-side Gemini access |
| `GEMINI_MODEL` | Optional | Overrides the default model |

For Vercel, import the repository, provision a compatible Postgres database such as Neon and set `DATABASE_URL`; add `GEMINI_API_KEY` for AI. The first request creates and seeds tables. The deployed instance currently builds from `Praveen-ghostProtocol/SponsorLoop`, so deployment changes must be synced with that fork. The schema enables Postgres row-level security without public policies, but the **app itself has no user authentication**; the server's database credentials still allow anyone using the public UI to change the demo scenario.

## 8. Tools, reuse and verification

| Tool and source | Plan | Role |
| --- | --- | --- |
| [Next.js](https://nextjs.org), [React](https://react.dev), [TypeScript](https://www.typescriptlang.org) | Open source | Application and server routes |
| [postgres](https://github.com/porsager/postgres) driver, [PGlite](https://pglite.dev) | Open source | Database access and local database |
| [Neon](https://neon.tech) | Free | Hosted Postgres |
| [Vercel](https://vercel.com) | Free | Hosting |
| [Gemini API](https://ai.google.dev/gemini-api/docs/function-calling) | Free tier | Embedded AI analyst |
| [Google Stitch](https://stitch.withgoogle.com) | Free | Visual direction: typography, colour, density and money treatment |
| [ChatGPT](https://chatgpt.com) | Plus | Strategy planning and specification |
| [Claude Code](https://claude.com/claude-code) | Max | Implementation, tests and documentation |

Open-source libraries and the supplied assignment rows were reused. Stitch design tokens were adapted; screens, calculation rules, import, validation, AI tools and interface code were implemented for this project. Charts use handwritten SVG and CSS.

The repository currently contains **17** automated `node:test` cases across four files (7 core, 4 historical, 3 money/guard, 3 AI tests). They cover seeded totals, the ₹5L demo change, validation, receipts/refunds, signatures, confirmation-only task creation, historical deduplication and date filtering, data tools, model calls with a stubbed network, backup-model switching, the count of missing MoU signatures, and change records as the hosted database returns them. Using Claude Code, the payment split and main edit forms were checked in a local production build, and Confirm was checked in a local copy. Live checks included the payment change and task creation through the API, and later three read-only AI questions. AI answers vary, so these are spot checks. Task-preview wording changed after the live task check; one later live preview matched its card's owner and due date and was left unconfirmed. A live check also found the analyst reporting 22 missing MoU signatures across 6 sponsors when the records showed 42 across 10, because verbal agreements had no signature rows; the data it queries was fixed, a complete per-sponsor list was added to its overview tool, and a regression check was added. A later on-screen run found two more faults, both then fixed: the hosted database returned change records as text, so screens showed invalid or missing effects, and the analyst stated wrong before-and-after totals (the app flagged them).

## 9. Known limitations

**Strategy:** The historical figures are recalled and unaudited, the workbook total differs, and the middle funnel, source mix, stretch case and initiative uplifts are assumptions. Sponsor-pool sizes and willingness to pay have no independent market study. Cash per person does not measure hours; causal uplift would require a comparison design. Some slide test rules remain manual.

**Product:** No authentication or access control is provided to the public demo; anyone can edit or reset its simulated records. The selected “I am …” actor is only a label. The scenario clock is fixed at 29 Nov 2026. Projection trend applies current schedules to past weeks, though the audit log retains edit effects. Workload counts items rather than hours. The browser loads the whole scenario and is suitable for hundreds, not very large sponsor datasets. AI conversations persist server-side but are not reloaded in the UI after refresh. Do not enter real sponsor data.

**AI:** Answers vary and can be wrong even when tools return correct figures. The free-tier model can be overloaded or rate limited; each question may require several API requests and the app's limiter is per server instance. Prompt and retrieved demo records are transmitted to Google; check applicable terms before using non-demo data. Company pitch research with Google Search grounding is outside the included free-tier demonstration. Screen-reader behaviour and simultaneous browser sessions were not verified.

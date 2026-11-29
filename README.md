# SponsorLoop: Sponsorship Growth Center

A cash-first command center for a hypothetical **Techfest IIT Madras** (Chennai) sponsorship team. Built for Challenge B, *Sponsorship Growth: maximise the sponsorship cash collected before the festival*.

It keeps four kinds of money apart: **proposed**, **signed** (MoU fully signed), **projected by opening** (contractual schedule) and **actually received**.

- **Live demo:** https://sponsorloop-eta.vercel.app (simulated data; anyone can edit or reset it)
- [Demo walkthrough](docs/DEMO.md)

## Quick start

Needs Node 22.18 or newer.

```bash
npm install
npm run build
npm start          # http://localhost:3000
npm test           # calculation, validation, import and AI-loop tests
npm run seed       # optional: restore the simulated scenario
```

With no configuration the app uses an embedded Postgres ([PGlite](https://pglite.dev)) stored in `.data/`, creating and seeding it on first use. Stop the app before running `npm run seed` locally (PGlite allows one process).

For the AI analyst, copy `.env.example` to `.env.local` and set `GEMINI_API_KEY` (from [Google AI Studio](https://aistudio.google.com/apikey)). Without a key the analyst says it is not configured; it never returns scripted answers. Everything else works.

### Hosting

The live demo runs on Vercel with a free **Neon** Postgres database. Any Postgres works.

1. Import the repository in Vercel.
2. Add a database (Vercel **Storage** → Neon, or any provider) so that `DATABASE_URL` is set. Add `GEMINI_API_KEY`; `GEMINI_MODEL` is optional.
3. Deploy. On the first request the app creates its tables and loads the simulated scenario. `npm run seed` restores it from your machine.

Row-level security is enabled with no policies, so on Supabase the public REST API cannot read the tables. The production deployment builds from a fork (`Praveen-ghostProtocol/SponsorLoop`), so push to both repositories or sync the fork.

Never commit `.env.local`.

## What it does

| Requirement | Where |
|---|---|
| Measure | **Performance**: distinct-organisation funnel, target vs actual, conversions with denominators, weekly trend, initiative KPIs, budget vs recorded spend, owner workload, filters |
| Diagnose | **Today** findings and **Performance** bottlenecks, 30-day comparison (shows "insufficient data" when thin), change log with the money effect of each edit; every finding opens its records |
| Decide | **Campaigns & Decisions**: five initiatives, KPI test cohorts, editable scale/stop thresholds, visible ranking factors, accept or dismiss with a reason, capacity and budget warnings |
| Execute | **Pipeline** sponsor records and **Execution**: interactions, proposals, approval questions, signatures, invoices, instalments, receipts, deliverables, tasks |
| AI analyst | Side panel: Gemini function calling over the same calculation code; tasks only after **Confirm** |

## The scenario and target model

**City:** Chennai. The planning benchmark is a prior IIT Madras festival, so team shape, sponsor types, approval chain and sales process can be grounded in operating experience and not guessed. Team: 2 cores, 9 corporate-relations heads, 18 coordinators, six months.

| | Base | Stretch | Calculation |
|---|---:|---:|---|
| Prospects | 330 | 390 | |
| Conversations | 116 | 140 | 35.2% / 35.9% of prospects |
| Proposals | 70 | 84 | 60% of conversations |
| Signed MoUs | 35 | 42 | 50% of proposals |
| Average signed deal | ₹4.57L | ₹5.00L | |
| Signed cash | ₹1.60Cr | ₹2.10Cr | deals × average |
| Share received by opening | 75% | 80% | |
| **Cash by opening** | **₹1.20Cr** | **₹1.68Cr** | signed × share |

**Evidence status**

- **Recalled history (not audited):** about 330 companies contacted, 35 sponsors, 23 of them returning, about ₹1.60Cr confirmed cash and about ₹1.20Cr received by opening. About ₹10–20k a year was spent on sponsor acquisition; no expense records exist.
- **Assumptions:** conversation and proposal counts, the six-month plan, all stretch figures, source allocations, a ₹15,000 acquisition budget.
- **Document discrepancy:** the source tenure workbook has 35 cash entries totalling ₹1.68Cr (median ₹4L). The plan keeps the rounded ₹1.60Cr recollection. The workbook's payment and MoU-status columns are incomplete, so they were not used for collection rates or timing.

### Base-case source allocation (all assumptions)

| Lane (outreach order) | Prospects | Conversations | Proposals | Signed | Signed cash |
|---|---:|---:|---:|---:|---:|
| Returning sponsors | 30 | 27 | 25 | 23 | ₹92L |
| Warm and inbound | 35 | 20 | 10 | 4 | ₹20L |
| Embassies and cultural institutions | 40 | 14 | 6 | 2 | ₹6L |
| Banks and PSUs | 65 | 16 | 8 | 2 | ₹16L |
| Comparable-festival sponsors | 100 | 22 | 10 | 2 | ₹14L |
| Research-conference fit | 60 | 17 | 11 | 2 | ₹12L |
| **Total** | **330** | **116** | **70** | **35** | **₹160L** |

Each organisation has one primary lane, so nothing is counted twice.

### Five bets and prioritisation

The stretch adds ₹48L of cash: ₹50L more signed × 75% = ₹37.5L, plus 5% × ₹210L = ₹10.5L from faster collection.

| Priority | Initiative | Extra signed | Extra opening cash | Team, budget |
|---|---|---:|---:|---|
| 1 | Renewal and upgrade sprint | ₹13L | ₹9.75L | 2 heads, 4 coordinators, ₹2k |
| 2 | Invoice and collection sprint | none | ₹10.5L | 1 head, 2 coordinators, ₹2k |
| 3 | Warm and inbound response desk | ₹14L | ₹10.5L | 1 head, 2 coordinators, ₹1k |
| 4 | Approval-ready proposal kit | ₹11L | ₹8.25L | 3 heads, 6 coordinators, ₹4k |
| 5 | Verified-contact prospecting (incl. research conference) | ₹12L | ₹9L | 2 heads, 4 coordinators, ₹6k |

These are scenario estimates, not measured lift. **Framework:** the seeded order reflects relationship strength, cash reachable before opening and effort. The live ranking sorts by urgency, then (flagged value + planned cash not yet projected) per person, then evidence quality, then seeded order, with each factor displayed. **Deprioritised:** broad cold outreach and event pitches other than the research conference (poor replies and high effort in prior experience); deals payable only after the festival; in-kind support as a route to the cash target. Live data can overturn these.

### Thresholds (proposed management rules)

| Initiative | Cohort and measure | Scale | Change | Stop the tactic |
|---|---|---|---|---|
| Renewal | Proposals in first 10 approached | ≥7 | 5–6 | ≤4 |
| Collection | % of eligible MoUs invoiced within 2 days | ≥90% | 61–89% | ≤60% |
| Warm desk | Meetings from first 10 leads | ≥6 | 4–5 | ≤3 |
| Approval kit | First 10 approval-heavy proposals with a named approver and dated next step (or signed) | ≥8 | 5–7 | ≤4 |
| Verified contacts | Qualified conversations from first 40 companies | ≥10 | 6–9 | ≤5 |

Below a full cohort the rule says "Continue test". These checks redirect effort; samples this small prove nothing statistically.

## Metric definitions

One module, [`lib/metrics.ts`](lib/metrics.ts), serves the screens and the AI tools.

- **Signed:** all five signatures recorded (sponsor legal, sponsor signatory, three IITM signatories) on or before the date, and not cancelled.
- **Received:** receipts minus refunds and reversals.
- **Opening-day projection:** received + unpaid signed instalments due on or before opening. Receipts settle the oldest instalment first. It is contractual, not guaranteed; a second figure excludes overdue and uninvoiced amounts.
- **Gap:** scenario cash target − projection.
- **Funnel:** nested cohorts of distinct organisations. The date filter selects organisations by date added.
- **In-kind:** reported separately, never added to cash.
- **Spend:** only recorded expenses; none recorded means unknown, not zero.

Money is stored in whole rupees. Every write is validated, runs in one serialised transaction and records an audit event with its effect on signed, received and projected cash. Examples of rejected writes: instalments that don't add up to the contract, overpayment, duplicate bank references, future-dated receipts, invoices before signature and manual "signed" stages.

## Data

| Dataset | Source | Handling |
|---|---|---|
| Techfest operating scenario | Generated by [`lib/seed.ts`](lib/seed.ts) | **Simulated.** Every organisation, person, deal and payment is invented. Editable and resettable. At the as-of date (29 Nov 2026): 26 signed deals, ₹1.26Cr signed, ₹55.75L received, ₹1.11Cr projected, ₹9L short of base. |
| CampusFest 2025 | Assignment's sponsor dataset (fictional), converted by [`scripts/import_risa.py`](scripts/import_risa.py) into [`data/risa-raw.json`](data/risa-raw.json) | Read-only file, rows unchanged, with source hash. Exact import retries removed at read time (3 interactions, 1 qualification, 2 opportunity versions; no conflicting IDs). 180 brands; 24 confirmed partnerships: 20 cash (₹20L), 4 in-kind (₹2.4L). No receipts or MoUs, so both show as unavailable. |
| Deal-size benchmark | [`data/cr-benchmark.json`](data/cr-benchmark.json) | 35 amounts from a prior tenure with identities, stages, owners and dates removed. Pseudonymised, **not guaranteed anonymous**: an unusual amount could be recognised. |

No original agreements, contacts, emails, logos or tenure documents are in this repository.

CampusFest mapping: a conversation is a reply or a held meeting; a proposal is a `proposal_sent` history row; `partner_confirmed` is not treated as signed or paid; a selected date excludes later records. Its six campaigns are never mapped onto the five initiatives.

## AI analyst

[`lib/ai/gemini.ts`](lib/ai/gemini.ts) calls the Gemini REST API from the server. The default is `gemini-3.5-flash-lite`, with `gemini-3.1-flash-lite` as an automatic backup when the first is busy or rate-limited. In testing on 29 Nov 2026, `gemini-3.8-flash` on the free tier returned "high demand" errors and 60-second timeouts. The model can only see data through [`lib/ai/tools.ts`](lib/ai/tools.ts): overview, diagnosis, a generic filter/group/sum query, sponsor record, change log, action queue, a no-save payment what-if, and a task **preview**. Each answer shows the lookups and results it used. It has no tool that edits payments, receipts or stages, or sends messages. On the historical dataset it has read tools only.

**Guards added after live testing found real errors:**

| Seen in testing | Guard |
|---|---|
| ₹22.4L written as ₹2.24Cr | Rupee values reach the model pre-formatted; any rupee figure in an answer that is not in the looked-up data gets a visible warning (this also flags the model's own sums, even correct ones) |
| Claimed task previews that did not exist | The model must correct itself; otherwise the app states that none was created |
| Links to records that do not exist | Only links present in looked-up data stay clickable |
| ₹20L of cash attributed to 24 partners instead of 20 | Self-describing field names |
| "Yes" to a causal question | Prompt requires stating that the data cannot establish causation (instruction only, not enforced in code) |

These reduce errors; they do not eliminate them. The warning checks that a figure exists in the data, not that it is attached to the right label.

Company pitch research uses Google Search grounding. Per Google's model page, grounding is **not in the free tier**, so it needs a paid key. It shows nothing unless the response includes sources, and sends no app records.

## Testing

`npm test` runs 16 tests: seed totals; the ₹10L → ₹5L + ₹5L case (projection −₹5L, signed and received unchanged); invoices and tasks not becoming money; rejected writes; receipts and refunds; five-signature rule; confirm-only task creation; historical dedupe, totals and no future leakage; tool results; the analyst loop and model fallback with the network stubbed; and the money and link guards.

Against real Gemini on a throwaway database: the five demo questions and three unfamiliar ones, rerun after each fix. Answers vary between runs, so this is spot-checking, not proof.

Also checked by hand in a local production build: the payment split through the UI and after reload, the main edit forms, the over-capacity and overpayment messages, both datasets, and a 375px layout.

**Not yet verified:** screen-reader behaviour and a second simultaneous browser session.

## Known limitations

- **No sign-in.** Anyone with the link can edit or reset the simulated scenario. "I am …" labels the actor and is not authentication. Don't enter real data.
- The free tier allowed 15 model requests per minute for the default model in testing, and one question uses several, so rapid questioning can hit the limit. App rate limiting is per server instance only.
- Lite models are less careful than larger ones. Model answers can be wrong; check the "Data used" panel. Prompts and retrieved scenario records are sent to Google, whose free tier may use them to improve its products.
- The clock is fixed at the scenario's as-of date.
- The projection trend applies today's saved schedules to past weeks; schedules are not versioned for point-in-time replay (the change log keeps before and after values).
- No head-hours are recorded; workload counts open items.
- Planned initiative uplift can't be measured against a counterfactual.
- The browser loads the whole scenario at once, which suits hundreds of sponsors, not hundreds of thousands.
- Each AI conversation is saved server-side but not reloaded after a page refresh.

## Tools used

Next.js, React and TypeScript; Postgres (Neon when hosted, PGlite locally) through `postgres`; Vercel hosting; plain CSS and hand-written SVG charts; Gemini API. The visual system (type, colour tokens, density, money treatments) came from a **Google Stitch** design generated for this project; the screens were implemented from its tokens, not exported markup. Planning used ChatGPT; implementation used Claude Code.

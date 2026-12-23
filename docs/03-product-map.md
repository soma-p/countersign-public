# Product map and scope

Product name: **Countersign**. An internal review desk for ClearPath's marketing compliance team and the people who submit work to it.

## Users

| Role | Who | What they need |
|---|---|---|
| Submitter | ClearPath marketers, agency staff, affiliate partner managers | Get a piece approved in as few rounds as possible; know what to fix and when it will be done. |
| Reviewer | Compliance marketing analysts (assumed 3 to 5 people) | Spend their time on judgment calls, not lookups; see what is urgent; never re-read unchanged copy. |
| Compliance lead | Head of marketing compliance | Throughput, SLA risk, where problems come from, exam-ready records. |

## The seven capabilities

Ranked by how much each moves throughput. The brief asks for at least five; all seven are in scope, with depth decided by the ranking.

| Rank | Capability | Why it moves the needle | Depth in this build |
|---|---|---|---|
| 1 | **Automated pre-check** (rule engine for Reg Z triggers, prohibited claims, required disclosures per product and channel) | Removes the lookup work from each review and catches issues before a reviewer is involved | Full: ~25 rules with citations, span highlighting, suggested fixes, unit tests |
| 2 | **Structured intake with live pre-check** | Fixes incomplete submissions (P1) and lets submitters fix mechanical issues themselves (P3) | Full |
| 3 | **Prioritised review queue** (risk tier, due date from launch date and SLA, owner, filters) | Replaces the spreadsheet; puts reviewer time on what is urgent and risky | Full |
| 4 | **Review workspace** (flags, anchored comments, decision: approve, approve with conditions, request changes, reject) | One place for feedback; flags can be confirmed or dismissed with a reason | Full |
| 5 | **Version diff with carried-forward comments** | Round 2 costs a fraction of round 1 | Full (word-level diff) |
| 6 | **Disclosure library** | Approved language is inserted, not retyped; insertion clears the matching flag | Full for the library and insertion; editing restricted to lead |
| 7 | **Audit trail, approval IDs, expiry and dashboard** | Exam readiness and visibility into recurring mistakes | Full event log and approval record; dashboard with the four metrics that matter |

## Screens

1. **Queue** (reviewer home): table of open submissions, sorted by due date with risk tier, product, channel, partner, round, owner, open flags. Filters and "assigned to me".
2. **Submission** (reviewer workspace): content with flags highlighted inline, flag list with citations, comments, version selector with diff, decision panel, activity log.
3. **New submission** (submitter): metadata form, content editor, live pre-check panel, disclosure insertion.
4. **My submissions** (submitter home): status of each of my pieces, what is needed from me.
5. **Library**: disclosures by product and channel; rules reference so submitters can read what is checked.
6. **Insights** (lead): cycle time, rounds per approval, queue aging, top flags by source.
7. **Approved record**: frozen approved version with ID, approver, conditions, expiry; printable.

## Out of scope (documented, not built)

File and image analysis, SSO, external integrations, live page monitoring, e-signature, multi-stage legal sign-off routing beyond a single "needs legal" flag.

## Schedule (Dec 23, 10:00 to 17:00)

| Time | Work |
|---|---|
| 10:00 to 11:00 | Research, problem map, product map, assumptions, ADRs |
| 11:00 to 11:30 | Mood board, brand guidelines, wireframes |
| 11:30 to 15:30 | Rule engine and tests, API and database, front end |
| 15:30 to 16:30 | Deploy, seed realistic data, walk every flow, fix |
| 16:30 to 17:00 | README, final docs, push |

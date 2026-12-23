# Research: how marketing compliance review works at a consumer lender

Written Dec 23, 2026, before any design or code. Sources are listed at the bottom.

## 1. The job the compliance marketing team does

Every piece of consumer-facing marketing for a lender has to be reviewed before it runs: landing pages, paid search ads, display banners, email, SMS, direct mail, social posts, video scripts, and everything affiliate partners publish about our products. A reviewer reads the piece, checks it against the federal and state rules for the product it advertises, writes required changes, and eventually approves it. The approval and the version that was approved have to be kept, because examiners ask for them.

At ClearPath that loop runs through a shared Excel tracker and email threads. Marketing emails a PDF or a Word file, someone adds a row to the tracker, a reviewer replies with comments in the email body or as tracked changes, marketing sends v2, and so on.

## 2. The rules a reviewer is checking against

These are the checks that come up on almost every piece for our three products. They are the reason review is slow: each one is a small lookup that a person does by hand, every time.

| Area | Rule | What a reviewer looks for |
|---|---|---|
| Credit cards (open-end) | Reg Z 12 CFR 1026.16 | A "trigger term" (any finance charge, rate, or fee figure, stated positively or negatively, e.g. "0% intro APR", "no annual fee") requires the APR, the fees, and any variable-rate statement to appear with it. Introductory rates must use the word "introductory" or "intro" next to the rate and state how long it lasts and the rate after (1026.16(g)). "Fixed" APR needs the period it is fixed for (1026.16(f)). |
| Personal loans (closed-end) | Reg Z 12 CFR 1026.24 | Trigger terms are the amount or percentage of a down payment, the number of payments or repayment period, the amount of any payment, and the amount of any finance charge. Any of them requires the down payment, the repayment terms, and the APR (with "may increase" if it can). Any rate stated must be stated as an APR. |
| Mortgage prequalification | Reg Z 1026.24, Reg N (MAP Rule), SAFE Act, HUD fair housing | Same Reg Z triggers. No misrepresenting that a consumer is "approved" or "pre-approved" when the product is a prequalification. NMLS ID on every ad. Equal Housing Opportunity statement or logo. |
| All products | UDAAP (Dodd-Frank 1031, 1036), FTC Act Section 5 | No "guaranteed approval", no "no credit check" if we pull credit, no "instant" claims we cannot meet, no "lowest rate" without substantiation, no hidden fees, no implying a government affiliation. |
| All products | ECOA / Reg B | Nothing that discourages applicants on a prohibited basis (age, national origin, marital status, receipt of public assistance and so on), including imagery and targeting. |
| Prescreened offers | FCRA 615(d), Prescreen opt-out rule | Firm offer language and the short-form and long-form opt-out notices. |
| Email | CAN-SPAM | Clear sender, non-deceptive subject, physical postal address, working unsubscribe. |
| SMS | TCPA | Prior express written consent, STOP instructions, message frequency and rates disclosure. |
| Affiliates | CFPB third-party oversight, Circular 2024-01 | The lender is responsible for what its affiliates and lead generators say. Affiliate creative needs review the same as our own, and lenders are expected to show a process for it. |

Two observations from going through these:

1. Most of the rules are mechanical. A trigger term either appears or it does not; an NMLS ID is either on the page or not. A machine can find these reliably, and a reviewer can confirm in seconds what took minutes to find.
2. The judgment calls (is this claim substantiated, is this net impression misleading, does this image discourage applicants) are where reviewer time is actually worth spending. Today they get the same attention budget as the mechanical checks, because both are done by reading top to bottom.

## 3. Where the time goes today

Vendor surveys (PerformLine, IntelligenceBank, EY) describe the same picture, and it matches what you would expect from an Excel and email process:

- **Multiple rounds.** Review is "highly collaborative but time-consuming, typically requiring multiple rounds of review." Each round restarts the reviewer from page one because nothing shows what changed.
- **Intake is incomplete.** Submissions arrive by email without the product, channel, launch date, or the disclosures that apply. The first round is often spent asking for these.
- **No queue.** The tracker is a list, not a queue. There is no priority by launch date or risk, no owner per row that anyone trusts, and no SLA view, so urgent items get escalated by message and everything else waits.
- **Feedback is scattered.** Comments live in email bodies, PDF annotations and Teams messages. The version that was approved is whichever attachment someone remembers.
- **The same mistakes recur.** Missing APR next to a payment figure, "pre-approved" on a prequal page, a missing NMLS ID. Nobody sees the pattern because the data is in free-text cells.
- **Affiliates are a blind spot.** Partner creative comes in from a different inbox, often after it is already live.
- **Audit is reconstruction.** When an examiner asks "who approved this, when, against which version," someone rebuilds it from mailboxes.

EY reports an asset manager cut turnaround by up to 60% with automated first-pass review at submission. That number is vendor-sourced and we do not rely on it, but the mechanism (catch the mechanical issues before a human reads the piece) is sound and is the core of our design.

## 4. What existing products do

| Product | Focus | What we take from it |
|---|---|---|
| Red Oak | Advertising review workflow for broker-dealers and RIAs; SEC 17a-4 records; disclosure API | Approval records and a disclosure library are table stakes. |
| PerformLine | Banks and consumer finance; monitors live web, call and message content; document review | Monitoring after approval matters for affiliates; integrates with Workfront and Figma, so intake from existing tools is expected. |
| Saifr | AI review of text, image, video against FINRA and SEC rules | Inline flags with an explanation and suggested alternative wording. |
| IntelligenceBank, Kadince | Approval workflow and DAM for banks and credit unions | Routing, versions, and one place for feedback instead of email. |
| GitHub pull requests (not a compliance tool) | Code review | The closest analogy to what we need: a diff between versions, inline comments that stay attached to lines, resolved/unresolved threads, required approvals, and a permanent record. |

None of the compliance tools above publish deep product detail, so we read them for the feature set and took interaction patterns from tools we can study directly (GitHub review, Linear, Grammarly).

## Sources

- CFPB, Regulation Z 1026.16, Advertising (open-end): https://www.consumerfinance.gov/rules-policy/regulations/1026/16
- CFPB, Regulation Z 1026.24, Advertising (closed-end): https://www.consumerfinance.gov/rules-policy/regulations/1026/24
- CFPB Circular 2024-01, preferencing and steering by digital intermediaries: https://www.consumerfinance.gov/compliance/circulars/consumer-financial-protection-circular-2024-01-preferencing-and-steering-practices-by-digital-intermediaries-for-consumer-financial-products-or-services/
- PerformLine, Driving marketing and compliance collaboration with technology: https://performline.com/blog-post/driving-marketing-and-compliance-collaboration-with-technology/
- PerformLine, Choosing the right marketing compliance software: https://performline.com/blog-post/choosing-the-right-marketing-compliance-software/
- EY, Next generation marketing compliance and oversight: https://ey.com/en_us/insights/wealth-asset-management/next-generation-marketing-compliance-and-oversight
- IntelligenceBank, How financial services compliance and marketing manage reviews and approvals: https://intelligencebank.com/insights/how-fin-services-compliance-marketing-wrestle-reviews-and-approvals-data-examples-trends/
- Wolters Kluwer, Marketing compliance in financial services: https://wolterskluwer.com/en/expert-insights/marketing-compliance-in-financial-services
- Red Oak Smart Review (WealthManagement.com): https://wealthmanagement.com/financial-technology/red-oak-compliance-adds-smart-review

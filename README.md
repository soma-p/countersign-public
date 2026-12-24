# Countersign

A marketing compliance review desk for ClearPath Financial (a fictional consumer lender: personal loans, credit cards, mortgage prequalification). It replaces the team's Excel tracker and email threads.

**Live demo:** https://countersign.pranavsoma11.workers.dev · Use the name in the top right to switch between submitter, reviewer and compliance lead. "Reset demo data" is in the same menu.

## The problem, briefly

Review throughput depends on two things: **reviewer minutes per round** and **rounds per piece**. With Excel and email, both are high. Intake arrives without context. Reviewers hunt for mechanical issues (a payment figure without an APR, "pre-approved" on a prequal page, a missing NMLS ID) by reading every word. Each round restarts from page one. Feedback is scattered, and the same mistakes repeat because nobody can see them. Full research in [docs/01-research.md](docs/01-research.md).

## What it does

| # | Capability | Effect on throughput |
|---|---|---|
| 1 | **Automated pre-check**: 34 cited rules for Reg Z trigger terms (open-end and closed-end), approval and cost claims (UDAAP), mortgage requirements, FCRA prescreen, Reg B, CAN-SPAM, TCPA, and affiliate disclosure. Each finding names the text, the regulation and the fix | Takes the lookups out of review |
| 2 | **Structured intake with the live pre-check** while the submitter types. Blocking findings must be fixed or explained before submission | Fewer rounds: mechanical issues never reach a reviewer |
| 3 | **Prioritised queue**: risk tier from product, channel and affiliate status; due date from the tier SLA and the launch date; owner; filters | Reviewer time goes to what is urgent and risky |
| 4 | **Review workspace**: highlighted findings to confirm or dismiss with a reason; comments on selected text, marked required or suggestion; a gated decision (approve, approve with conditions, request changes, reject) | All feedback in one place; approval cannot skip a blocker |
| 5 | **Version diff** with comments carried forward, showing whether the quoted text changed | Round two costs a fraction of round one |
| 6 | **Disclosure library**: approved language inserted in one click from the finding that needs it | No retyped or mistyped disclosures |
| 7 | **Audit trail, approval IDs and insights**: an append-only event log, a frozen approved version with an ID to print on the piece and a re-review date, and a lead dashboard (cycle time, rounds per approval, issues caught at intake, first-draft issues by team and affiliate) | Exam-ready records; training aimed at the real causes |
| 8 | **File intake**: upload a PDF or an image and its text fills the copy field, read in the browser (pdf.js for text PDFs, tesseract.js OCR for images and scanned PDFs). Only the file name is stored. OCR text is flagged where it looks misread, offers fixes for misread compliance terms, and must be checked against the image before submission; busy artwork is offered rather than filled in | No retyping copy from a PDF or a banner, without trusting OCR blindly |

## Documentation

- [Research](docs/01-research.md): the job, the rules, where the time goes, existing products
- [Problems and solutions](docs/02-problems-and-solutions.md): options considered for each problem and the one chosen
- [Product map and scope](docs/03-product-map.md)
- [Assumptions](docs/04-assumptions.md): candidates for each and why we chose ours
- [Architecture and backend decisions](docs/05-architecture.md)
- [Tests](docs/06-testing.md)
- ADRs: [docs/adr](docs/adr)
- Design: [mood board](docs/design/01-moodboard.md) ([visual](docs/design/moodboard.html)), [brand guidelines](docs/design/02-brand.md), [wireframes](docs/design/03-wireframes.md)

## Stack

React + TypeScript (Vite) served by a Cloudflare Worker, with a Hono API and D1 (SQLite), all on free tiers. The rule engine in `shared/` runs in the browser for the live pre-check and again on the server at submission.

```
shared/       rules.ts (rule engine), risk.ts (tiering, SLA), types.ts
worker/       index.ts (routes), service.ts (workflow rules), insights.ts, seed.ts
migrations/   D1 schema
src/          React app: pages/, components/, styles.css
tests/        unit/, integration/ (API + SQL in-process), e2e/ (Playwright)
docs/         research, decisions, design
```

## Run locally

```
npm install
npx wrangler d1 migrations apply countersign --local
npm run build && npx wrangler dev        # http://localhost:8787
# or, for front-end work with hot reload: run `npx wrangler dev` and `npm run dev` together
```

## Tests

```
npm test            # unit + integration
npm run test:e2e    # Playwright, starts its own wrangler dev
OCR_BENCH=1 npx playwright test ocr-bench   # OCR accuracy report, not in the default run
```

CI runs typecheck, unit and integration tests, and the Playwright suite on every push.

## Deploy

```
CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... ./scripts/deploy.sh
```

Creates the D1 database if needed, applies migrations, builds and deploys to `countersign.<account>.workers.dev`.

## Not in scope (and what comes next)

Live-page analysis; HTML intake (PDFs, scans and images are read in the browser, see [ADR 0008](docs/adr/0008-file-intake-and-ocr.md)); OCR in languages other than English; SSO; Workfront and Figma integrations; scheduled monitoring of affiliate pages; state-specific rules; notifications. The order and reasoning are in [docs/05-architecture.md](docs/05-architecture.md#what-i-would-do-next-in-order).

## History

This public repository was created from a private one with author emails rewritten. [HISTORY.md](HISTORY.md) maps every original commit hash to its new hash, and [HISTORY.md.ots](HISTORY.md.ots) is an OpenTimestamps proof that the map existed by Bitcoin block 981347 (Dec 23 2026). Check it with `ots verify HISTORY.md.ots` against a Bitcoin node, or compare the block merkle roots that `ots info` prints with any block explorer.

All data is fictional. The demo has no authentication; anyone with the link can switch personas and reset the data.

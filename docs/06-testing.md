# Tests

```
npm test                 # unit + integration (Vitest), about 1 s
npm run test:e2e         # Playwright against wrangler dev (real Worker, local D1, built assets)
npm run test:all         # both
E2E_BASE_URL=https://<deployed-url> npm run test:e2e    # e2e against a deployment
```

| Layer | Where | What it covers | Why this layer |
|---|---|---|---|
| Unit | `tests/unit/rules.test.ts` | Every rule family: a hit and a near miss (e.g. "guarantee your rate" is not a guaranteed-approval claim; "APRs" counts as an APR; the recommended fix wording does not trip the rule it fixes). Product, channel and affiliate scoping. Severity by channel. Risk tiers, business-day maths, due date capped by launch | Rule precision is the product. A noisy rule at intake trains people to ignore it |
| Unit | `tests/unit/seed.test.ts` | The demo data obeys the same invariants as real data: no unexplained blocking finding was submitted, nothing was approved with an undismissed blocker, IDs are unique | This test found a real false positive in the "bad credit OK" rule, which flagged its own suggested replacement |
| Integration | `tests/integration/api.test.ts` | The real Hono routes and the real SQL migrations, run in-process on Node's built-in SQLite through a small D1 adapter (`d1-shim.ts`). Covers intake refusal, risk scoring, role checks, approval gates, the full request-changes, revise, resolve, approve loop, the exact event sequence written, that the database refuses edits to events, library permissions, insights and reset | Every workflow rule in `docs/05-architecture.md` is enforced here, independent of the UI |
| End to end | `tests/e2e/flows.spec.ts` | In a real browser: a submitter is blocked by the pre-check, fixes by editing and inserting library language, and submits; a reviewer selects text, adds a required change, is prevented from approving, requests changes; the submitter revises and sees the request tracked; the reviewer sees the word diff, resolves and approves, and the approval record shows the approved copy. Also insights, rule reference and role routing | Proves the pieces work together the way a user uses them |

**OCR accuracy** (`tests/e2e/ocr-bench.spec.ts`, not in the default run): reads rendered copy and a public-domain corpus (`tests/ocr-corpus`, eleven posters and two flat ads) through the real upload path, for each preprocessing mode. Reports word recall, silent misses (text the OCR dropped, which no flag can point at), the share of wrong tokens the flags catch, and how often an image is routed to the artwork path. Run with `OCR_BENCH=1 npx playwright test ocr-bench`. The rendered samples gate number accuracy for the default mode. The corpus is reported only, and is too small to set thresholds on.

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
| Unit | `tests/unit/extract.test.ts`, `ocr-checks.test.ts`, `pixels.test.ts`, `lexicon.test.ts` | The extraction wrapper routes by file type and size; OCR flags; Sauvola, ink isolation and the artwork rule; lexicon fixes for misread terms, and none on clean copy that has near-miss words ("API", "approvals", "Equal housing for all") | A wrong fix suggestion is worse than none, so the clean-text case matters as much as the misreads |
| End to end | `tests/e2e/flows.spec.ts` | In a real browser: a submitter is blocked by the pre-check, fixes by editing and inserting library language, and submits; a reviewer selects text, adds a required change, is prevented from approving, requests changes; the submitter revises and sees the request tracked; the reviewer sees the word diff, resolves and approves, and the approval record shows the approved copy. Also insights, rule reference and role routing. File intake: a text PDF fills the copy and records only the file name; an image and a scanned PDF (built in the test, no binary fixture) are read with OCR and submission waits for the check; busy artwork is offered, not filled in | Proves the pieces work together the way a user uses them |

CI runs the typecheck, unit and integration tests, and the Playwright suite on every push and pull request. Runs on CI or against a deployed URL get a 60 s test timeout and one retry, and a deployed run first warms the Worker (`tests/e2e/warm-up.ts`). A test that passes only on retry is reported as flaky, not hidden.

**OCR accuracy** (`tests/e2e/ocr-bench.spec.ts`, not in the default run): reads rendered copy and a public-domain corpus (`tests/ocr-corpus`, eleven posters and two flat ads) through the real upload path, for each preprocessing mode. Reports word recall, silent misses (text the OCR dropped, which no flag can point at), the share of wrong tokens the flags catch, how often an image is routed to the artwork path, and how many lexicon fixes are offered and the word recall if all are accepted. A second bench test measures lexicon recall on lending copy rendered small, blurred and compressed until OCR misreads it, and counts wrong fixes. Run with `OCR_BENCH=1 npx playwright test ocr-bench`. The rendered samples gate number accuracy for the default mode. The corpus is reported only, and is too small to set thresholds on.

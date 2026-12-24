# Architecture and backend decisions

```
Browser (React SPA)                        Cloudflare Worker                     D1 (SQLite)
┌──────────────────────────┐   /api/*    ┌──────────────────────────┐        ┌─────────────────┐
│ pages: queue, workspace, │ ──────────▶ │ Hono routes (index.ts)   │        │ users, partners │
│ intake, library, insights│  X-User     │  identity middleware     │        │ submissions     │
│                          │             │  service.ts (rules of    │ ─────▶ │ versions (imm.) │
│ shared/rules.ts ◀─ same ─┼─ code ─────▶│  the workflow)           │        │ flags, comments │
│ shared/risk.ts           │             │  insights.ts, seed.ts    │        │ events (append) │
└──────────────────────────┘             └──────────────────────────┘        │ disclosures     │
          ▲ static assets served by the same Worker                          └─────────────────┘
```

## Decisions and why

| Decision | Rationale | Alternatives and why not |
|---|---|---|
| One Worker serves the SPA and the API (ADR 0002) | One deploy, one URL, no CORS, no cold-start sleep on a free tier | Separate front-end host plus API host: two deploys and CORS for no benefit at this size |
| The rule engine lives in `shared/` and runs in both places (ADR 0001, 0003) | The pre-check gives instant feedback while typing; the server re-runs it on submit and stores its own result, so a modified client cannot bypass it. One implementation means the two cannot disagree | Server-only check on a debounce: slower feedback, and every keystroke would hit the API |
| `service.ts` holds the workflow rules; routes are thin | Every invariant (who can decide, what blocks approval, what a resubmission needs) is in one file and covered by integration tests | Logic in route handlers: harder to test and to read |
| Hand-written SQL, no ORM | About 20 queries, all simple. SQL in the code is what a reviewer reads | ORM adds a dependency and generated SQL for no gain |
| Versions are immutable; approval records a version number (ADR 0004) | The approved content is exactly what was reviewed, by construction | Editing content in place plus a "snapshot on approve": two sources of truth |
| Events are append-only, enforced by a database trigger | The audit trail is evidence. The API has no route to change it, and the database refuses `UPDATE` even if code tried | Trust the application layer only |
| Business rules enforced server-side, mirrored in the UI | The UI disables "Approve" and explains why (open blocking finding, open required change). The server enforces the same gates and returns the same message, so API callers get the same protection | UI-only gating |
| Writes go through `db.batch()` | A state change and its event are written in one transaction, so the log can never miss a change | Separate statements: a failure between them would leave an unlogged change |
| Demo seed generated relative to "now", loaded with one `exec()` | Dates in the queue stay realistic whenever someone opens the demo. D1 limits queries per request, and one `exec()` is one query | A static SQL dump: dates go stale within days |
| Persona header instead of auth (ADR 0005) | Evaluators can see every role in seconds; one middleware to replace for SSO | Real accounts: friction with no evaluation value |
| Due dates computed from tier SLA and launch date, at 5 p.m. ET (ADR 0006) | The queue is ordered on arrival without a triage step | Manual priority: that is today's process |

## Business rules enforced by the API

- A submission with a blocking finding needs a written explanation for that finding, or it is refused.
- Only reviewers and the lead assign, confirm or dismiss findings, add required changes, and decide.
- Nobody decides on their own submission.
- Dismissing a finding needs a reason; the reason is shown on the approval record.
- Approval needs every blocking finding dismissed and every required change resolved.
- "Request changes" needs at least one required change, a confirmed finding, or a note.
- Rejection needs a reason.
- A revision is only accepted when changes were requested, only from the original submitter, and only if the content changed.
- Approval issues a sequential ID (`CP-26-0142`), freezes the version, and sets a re-review date (3, 6 or 12 months).
- Only the lead edits the disclosure library.

## What I would do next, in order

1. **SSO** through the company IdP; map IdP groups to roles.
2. **File intake**: PDF text and image OCR run in the browser and only the file name is recorded on the version (originals are not stored, by choice). OCR is served from our own origin, flags words it is unsure of and number-shaped tokens that look misread, and an image-sourced version is refused until the submitter confirms the text against the image. A PDF with no text layer is treated as a scan: pages (up to 10) are rendered with pdf.js and read with the same OCR, flags, check and artwork routing. Misread compliance terms ("FDlC", "Subiect to credlt approva1") get one-click fix suggestions. Reviewers see the source on each version. See [ADR 0008](adr/0008-file-intake-and-ocr.md). Still to do: HTML.
3. **LLM suggestions** for judgment-type issues (net impression, tone, imagery), shown as advisory and never as blocking (ADR 0003).
4. **Affiliate monitoring**: fetch partners' live pages on a schedule, diff against the approved version, open a finding when they drift.
5. **State rules** as data, scoped by the states a campaign targets.
6. **Notifications** (Slack or email) for assignment, changes requested and approaching due dates.

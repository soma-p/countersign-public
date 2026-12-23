# ADR 0004: Immutable versions and an append-only event log

Status: accepted, Dec 23 2026

## Context
Examiners ask who approved what, when, and which exact content. Reviewers need to compare rounds. Today neither is possible without reconstructing email.

## Decision
- `submissions`: one row per piece of marketing (title, product, channel, partner, launch date, status, risk tier, owner, current version number, approval id and expiry).
- `versions`: one row per round. Content is never edited in place; a resubmission creates a new version. Pre-check results for that version are stored with it as JSON.
- `flags`: the reviewer's disposition of each automated finding per version (open, confirmed, dismissed with reason).
- `comments`: anchored to a version and a quoted span (`quote` plus character offset), typed as required change or suggestion, with resolved state.
- `events`: append-only. Every state change writes an event with actor, role, time and a JSON payload. The API has no update or delete route for events.
- `disclosures`: the library.

## Consequences
- Approval freezes a version by recording its number on the submission; since versions are immutable, the approved content is exactly what was reviewed.
- Comments are re-anchored on a new version by searching for their quote. If the quote no longer exists, the comment is shown as "text changed" so the reviewer can check the change addressed it.

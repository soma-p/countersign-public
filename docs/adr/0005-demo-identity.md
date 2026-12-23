# ADR 0005: Persona switching instead of accounts for the deployed demo

Status: accepted, Dec 23 2026

## Context
The people evaluating this need to see the submitter, reviewer and lead views quickly. Building real accounts adds sign-up friction and no evaluation value. Production would sit behind the company identity provider.

## Decision
A persona switcher in the top bar picks one of five seeded users (two submitters, two reviewers, one lead). The choice is sent as an `X-User` header. The Worker looks the user up, and every route checks the role (for example only reviewers and the lead can decide, only the lead can edit the library). Every event records the user.

## Consequences
- Swapping in SSO means replacing one middleware that resolves the user; route authorisation is unchanged.
- The demo is not access-controlled. It contains only fictional data. A "Reset demo data" action restores the seed.

# ADR 0006: Computed risk tier and due date

Status: accepted, Dec 23 2026

## Context
The queue must order work by urgency and risk on arrival, without a reviewer triaging first.

## Decision
Risk score is a sum of simple, visible weights:
- Product: mortgage prequalification 3, credit card 2, personal loan 2.
- Channel: direct mail, SMS and TV/radio scripts 2 (hard or impossible to correct once sent); email and paid social 1; web, search 1.
- Affiliate-produced: +2 (CFPB holds the lender responsible and we see the least of their process).
- Open blocking findings at submission (each justified rather than fixed): +1 each, capped at 3.
Score 6 or more is high, 4 to 5 medium, below 4 low. A reviewer can override the tier with a reason, which is logged.

Due date is the earlier of (submitted + SLA for tier, in business days: high 2, medium 3, low 5) and (requested launch date minus 1 business day).

## Consequences
- The rules are explainable on hover in the queue ("High: mortgage, affiliate, 1 justified blocker").
- Weights live in one function in `shared/` and are tested.

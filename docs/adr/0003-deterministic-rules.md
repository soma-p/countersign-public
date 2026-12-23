# ADR 0003: A deterministic, cited rule engine instead of an LLM reviewer

Status: accepted, Dec 23 2026

## Context
The automated check is the core of the product. It could be a rule engine, an LLM, or both.

## Options
| Option | For | Against |
|---|---|---|
| LLM review of each piece | Catches tone and net-impression issues; little rule authoring | Not reproducible; hard to explain to an examiner why something passed; can miss a missing NMLS ID on one run and catch it on the next; cost and latency per keystroke |
| **Rule engine with citations** | Same input gives the same output; every flag cites a regulation and the exact span; fast enough to run on every keystroke; testable | Only catches what someone wrote a rule for; no judgment |
| Both | Best coverage | Two systems to build in a day |

## Decision
Rule engine. Each rule has an id, a severity (blocking, warning, advisory), a scope (products and channels it applies to), a citation, a plain-English explanation, a suggested fix, and a matcher that returns text spans. Rules come in three shapes, which cover everything we encode:
1. **Prohibited phrase**: a pattern that should not appear (e.g. "guaranteed approval").
2. **Trigger requires disclosure**: if a trigger pattern appears, a required pattern must also appear (e.g. a monthly payment amount requires "APR").
3. **Required element**: a pattern that must appear for a product or channel (e.g. NMLS ID on mortgage, unsubscribe on email).

An LLM pass is the planned next step for judgment-type checks, and it would be shown as "suggestions" and never as blocking flags.

## Consequences
- The machine does the lookups; people do the judgment. This matches the split described in the research.
- Rule quality is the product. Rules ship with tests (`shared/rules.test.ts`) and a public reference page so submitters can read exactly what is checked.

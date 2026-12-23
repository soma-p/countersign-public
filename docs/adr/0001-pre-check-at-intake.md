# ADR 0001: Put the automated check at intake, not only in review

Status: accepted, Dec 23 2026

## Context
Throughput depends on reviewer minutes per round and rounds per piece (see docs/02). Automating checks inside the reviewer's screen cuts minutes per round. Running the same checks while the submitter is still writing also cuts rounds, because the mechanical issues never reach a reviewer.

## Decision
The rule engine runs in the browser on every edit of the intake form and again on the server when the piece is submitted. Blocking findings must be fixed, or the submitter must write a short justification per finding ("APR shown on the linked rate table, see asset"). Justifications are shown to the reviewer next to the flag.

## Consequences
- Submitters see compliance rules early, which also teaches them the rules.
- The server re-runs the check and stores its own results, so a modified client cannot skip it.
- Rules must be fast and precise. A noisy rule at intake is worse than no rule, because it trains people to type justifications without reading. Every rule has tests for both a hit and a near miss.

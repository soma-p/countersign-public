# Brand and UI guidelines

## Name and mark
**Countersign**: to add a second signature confirming a first. It is what the compliance team does to marketing's work. The mark is a small square seal with a single check stroke, drawn in ink. The wordmark is IBM Plex Sans SemiBold, sentence case.

## Type
- **IBM Plex Sans** for the interface (400, 500, 600). Designed for IBM's enterprise products; reads as institutional without being stiff, and it is not the default every template uses.
- **IBM Plex Mono** for approval IDs, citations, counts, dates in tables.
- Scale: 12 (meta), 13 (table), 14 (body UI), 16 (content under review, line-height 1.65), 20 (page title), 28 (dashboard figures). No size above 28.

## Colour
| Token | Hex | Use |
|---|---|---|
| ink | #15171C | Primary text, primary buttons |
| ink-2 | #4A4F5C | Secondary text |
| ink-3 | #80858F | Meta text, placeholders |
| line | #E3E3DE | Borders, dividers |
| paper | #FFFFFF | Surfaces |
| canvas | #F6F6F3 | App background behind surfaces |
| block | #B42318 / bg #FCEDEB | Blocking findings, overdue |
| warn | #A15C07 / bg #FDF3E1 | Warnings, due soon |
| note | #3E5A7A / bg #EDF2F7 | Advisory findings, informational |
| ok | #1D6B47 / bg #E8F3EC | Approved, resolved |
| diff-add | #1D6B47 underline on #E8F3EC | Inserted text |
| diff-del | #B42318 strikethrough on #FCEDEB | Removed text |

Colour only ever signals state. Buttons are ink or outlined; there is no brand accent colour.

## Shape and space
- 4 px radius on inputs and buttons, 6 px on panels. No pills except tiny status chips.
- 1 px borders, no drop shadows except menus and popovers.
- 4 px spacing grid. Table rows 40 px.

## Voice
- Sentence case everywhere. Buttons are verbs: "Submit for review", "Request changes", "Approve with conditions".
- Specific over soft. "Payment amount shown without APR" rather than "Potential disclosure issue detected".
- Cite regulations the way counsel does: `12 CFR 1026.24(d)`.
- No exclamation marks, no emoji, no "AI-powered".

## States
Every list has an empty state that says what to do next. Every async action shows progress inline in the button. Errors say what failed and what to try.

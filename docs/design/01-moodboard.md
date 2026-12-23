# Mood board

The product is a working tool that a compliance analyst has open all day and that an examiner may one day see in a screen share. It should feel like a well-kept ledger: calm, dense, exact. It should not feel like a marketing site, a startup dashboard template, or an "AI assistant".

## References and what we take from each

| Reference | What we take | What we leave |
|---|---|---|
| **GitHub pull request review** | Inline comments anchored to text; resolved and unresolved threads; "changes requested" as a first-class decision; diff with additions and removals in place; a timeline of every event | Developer jargon; green/red diff saturation |
| **Linear** | Dense list rows with status, priority and owner readable in one line; keyboard-first; quiet chrome so content leads | Dark default theme, purple accent |
| **Stripe Dashboard** | Typographic hierarchy instead of boxes; tables that are actually tables; monospace for IDs and amounts; restrained colour reserved for state | Illustration and gradients from Stripe marketing pages |
| **Grammarly / Google Docs suggestions** | Underlined spans in the text linked to an explanation card in the margin; "accept" and "dismiss" on each finding | Gamified scores, celebratory animations |
| **Legal redlines (Word track changes, Ironclad)** | Strikethrough for removed copy, underline for inserted, the vocabulary reviewers already use | Word's colour-per-author clutter |
| **Government and regulatory documents (eCFR, Federal Register)** | Citations formatted exactly as lawyers write them (12 CFR 1026.24(d)); serif-free but formal tone | Dense walls of text |
| **Paper review stamps and approval slips** | The approval record as a printable slip with an ID, approver, date and expiry, the one place the product shows a bit of character | Skeuomorphism |

## Principles drawn from the board

1. **Content is the page.** The marketing copy under review gets the widest column and the best typography. Everything else is margin.
2. **Colour means state.** Red is blocking, amber is warning, slate is advisory, green is approved. Nothing else is coloured. No decorative accent colour.
3. **Numbers and IDs are monospace.** Approval IDs, citations, dates in tables, counts.
4. **One line per row.** The queue fits 20+ items on a laptop screen without scrolling.
5. **Say exactly what is wrong and where.** Every flag shows the quote, the rule, the citation and the fix. No vague "this may be non-compliant".
6. **No AI tells.** No sparkle icons, no gradient buttons, no "Your AI copilot", no emoji, no pill-shaped everything, no glassmorphism, no card grid of feature tiles, no Inter-on-purple.

See `moodboard.html` for the swatches, type specimen and component samples.

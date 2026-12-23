# ADR 0007: Word-level diff and quote-anchored comments

Status: accepted, Dec 23 2026

## Context
Round 2 should cost a fraction of round 1. The reviewer needs to see only what changed and whether each earlier comment was addressed.

## Options
- Line diff: too coarse for marketing copy, where one paragraph is one line.
- Character diff: noisy.
- **Word diff** (jsdiff `diffWordsWithSpace`): matches how people read copy edits.

## Decision
Word diff between any two versions, defaulting to previous vs current. Comments store the quoted text and its offset. On a new version the comment is re-anchored to the nearest occurrence of the quote; if none exists, it is marked "text changed since comment". Required comments block approval until resolved.

## Consequences
- Works on plain text. When file extraction is added (see docs/02), the diff runs on the extracted text.

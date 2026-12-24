/**
 * Suggests fixes for compliance terms that OCR misread ("FDlC", "Subiect to credlt approva1").
 * The pre-check looks for these exact words, so a misread one makes a required disclosure look missing.
 * Suggestions only: the submitter clicks to accept each one. Pure, so it is unit-tested.
 */
export const TERMS = [
  'Subject to credit approval',
  'Equal Housing Opportunity',
  'Equal Housing Lender',
  'Annual Percentage Rate',
  'Annual Percentage Yield',
  'ClearPath Financial',
  'Member FDIC',
  'NMLS ID',
  'NMLS',
  'FDIC',
  'APRs',
  'APR',
  'APY',
];

export interface Fix {
  /** the text as read */
  from: string;
  /** the suggested term */
  to: string;
}

/** Characters OCR confuses, mapped to one representative. */
const CONFUSE: Record<string, string> = { '0': 'o', '1': 'l', i: 'l', '|': 'l', '!': 'l', '5': 's', $: 's', '8': 'b', '6': 'b' };
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/rn/g, 'm')
    .replace(/vv/g, 'w')
    .replace(/./g, (c) => CONFUSE[c] ?? c);

function distance(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return d[b.length];
}

/** Short terms (one word, five letters or fewer) only match through confusable characters; longer ones allow small edits. */
function matches(read: string, term: string): boolean {
  if (read.toLowerCase() === term.toLowerCase()) return false;
  const r = norm(read);
  const t = norm(term);
  if (r === t) return true;
  if (!term.includes(' ') && term.length <= 5) return false;
  const rw = r.split(' ');
  const tw = t.split(' ');
  if (rw.length !== tw.length) return false;
  // Every word must be close, and a plain plural ("approvals") is a different word, not a misread.
  let total = 0;
  for (let i = 0; i < tw.length; i++) {
    if (rw[i] === `${tw[i]}s`) return false;
    const d = distance(rw[i], tw[i]);
    if (d > (tw[i].length >= 6 ? 2 : tw[i].length >= 3 ? 1 : 0)) return false;
    total += d;
  }
  return total <= Math.max(1, Math.floor(t.length / 8));
}

const MAX_FIXES = 8;

export function lexiconFixes(text: string): Fix[] {
  const tokens = [...text.matchAll(/\S+/g)].map((m) => {
    const lead = m[0].match(/^[("'“]*/)![0].length;
    const core = m[0].slice(lead).replace(/[.,;:)"'”]+$/, '');
    return { start: m.index! + lead, end: m.index! + lead + core.length, core };
  });
  const used = new Set<number>();
  const out: Fix[] = [];
  for (const term of TERMS) {
    const n = term.split(' ').length;
    for (let i = 0; i + n <= tokens.length && out.length < MAX_FIXES; i++) {
      if ([...Array(n).keys()].some((k) => used.has(i + k))) continue;
      const window = tokens.slice(i, i + n);
      if (window.some((t) => !t.core)) continue;
      const read = window.map((t) => t.core).join(' ');
      if (!matches(read, term)) continue;
      for (let k = 0; k < n; k++) used.add(i + k);
      const from = text.slice(window[0].start, window[n - 1].end);
      if (!out.some((f) => f.from === from)) out.push({ from, to: term });
    }
  }
  return out;
}

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { renderPng, type Degrade } from './ocr-render';
import { TERMS, lexiconFixes } from '../../src/extract/lexicon';

/**
 * Measures the real upload path, for each preprocessing mode. Not part of the default run:
 *   OCR_BENCH=1 npx playwright test ocr-bench
 *
 * Metrics per file:
 *   words        share of truth tokens the OCR produced
 *   silent miss  truth tokens the OCR dropped entirely; no flag can point at these
 *   caught       share of wrong OCR tokens that the "Look closely at" flags name
 *   flags/token  flags shown per OCR token (the submitter's checking burden)
 *
 * Rendered samples gate the mean number accuracy for the app's default mode (regression guard).
 * The public-domain corpus is reported only.
 */
const MODES = ['none', 'sauvola', 'ink'] as const;
const APP_DEFAULT = 'none'; // keep in sync with DEFAULT_PRE in src/extract/preprocess.ts

const SAMPLES: { name: string; font: string; lines: string[]; degrade?: Degrade }[] = [
  {
    name: 'loan headline, large',
    font: '44px Arial, Helvetica, sans-serif',
    lines: ['Personal loans from ClearPath Financial.', 'APRs from 8.99% to 35.99%, terms from 24 to 60 months.', 'Subject to credit approval.'],
  },
  {
    name: 'card web module, medium',
    font: '28px Arial, Helvetica, sans-serif',
    lines: ['Earn 2% cash back on every purchase. No annual fee.', '19.24% to 29.24% variable APR. Subject to credit approval.'],
  },
  {
    name: 'payment copy, monospace',
    font: '36px "Courier New", monospace',
    lines: ['Payments as low as $289/mo.', 'APR 19.99% to 29.99%. Terms 36 to 60 months.'],
  },
  {
    name: 'small print, serif',
    font: '22px Georgia, serif',
    lines: ['Rates as low as 5.99% APR. Min. $5,000 loan amount.', 'Member FDIC. NMLS #1234567. Equal housing lender.'],
  },
  {
    name: 'small print, sans',
    font: '18px Verdana, sans-serif',
    lines: ['Rates shown are for qualified applicants. Terms 12 to 60 months.', 'Offer may change without notice. Subject to credit approval.'],
  },
  {
    name: 'small print, blurred',
    font: '26px Arial, Helvetica, sans-serif',
    lines: ['Subject to credit approval. APR 8.99% to 35.99%.', 'Payments as low as $289/mo. Terms 24 to 60 months.'],
    degrade: { blur: 1.2 },
  },
  {
    name: 'fine print, JPEG q0.4',
    font: '16px Arial, Helvetica, sans-serif',
    lines: ['Rates as low as 5.99% APR. Min. $5,000 loan amount.', 'Member FDIC. NMLS #1234567. Subject to credit approval.'],
    degrade: { jpegQuality: 0.4 },
  },
];

const CORPUS = (
  JSON.parse(readFileSync(fileURLToPath(new URL('../ocr-corpus/manifest.json', import.meta.url)), 'utf8')) as {
    file: string;
    kind: 'poster' | 'ad' | 'document';
    split: 'calibration' | 'heldout' | 'heldout-finance';
    lang: string;
    truth: string;
  }[]
).filter((e) => e.lang === 'en'); // English only: French is out of scope

const key = (t: string) => t.toLowerCase();
const tokens = (s: string) => s.split(/\s+/).map((t) => key(t.replace(/[.,;:]+$/, ''))).filter(Boolean);
const isNumber = (t: string) => /\d/.test(t);
const pct = (x: number) => `${(x * 100).toFixed(0).padStart(3)}%`;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);

interface Result {
  name: string;
  kind: string;
  routed: boolean;
  colours: number;
  edge: number;
  words: number;
  numbers: number;
  silentMiss: number;
  caught: number;
  flagsPerToken: number;
  /** lexicon suggestions offered, and word recall if every one is accepted */
  fixes: number;
  wordsFixed: number;
  read: string;
}

function score(name: string, kind: string, truth: string, read: string, flags: string[], art: { routed: boolean; colours: number; edge: number }): Result {
  const truthTok = tokens(truth);
  const readTok = tokens(read);
  const truthSet = new Set(truthTok);
  const readSet = new Set(readTok);
  const flagSet = new Set(flags.map((f) => key(f.replace(/[.,;:]+$/, ''))));
  const nums = truthTok.filter(isNumber);
  const wrong = readTok.filter((t) => !truthSet.has(t));
  const words = truthTok.filter((t) => readSet.has(t)).length / truthTok.length;
  const fixes = lexiconFixes(read);
  const fixedSet = new Set(tokens(fixes.reduce((t, f) => t.replace(f.from, f.to), read)));
  const wordsFixed = truthTok.filter((t) => fixedSet.has(t)).length / truthTok.length;
  return {
    name,
    kind,
    ...art,
    words,
    numbers: nums.length ? nums.filter((t) => readSet.has(t)).length / nums.length : 1,
    silentMiss: 1 - words,
    caught: wrong.length ? wrong.filter((t) => flagSet.has(t)).length / wrong.length : 1,
    flagsPerToken: readTok.length ? flags.length / readTok.length : 0,
    fixes: fixes.length,
    wordsFixed,
    read,
  };
}

async function readImage(page: Page, mode: string, name: string, mimeType: string, buffer: Buffer) {
  await page.goto('/');
  await page.evaluate((m) => {
    localStorage.setItem('countersign.user', 'u_dana');
    localStorage.setItem('countersign.ocrPre', m);
  }, mode);
  await page.goto('/new');
  await page.getByTestId('upload').setInputFiles({ name, mimeType, buffer });
  await expect(page.getByTestId('source')).toContainText(name, { timeout: 120_000 });
  const copy = await page.getByTestId('copy').inputValue();
  const routed = (await page.getByTestId('artwork-panel').count()) > 0;
  // When the image is routed as artwork, the read text is only offered, so score the suggestion.
  const read = routed ? await page.getByTestId('ocr-suggestion').innerText() : copy;
  const flags = (await page.getByTestId('suspect').allTextContents()).map((f) => f.trim());
  const source = page.getByTestId('source');
  const colours = Number((await source.getAttribute('data-colours')) ?? 0);
  const edge = Number((await source.getAttribute('data-edge')) ?? 0);
  return { read, flags, routed, colours, edge };
}

const mimeOf = (file: string) => (file.endsWith('.png') ? 'image/png' : 'image/jpeg');

function summarise(label: string, rs: Result[]) {
  if (!rs.length) return;
  console.log(
    `${label.padEnd(26)} words ${pct(mean(rs.map((r) => r.words)))}  silent miss ${pct(mean(rs.map((r) => r.silentMiss)))}  ` +
      `wrong caught ${pct(mean(rs.map((r) => r.caught)))}  flags/token ${mean(rs.map((r) => r.flagsPerToken)).toFixed(2)}  numbers ${pct(mean(rs.map((r) => r.numbers)))}  ` +
      `lexicon fixes ${rs.reduce((n, r) => n + r.fixes, 0)} (words after ${pct(mean(rs.map((r) => r.wordsFixed)))})`,
  );
}

test.describe('OCR accuracy', () => {
  test.skip(!process.env.OCR_BENCH, 'set OCR_BENCH=1 to run');
  test.setTimeout(30 * 60_000);

  test('preprocessing modes on rendered samples and public-domain corpus', async ({ page }) => {
    const all: { mode: string; results: Result[] }[] = [];
    for (const mode of MODES) {
      const results: Result[] = [];
      for (const s of SAMPLES) {
        const jpeg = s.degrade?.jpegQuality !== undefined;
        const buffer = await renderPng(page, s.lines, s.font, s.degrade);
        const got = await readImage(page, mode, jpeg ? 'sample.jpg' : 'sample.png', jpeg ? 'image/jpeg' : 'image/png', buffer);
        results.push(score(s.name, 'render', s.lines.join(' '), got.read, got.flags, got));
      }
      for (const item of CORPUS) {
        const buffer = readFileSync(fileURLToPath(new URL(`../ocr-corpus/${item.file}`, import.meta.url)));
        const got = await readImage(page, mode, item.file, mimeOf(item.file), buffer);
        results.push(score(item.file, item.kind, item.truth, got.read, got.flags, got));
      }
      all.push({ mode, results });
    }

    console.log('\n--- per file ---');
    for (const { mode, results } of all) {
      for (const r of results.filter((x) => x.kind !== 'render')) {
        console.log(`[${mode}] ${r.name.padEnd(40)} words ${pct(r.words)}  silent miss ${pct(r.silentMiss)}  wrong caught ${pct(r.caught)}  flags/token ${r.flagsPerToken.toFixed(2)}`);
        console.log(`        read: ${r.read.replace(/\n/g, ' | ').slice(0, 220)}`);
      }
    }
    console.log('\n--- artwork routing (colours = palette bins for 90% of pixels, edge = edge share) ---');
    for (const r of all.find((x) => x.mode === APP_DEFAULT)!.results) {
      const split = CORPUS.find((c) => c.file === r.name)?.split ?? 'render';
      console.log(`${split.padEnd(12)} ${r.kind.padEnd(8)} ${r.name.padEnd(40)} routed ${r.routed ? 'yes' : 'no '}  colours ${String(r.colours).padStart(4)}  edge ${r.edge.toFixed(3)}`);
    }
    console.log('\n--- summary ---');
    for (const { mode, results } of all) {
      summarise(`[${mode}] renders`, results.filter((r) => r.kind === 'render'));
      summarise(`[${mode}] posters`, results.filter((r) => r.kind === 'poster'));
      const finance = (r: Result) => CORPUS.find((c) => c.file === r.name)?.split === 'heldout-finance';
      summarise(`[${mode}] ads`, results.filter((r) => r.kind === 'ad' && !finance(r)));
      summarise(`[${mode}] finance (held out)`, results.filter(finance));
      const routedPosters = results.filter((r) => r.kind === 'poster' && r.routed).length;
      console.log(`[${mode}] posters routed to artwork path: ${routedPosters}`);
    }

    const defaultRenders = all.find((x) => x.mode === APP_DEFAULT)!.results.filter((r) => r.kind === 'render');
    expect(mean(defaultRenders.map((r) => r.numbers))).toBeGreaterThanOrEqual(0.9);
  });

  // Lexicon recall. No public-domain ad carries modern lending terms, so this uses lending copy rendered small,
  // blurred and heavily compressed until the OCR misreads it. Scored with the app default only; not a gate.
  // Two sets that share no copy, font or degradation setting: rules are tuned on TUNE only; TEST is scored once.
  // Milder settings (16px, blur 1, JPEG 0.3) misread 1 term in 99, which tests nothing.
  const LEXICON_SETS = {
    TEST: {
      copies: [
        ['Personal loans from ClearPath Financial. APRs from 8.99% to 35.99%.', 'Subject to credit approval. Member FDIC. Equal Housing Lender. NMLS ID 2045173.'],
        ['Home equity lines. Variable Annual Percentage Rate from 7.25%.', 'Member FDIC. Equal Housing Opportunity. Subject to credit approval. APY 4.10%.'],
      ],
      fonts: ['12px Arial, Helvetica, sans-serif', '11px Georgia, serif', '11px Verdana, sans-serif'],
      degrades: [{ blur: 1.2 }, { jpegQuality: 0.15 }, { blur: 0.9, jpegQuality: 0.2 }] as Degrade[],
    },
    TUNE: {
      copies: [
        ['Debt consolidation with ClearPath Financial. Fixed APR as low as 6.49%.', 'NMLS ID 2045173. Member FDIC. Subject to credit approval. Equal Housing Lender.'],
        ['Mortgage refinance. Annual Percentage Rate 6.875%, APRs vary by state.', 'Equal Housing Opportunity. NMLS ID 2045173. Member FDIC. Savings APY 3.95%.'],
        ['Auto loans and lines of credit from ClearPath Financial. Subject to credit approval.', 'Annual Percentage Yield 4.25%. Member FDIC. NMLS ID 2045173. Equal Housing Lender.'],
      ],
      fonts: ['12px "Times New Roman", serif', '11px Tahoma, sans-serif', '12px "Trebuchet MS", sans-serif'],
      degrades: [{ blur: 1.1 }, { jpegQuality: 0.18 }, { blur: 1, jpegQuality: 0.25 }] as Degrade[],
    },
  };

  for (const [setName, set] of Object.entries(LEXICON_SETS)) {
    test(`lexicon fixes on degraded lending copy, ${setName} set`, async ({ page }) => {
      const lower = (t: string) => t.toLowerCase();
      let seen = 0, readOk = 0, recovered = 0, falseFixes = 0, fixesOffered = 0;
      const misses: string[] = [];
      const wrong: string[] = [];
      for (const lines of set.copies)
        for (const font of set.fonts)
          for (const degrade of set.degrades) {
            const jpeg = degrade.jpegQuality !== undefined;
            const buffer = await renderPng(page, lines, font, degrade);
            const { read } = await readImage(page, APP_DEFAULT, jpeg ? 'lend.jpg' : 'lend.png', jpeg ? 'image/jpeg' : 'image/png', buffer);
            const truth = lines.join(' ');
            const fixes = lexiconFixes(read);
            const after = fixes.reduce((t, f) => t.replace(f.from, f.to), read);
            fixesOffered += fixes.length;
            for (const f of fixes) if (!lower(truth).includes(lower(f.to))) { falseFixes++; wrong.push(`${f.from} -> ${f.to}`); }
            // Longest terms first, so "Member FDIC" is not also counted as "FDIC".
            let rest = lower(truth), restRead = lower(read), restAfter = lower(after);
            for (const term of [...TERMS].sort((a, b) => b.length - a.length)) {
              const t = lower(term);
              while (rest.includes(t)) {
                rest = rest.replace(t, '');
                seen++;
                if (restRead.includes(t)) { readOk++; restRead = restRead.replace(t, ''); restAfter = restAfter.replace(t, ''); }
                else if (restAfter.includes(t)) { recovered++; restAfter = restAfter.replace(t, ''); }
                else misses.push(`${term} [${font.split(' ')[1]} ${JSON.stringify(degrade)}]  read: ${read.replace(/\n/g, ' | ').slice(0, 160)}`);
              }
            }
          }
      console.log(`\n--- lexicon ${setName} set (${set.copies.length * set.fonts.length * set.degrades.length} images) ---`);
      console.log(`terms ${seen}  read correctly ${readOk}  misread and recovered by a fix ${recovered}  still wrong ${seen - readOk - recovered}`);
      console.log(`fixes offered ${fixesOffered}  wrong fixes ${falseFixes}`);
      console.log(`recall of misread terms: ${seen - readOk ? pct(recovered / (seen - readOk)) : 'n/a'}`);
      for (const w of wrong) console.log(`  wrong fix: ${w}`);
      if (process.env.LEXICON_MISSES) for (const m of misses) console.log(`  missed: ${m}`);
    });
  }
});

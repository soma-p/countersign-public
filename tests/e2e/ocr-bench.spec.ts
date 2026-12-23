import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { renderPng, type Degrade } from './ocr-render';

/**
 * Measures the real upload path on rendered marketing copy with known text.
 * Not part of the default run: OCR_BENCH=1 npx playwright test ocr-bench
 * Reports word and number accuracy per sample, and fails under the number-accuracy floor.
 */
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

const tokens = (s: string) => s.split(/\s+/).map((t) => t.replace(/[.,;:]+$/, '')).filter(Boolean);
const isNumber = (t: string) => /\d/.test(t);

function score(truth: string, read: string) {
  const got = new Set(tokens(read));
  const all = tokens(truth);
  const nums = all.filter(isNumber);
  return {
    words: all.filter((t) => got.has(t)).length / all.length,
    numbers: nums.length ? nums.filter((t) => got.has(t)).length / nums.length : 1,
  };
}

async function readImage(page: Page, png: Buffer, mimeType: string) {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('countersign.user', 'u_dana'));
  await page.goto('/new');
  const name = mimeType === 'image/jpeg' ? 'sample.jpg' : 'sample.png';
  await page.getByTestId('upload').setInputFiles({ name, mimeType, buffer: png });
  await expect(page.getByTestId('source')).toContainText(name, { timeout: 120_000 });
  return page.getByTestId('copy').inputValue();
}

test.describe('OCR accuracy on rendered copy', () => {
  test.skip(!process.env.OCR_BENCH, 'set OCR_BENCH=1 to run');
  test.setTimeout(10 * 60_000);

  test('reports word and number accuracy and holds the number floor', async ({ page }) => {
    const rows: string[] = [];
    const numberScores: number[] = [];
    for (const s of SAMPLES) {
      const truth = s.lines.join(' ');
      const png = await renderPng(page, s.lines, s.font, s.degrade);
      const read = await readImage(page, png, s.degrade?.jpegQuality !== undefined ? 'image/jpeg' : 'image/png');
      const r = score(truth, read);
      numberScores.push(r.numbers);
      rows.push(`${s.name.padEnd(28)} words ${(r.words * 100).toFixed(0).padStart(3)}%   numbers ${(r.numbers * 100).toFixed(0).padStart(3)}%`);
      console.log(`OCR  ${s.name}\n     read: ${read.replace(/\n/g, ' | ')}`);
    }
    const mean = numberScores.reduce((a, b) => a + b, 0) / numberScores.length;
    console.log(rows.join('\n') + `\nmean number accuracy ${(mean * 100).toFixed(0)}%`);
    expect(mean).toBeGreaterThanOrEqual(0.9);
  });
});

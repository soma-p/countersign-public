import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { jpegPdf, renderPng } from './ocr-render';

async function as(page: Page, user: string, path: string) {
  await page.goto('/');
  await page.evaluate((u) => localStorage.setItem('countersign.user', u), user);
  await page.goto(path);
}

test.beforeEach(async ({ request }) => {
  await request.post('/api/admin/reset');
});

test('submitter: the pre-check blocks, the library fixes, submission lands in the queue', async ({ page }) => {
  await as(page, 'u_dana', '/new');
  await page.getByTestId('title').fill('E2E consolidation page');
  await page.getByTestId('copy').fill('Consolidate your debt. Guaranteed approval! Payments as low as $289/mo.');

  const precheck = page.getByTestId('precheck');
  await expect(precheck).toContainText('Guaranteed approval claim');
  await expect(precheck).toContainText('Payment amount without APR and terms');
  await expect(page.getByTestId('submit')).toBeDisabled();

  // Fix the claim by editing, the payment trigger by inserting library language.
  await page.getByTestId('copy').fill('Consolidate your debt into one payment. Payments as low as $289/mo.');
  await precheck.getByRole('button', { name: /Insert “Personal loan APR range/ }).first().click();
  await precheck.getByRole('button', { name: /Insert “Subject to credit approval/ }).first().click();
  await expect(precheck).toContainText('No issues found');
  await page.getByTestId('submit').click();

  await expect(page.getByRole('heading', { name: /E2E consolidation page/ })).toBeVisible();
  await expect(page.getByText(/after fixing \d+ issues? the pre-check caught/)).toBeVisible();

  await as(page, 'u_priya', '/queue');
  await expect(page.getByTestId('queue')).toContainText('E2E consolidation page');
});

test('submitter: uploads a PDF, its text fills the copy field, the pre-check runs on it, and only the file name is recorded', async ({ page, request }) => {
  await as(page, 'u_dana', '/new');
  await page.getByTestId('title').fill('E2E uploaded loan page');
  await page.getByTestId('upload').setInputFiles(fileURLToPath(new URL('./fixtures/intake-sample.pdf', import.meta.url)));

  await expect(page.getByTestId('source')).toContainText('intake-sample.pdf');
  await expect(page.getByTestId('source')).toContainText('2 pages');
  const copy = page.getByTestId('copy');
  await expect(copy).toHaveValue(/APRs from 8\.99% to 35\.99%/);
  await expect(copy).toHaveValue(/Subject to credit approval\./);

  // The extracted text is ordinary copy: the submitter can edit it before submitting.
  await copy.fill((await copy.inputValue()).replace('Personal loans', 'Personal loans for you'));
  await expect(page.getByTestId('precheck')).toContainText('No issues found');
  await page.getByTestId('submit').click();
  await expect(page).toHaveURL(/\/s\/sub_/);

  // The server keeps the file name on the version, and nothing else from the file.
  const id = new URL(page.url()).pathname.split('/').pop();
  const detail = await request.get(`/api/submissions/${id}`, { headers: { 'x-user': 'u_dana' } });
  const body = await detail.json();
  expect(body.versions[0].sourceFile).toBe('intake-sample.pdf');
  expect(body.versions[0].content).toContain('Personal loans for you from ClearPath Financial.');
});

test('submitter: an image is read with OCR; submit waits for the check; the reviewer sees the source', async ({ page, request }) => {
  test.setTimeout(150_000);
  const png = await renderPng(page, [
    'Personal loans from ClearPath Financial.',
    'APRs from 8.99% to 35.99%, terms from 24 to 60 months.',
    'Subject to credit approval.',
  ]);
  await as(page, 'u_dana', '/new');
  await page.getByTestId('title').fill('E2E uploaded image page');
  await page.getByTestId('upload').setInputFiles({ name: 'offer-banner.png', mimeType: 'image/png', buffer: png });

  await expect(page.getByTestId('source')).toContainText('offer-banner.png', { timeout: 120_000 });
  await expect(page.getByTestId('copy')).toHaveValue(/8\.99%/);
  await expect(page.getByTestId('ocr-check')).toBeVisible();
  await expect(page.getByTestId('submit')).toBeDisabled();
  await expect(page.getByTestId('submit').locator('xpath=..')).toContainText('Check the text against the image to submit.');

  await page.getByTestId('ocr-checked').check();
  await expect(page.getByTestId('precheck')).toContainText('No issues found');
  await page.getByTestId('submit').click();
  await expect(page).toHaveURL(/\/s\/sub_/);

  const id = new URL(page.url()).pathname.split('/').pop();
  const body = await (await request.get(`/api/submissions/${id}`, { headers: { 'x-user': 'u_dana' } })).json();
  expect(body.versions[0].sourceKind).toBe('image');
  expect(body.versions[0].sourceChecked).toBe(true);
  expect(body.versions[0].sourceFile).toBe('offer-banner.png');

  await as(page, 'u_priya', `/s/${id}`);
  await expect(page.getByTestId('source-chip')).toContainText('OCR text from offer-banner.png, checked by the submitter');
});

test('submitter: a scanned PDF with no text layer is read with OCR and needs the same check', async ({ page, request }) => {
  test.setTimeout(150_000);
  const lines = ['Home equity lines from ClearPath Financial.', 'Variable APR from 7.25%. Subject to credit approval.'];
  const jpeg = await renderPng(page, lines, undefined, { jpegQuality: 0.92 });
  const pdf = jpegPdf(jpeg, 1400, 60 + lines.length * 70);
  await as(page, 'u_dana', '/new');
  await page.getByTestId('title').fill('E2E scanned PDF');
  await page.getByTestId('upload').setInputFiles({ name: 'scanned-flyer.pdf', mimeType: 'application/pdf', buffer: pdf });

  await expect(page.getByTestId('source')).toContainText('scanned, read with OCR', { timeout: 120_000 });
  await expect(page.getByTestId('copy')).toHaveValue(/7\.25%/);
  await expect(page.getByTestId('submit')).toBeDisabled();
  await page.getByTestId('ocr-checked').check();
  await page.getByTestId('submit').click();
  await expect(page).toHaveURL(/\/s\/sub_/);

  const id = new URL(page.url()).pathname.split('/').pop();
  const body = await (await request.get(`/api/submissions/${id}`, { headers: { 'x-user': 'u_dana' } })).json();
  expect(body.versions[0].sourceKind).toBe('scan');
  expect(body.versions[0].sourceChecked).toBe(true);
  await as(page, 'u_priya', `/s/${id}`);
  await expect(page.getByTestId('source-chip')).toContainText('OCR text from scanned-flyer.pdf, checked by the submitter');
});

test('submitter: an image that looks like artwork is offered, not filled in; the submitter can take the text or type it', async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto('/');
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 900;
    c.height = 600;
    const g = c.getContext('2d')!;
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 1500; i++) {
      g.fillStyle = `rgb(${Math.floor(rnd() * 255)},${Math.floor(rnd() * 255)},${Math.floor(rnd() * 255)})`;
      g.fillRect(rnd() * 900, rnd() * 600, 20 + rnd() * 60, 20 + rnd() * 60);
    }
    g.fillStyle = '#fff';
    g.fillRect(60, 380, 780, 150);
    g.fillStyle = '#000';
    g.font = '46px Arial, Helvetica, sans-serif';
    g.fillText('Personal loans from ClearPath Financial.', 80, 430);
    g.fillText('APRs from 8.99% to 35.99%.', 80, 490);
    return c.toDataURL('image/png').split(',')[1];
  });
  await as(page, 'u_dana', '/new');
  await page.getByTestId('title').fill('E2E artwork page');
  await page.getByTestId('upload').setInputFiles({ name: 'poster-art.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });

  await expect(page.getByTestId('artwork-panel')).toBeVisible({ timeout: 120_000 });
  await expect(page.getByTestId('copy')).toHaveValue('');
  await expect(page.getByTestId('ocr-suggestion')).toBeVisible();

  await page.getByRole('button', { name: 'Use the read text' }).click();
  await expect(page.getByTestId('artwork-panel')).toHaveCount(0);
  await expect(page.getByTestId('copy')).not.toHaveValue('');
  await expect(page.getByTestId('ocr-check')).toBeVisible();
});

test('reviewer: comment on a selection, request changes; submitter revises; reviewer sees the diff and approves', async ({ page }) => {
  await as(page, 'u_dana', '/new');
  await page.getByTestId('title').fill('E2E card web module');
  await page.getByTestId('product').selectOption('card');
  await page.getByTestId('copy').fill(
    'Earn 2% cash back on every purchase. No annual fee. 19.24% to 29.24% variable APR. This APR will vary with the market based on the Prime Rate. Subject to credit approval.',
  );
  await expect(page.getByTestId('precheck')).toContainText('No issues found');
  await page.getByTestId('submit').click();
  await expect(page).toHaveURL(/\/s\/sub_/);
  const url = page.url();

  // Reviewer selects "on every purchase" and adds a required change.
  await as(page, 'u_priya', new URL(url).pathname);
  await page.getByTestId('doc').evaluate((el) => {
    const text = el.textContent ?? '';
    const i = text.indexOf('on every purchase');
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let pos = 0;
    let node: Node | null;
    const range = document.createRange();
    while ((node = walker.nextNode())) {
      const len = node.textContent!.length;
      if (pos + len > i) {
        range.setStart(node, i - pos);
        range.setEnd(node, i - pos + 'on every purchase'.length);
        break;
      }
      pos += len;
    }
    const sel = window.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(range);
    el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  });
  const pop = page.getByRole('dialog', { name: 'Comment on selection' });
  await pop.getByRole('textbox').fill('Rewards exclude balance transfers. Say "eligible purchases".');
  await pop.getByRole('button', { name: 'Comment' }).click();
  await expect(page.getByTestId('comments')).toContainText('1 required change open');

  // Approval is gated while the required change is open.
  const decision = page.getByTestId('decision');
  await decision.getByRole('radio', { name: 'Approve', exact: true }).check();
  await expect(decision.getByRole('alert')).toContainText('1 required change open');
  await decision.getByRole('radio', { name: 'Request changes' }).check();
  await decision.getByRole('button', { name: 'Request changes' }).click();
  await expect(page.getByText('Changes requested', { exact: false }).first()).toBeVisible();

  // Submitter revises.
  await as(page, 'u_dana', new URL(url).pathname + '/revise');
  await expect(page.getByText('What the reviewer asked for')).toBeVisible();
  const copy = page.getByTestId('copy');
  await copy.fill((await copy.inputValue()).replace('on every purchase', 'on eligible purchases'));
  await expect(page.getByText('Quoted text changed')).toBeVisible();
  await page.getByTestId('submit').click();
  await expect(page.getByRole('button', { name: /Version 2/ })).toBeVisible();

  // Reviewer sees the word diff, resolves, approves.
  await as(page, 'u_priya', new URL(url).pathname);
  const doc = page.getByTestId('doc');
  await expect(doc.locator('ins.ins').first()).toHaveText('eligible');
  await expect(doc.locator('del.del').first()).toHaveText('every');
  await page.getByTestId('comments').getByRole('button', { name: 'Resolve' }).click();
  await decision.getByRole('radio', { name: 'Approve', exact: true }).check();
  await decision.getByRole('button', { name: 'Approve version 2' }).click();
  await expect(page.getByText(/Approved as CP-\d{2}-\d{4}/)).toBeVisible();

  await page.getByRole('link', { name: 'Approval record' }).click();
  await expect(page.getByTestId('record')).toContainText('on eligible purchases');
});

test('lead: insights and the rule reference load', async ({ page }) => {
  await as(page, 'u_elena', '/insights');
  await expect(page.getByTestId('kpis')).toContainText('Rounds per approval');
  await expect(page.getByText('Most frequent first-draft issues')).toBeVisible();
  await page.goto('/library#rules');
  await expect(page.getByText('12 CFR 1026.16(g)')).toBeVisible();
});

test('submitters cannot reach the review queue', async ({ page }) => {
  await as(page, 'u_jordan', '/queue');
  await expect(page).toHaveURL(/\/mine$/);
  await expect(page.getByRole('link', { name: 'Review queue' })).toHaveCount(0);
});

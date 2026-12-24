import { beforeAll, describe, expect, it } from 'vitest';
import { app } from '../../worker/index';
import { createD1 } from './d1-shim';
import type { SubmissionDetail, SubmissionSummary } from '../../shared/types';

let env: { DB: D1Database };

async function call<T = any>(method: string, path: string, user = 'u_priya', body?: unknown) {
  const res = await app.request(
    path,
    { method, headers: { 'content-type': 'application/json', 'x-user': user }, body: body ? JSON.stringify(body) : undefined },
    env,
  );
  return { status: res.status, data: (await res.json()) as T };
}

const CLEAN_LOAN =
  'Personal loans from ClearPath Financial. APRs from 8.99% to 35.99%, terms from 24 to 60 months. Subject to credit approval.';

beforeAll(() => {
  env = { DB: createD1() };
});

describe('seed and reads', () => {
  it('seeds on first request and returns reference data', async () => {
    const { status, data } = await call('GET', '/api/bootstrap');
    expect(status).toBe(200);
    expect(data.users).toHaveLength(6);
    expect(data.disclosures.length).toBeGreaterThanOrEqual(10);
    expect(data.partners.length).toBe(4);
  });

  it('lists the queue sorted by due date, with at least one overdue item', async () => {
    const { data } = await call<SubmissionSummary[]>('GET', '/api/submissions');
    expect(data.length).toBeGreaterThan(5);
    expect(data.every((s) => ['in_review', 'changes_requested'].includes(s.status))).toBe(true);
    const due = data.map((s) => s.dueAt);
    expect([...due].sort()).toEqual(due);
    expect(data.some((s) => s.status === 'in_review' && Date.parse(s.dueAt) < Date.now())).toBe(true);
  });

  it('rejects unknown users', async () => {
    expect((await call('GET', '/api/me', 'u_nobody')).status).toBe(401);
  });
});

describe('intake', () => {
  it('refuses a submission with unexplained blocking findings', async () => {
    const { status, data } = await call('POST', '/api/submissions', 'u_dana', {
      title: 'Test',
      product: 'loan',
      channel: 'web',
      partnerId: null,
      launchDate: '2027-02-01',
      content: 'Guaranteed approval! Rates as low as 5.99%.',
    });
    expect(status).toBe(400);
    expect(data.error).toMatch(/Guaranteed approval claim/);
  });

  it('accepts a clean submission, scores risk and records what the pre-check caught', async () => {
    const { status, data } = await call<SubmissionDetail>('POST', '/api/submissions', 'u_sam', {
      title: 'Affiliate loan listing',
      product: 'loan',
      channel: 'web',
      partnerId: 'p_ratescout',
      launchDate: '2027-02-01',
      content: CLEAN_LOAN,
      intakeCaught: ['UDAAP-GUARANTEE', 'REGZ-RATE-AS-APR'],
    });
    expect(status).toBe(201);
    expect(data.status).toBe('in_review');
    expect(data.riskTier).toBe('medium');
    expect(data.riskReasons).toContain('affiliate-produced');
    expect(data.versions[0].intakeCaught).toEqual(['UDAAP-GUARANTEE', 'REGZ-RATE-AS-APR']);
    expect(data.events.map((e) => e.type)).toEqual(['submitted']);
  });
});

describe('review lifecycle', () => {
  let id = '';

  it('creates a submission with a justified blocking finding', async () => {
    const { status, data } = await call<SubmissionDetail>('POST', '/api/submissions', 'u_dana', {
      title: 'Card web module',
      product: 'card',
      channel: 'web',
      partnerId: null,
      launchDate: '2027-03-01',
      content: 'No annual fee and 2% cash back on eligible purchases. Subject to credit approval.',
      justifications: { 'REGZ-CARD-TRIGGER': 'Pricing table renders under this module.' },
    });
    expect(status).toBe(201);
    id = data.id;
    expect(data.blocking).toBe(1);
  });

  it('only reviewers decide', async () => {
    expect((await call('POST', `/api/submissions/${id}/decision`, 'u_dana', { decision: 'approve' })).status).toBe(403);
  });

  it('will not approve with an open blocking finding', async () => {
    const r = await call('POST', `/api/submissions/${id}/decision`, 'u_priya', { decision: 'approve' });
    expect(r.status).toBe(409);
    expect(r.data.error).toMatch(/Card rate or fee term/);
  });

  it('needs a reason to dismiss a finding', async () => {
    const r = await call('POST', `/api/submissions/${id}/findings/REGZ-CARD-TRIGGER`, 'u_priya', { state: 'dismissed' });
    expect(r.status).toBe(400);
  });

  it('runs a full round: required change, revision, resolve, approve', async () => {
    let r = await call<SubmissionDetail>('POST', `/api/submissions/${id}/comments`, 'u_priya', {
      quote: '2% cash back',
      offset: 19,
      body: 'Name the rewards terms.',
      kind: 'required',
    });
    expect(r.status).toBe(201);
    const commentId = r.data.comments[0].id;

    // A required change blocks approval even after the finding is dismissed.
    await call('POST', `/api/submissions/${id}/findings/REGZ-CARD-TRIGGER`, 'u_priya', { state: 'dismissed', reason: 'Checked the live page.' });
    expect((await call('POST', `/api/submissions/${id}/decision`, 'u_priya', { decision: 'approve' })).status).toBe(409);

    r = await call('POST', `/api/submissions/${id}/decision`, 'u_priya', { decision: 'changes' });
    expect(r.data.status).toBe('changes_requested');

    // Submitter cannot resubmit identical content.
    const same = await call('POST', `/api/submissions/${id}/versions`, 'u_dana', {
      content: r.data.versions[0].content,
      justifications: { 'REGZ-CARD-TRIGGER': 'Pricing table renders under this module.' },
    });
    expect(same.status).toBe(400);

    r = await call('POST', `/api/submissions/${id}/versions`, 'u_dana', {
      content:
        'No annual fee and 2% cash back on eligible purchases (see rewards terms). Purchase APR 21.24% to 29.24% variable APR. This APR will vary with the market based on the Prime Rate. Annual fee: $0. Subject to credit approval.',
      note: 'Added pricing and rewards terms.',
    });
    expect(r.status).toBe(201);
    expect(r.data.currentVersion).toBe(2);
    expect(r.data.blocking).toBe(0);

    r = await call('POST', `/api/comments/${commentId}/resolve`, 'u_priya', { resolved: true, submissionId: id });
    expect(r.data.openRequired).toBe(0);

    r = await call('POST', `/api/submissions/${id}/decision`, 'u_priya', { decision: 'approve_conditions', conditions: 'Run only with the rewards terms link live.' });
    expect(r.status).toBe(200);
    expect(r.data.status).toBe('approved');
    expect(r.data.approvalId).toMatch(/^CP-\d{2}-\d{4}$/);
    expect(r.data.approvedVersion).toBe(2);
    expect(Date.parse(r.data.expiresAt!) - Date.parse(r.data.approvedAt!)).toBeGreaterThan(360 * 86_400_000);
    expect(r.data.events.map((e) => e.type)).toEqual([
      'submitted',
      'commented',
      'finding_dismissed',
      'changes_requested',
      'resubmitted',
      'comment_resolved',
      'approved',
    ]);
  });

  it('cannot decide twice', async () => {
    expect((await call('POST', `/api/submissions/${id}/decision`, 'u_marcus', { decision: 'reject', note: 'x' })).status).toBe(409);
  });
});

describe('file intake source checks', () => {
  const base = {
    title: 'OCR listing',
    product: 'loan',
    channel: 'web',
    partnerId: null,
    launchDate: '2027-03-01',
    content: CLEAN_LOAN,
    sourceFile: 'banner.png',
    sourceKind: 'image',
  };

  it('refuses image-sourced copy until the submitter checks it, then records the source on the version', async () => {
    const refused = await call('POST', '/api/submissions', 'u_dana', base);
    expect(refused.status).toBe(400);
    expect(refused.data.error).toMatch(/Check the text read from the image/);

    const ok = await call<SubmissionDetail>('POST', '/api/submissions', 'u_dana', { ...base, sourceChecked: true });
    expect(ok.status).toBe(201);
    const v = ok.data.versions[0];
    expect(v.sourceKind).toBe('image');
    expect(v.sourceChecked).toBe(true);
    expect(v.sourceFile).toBe('banner.png');
  });

  it('treats a scanned PDF like an image: refused until checked', async () => {
    const scan = { ...base, sourceFile: 'scan.pdf', sourceKind: 'scan' };
    expect((await call('POST', '/api/submissions', 'u_dana', scan)).status).toBe(400);
    const ok = await call<SubmissionDetail>('POST', '/api/submissions', 'u_dana', { ...scan, sourceChecked: true });
    expect(ok.status).toBe(201);
    expect(ok.data.versions[0].sourceKind).toBe('scan');
  });

  it('keeps only the bare file name and ignores an unknown source kind', async () => {
    const { status, data } = await call<SubmissionDetail>('POST', '/api/submissions', 'u_dana', {
      ...base,
      sourceFile: '/tmp/private/offer.pdf',
      sourceKind: 'docx',
      sourceChecked: true,
    });
    expect(status).toBe(201);
    expect(data.versions[0].sourceFile).toBe('offer.pdf');
    expect(data.versions[0].sourceKind).toBe('');
    expect(data.versions[0].sourceChecked).toBe(false);
  });
});

describe('audit and library', () => {
  it('refuses to edit an event row', async () => {
    await expect(env.DB.prepare("UPDATE events SET type = 'x' WHERE id = 1").run()).rejects.toThrow(/append-only/);
  });

  it('only the lead edits the library', async () => {
    const body = { title: 'SMS footer (TCPA / CTIA)', body: 'Reply STOP to opt out. Msg & data rates may apply.' };
    expect((await call('PUT', '/api/disclosures/sms-footer', 'u_priya', body)).status).toBe(403);
    expect((await call('PUT', '/api/disclosures/sms-footer', 'u_elena', body)).status).toBe(200);
  });

  it('reports insights', async () => {
    const { data } = await call('GET', '/api/insights', 'u_elena');
    expect(data.approved).toBeGreaterThan(10);
    expect(data.roundsPerApproval).toBeGreaterThanOrEqual(1);
    expect(data.roundsPerApproval).toBeLessThan(2);
    expect(data.caughtAtIntake).toBeGreaterThan(0);
    expect(data.topFindings.length).toBeGreaterThan(3);
    expect(data.weekly).toHaveLength(6);
  });

  it('resets the demo', async () => {
    expect((await call('POST', '/api/admin/reset')).status).toBe(200);
    const { data } = await call<SubmissionSummary[]>('GET', '/api/submissions?scope=all');
    expect(data.some((s) => s.title === 'Card web module')).toBe(false);
  });
});

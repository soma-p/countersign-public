import { check } from '../shared/rules';
import { dueDate, scoreRisk } from '../shared/risk';
import type {
  Channel,
  Comment,
  CommentKind,
  Decision,
  EventRow,
  Finding,
  Flag,
  FlagState,
  Product,
  RiskTier,
  Status,
  SubmissionDetail,
  SubmissionSummary,
  User,
  Version,
} from '../shared/types';

export class HttpError extends Error {
  constructor(
    public status: 400 | 403 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

const j = <T>(s: string | null | undefined, fallback: T): T => {
  if (!s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
};

const iso = (d: Date) => d.toISOString();
const rid = (prefix: string) => `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;

// ---------------------------------------------------------------- reads

const SUMMARY_SQL = `
SELECT s.*, p.name AS partner_name, v.findings AS findings,
  (SELECT COUNT(*) FROM comments c WHERE c.submission_id = s.id AND c.kind = 'required' AND c.resolved_at IS NULL) AS open_required
FROM submissions s
LEFT JOIN partners p ON p.id = s.partner_id
JOIN versions v ON v.submission_id = s.id AND v.number = s.current_version`;

type Row = Record<string, any>;

function toSummary(r: Row): SubmissionSummary {
  const findings = j<Finding[]>(r.findings, []);
  return {
    id: r.id,
    ref: r.ref,
    title: r.title,
    product: r.product,
    channel: r.channel,
    partnerId: r.partner_id,
    partnerName: r.partner_name ?? null,
    launchDate: r.launch_date,
    assetUrl: r.asset_url,
    status: r.status,
    riskTier: r.risk_tier,
    riskScore: r.risk_score,
    riskReasons: j<string[]>(r.risk_reasons, []),
    riskOverride: r.risk_override,
    dueAt: r.due_at,
    submittedBy: r.submitted_by,
    assignee: r.assignee,
    currentVersion: r.current_version,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    approvalId: r.approval_id,
    approvedVersion: r.approved_version,
    approvedAt: r.approved_at,
    approvedBy: r.approved_by,
    expiresAt: r.expires_at,
    conditions: r.conditions,
    blocking: findings.filter((f) => f.severity === 'blocking').length,
    warnings: findings.filter((f) => f.severity === 'warning').length,
    openRequired: r.open_required ?? 0,
  };
}

export async function listSubmissions(db: D1Database, where = '', binds: unknown[] = []): Promise<SubmissionSummary[]> {
  const { results } = await db
    .prepare(`${SUMMARY_SQL} ${where ? 'WHERE ' + where : ''} ORDER BY s.due_at ASC`)
    .bind(...binds)
    .all<Row>();
  return results.map(toSummary);
}

export async function getSubmission(db: D1Database, id: string): Promise<SubmissionDetail> {
  const row = await db.prepare(`${SUMMARY_SQL} WHERE s.id = ?`).bind(id).first<Row>();
  if (!row) throw new HttpError(404, 'Submission not found');
  const [versions, flags, comments, events] = await db.batch<Row>([
    db.prepare('SELECT * FROM versions WHERE submission_id = ? ORDER BY number').bind(id),
    db.prepare('SELECT * FROM flags WHERE submission_id = ?').bind(id),
    db.prepare('SELECT * FROM comments WHERE submission_id = ? ORDER BY created_at').bind(id),
    db.prepare('SELECT * FROM events WHERE submission_id = ? ORDER BY id').bind(id),
  ]);
  return {
    ...toSummary(row),
    versions: versions.results.map(
      (v): Version => ({
        submissionId: v.submission_id,
        number: v.number,
        content: v.content,
        findings: j(v.findings, []),
        justifications: j(v.justifications, {}),
        intakeCaught: j(v.intake_caught, []),
        note: v.note,
        sourceFile: v.source_file ?? '',
        sourceKind: v.source_kind ?? '',
        sourceChecked: !!v.source_checked,
        createdAt: v.created_at,
        createdBy: v.created_by,
      }),
    ),
    flags: flags.results.map(
      (f): Flag => ({
        submissionId: f.submission_id,
        version: f.version,
        ruleId: f.rule_id,
        state: f.state,
        reason: f.reason,
        userId: f.user_id,
        updatedAt: f.updated_at,
      }),
    ),
    comments: comments.results.map(
      (c): Comment => ({
        id: c.id,
        submissionId: c.submission_id,
        version: c.version,
        quote: c.quote,
        offset: c.offset,
        body: c.body,
        kind: c.kind,
        userId: c.user_id,
        createdAt: c.created_at,
        resolvedAt: c.resolved_at,
        resolvedBy: c.resolved_by,
      }),
    ),
    events: events.results.map(
      (e): EventRow => ({
        id: e.id,
        submissionId: e.submission_id,
        type: e.type,
        userId: e.user_id,
        payload: j(e.payload, {}),
        createdAt: e.created_at,
      }),
    ),
  };
}

// ---------------------------------------------------------------- writes

function event(db: D1Database, submissionId: string, type: string, userId: string, payload: object, at: Date) {
  return db
    .prepare('INSERT INTO events (submission_id, type, user_id, payload, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(submissionId, type, userId, JSON.stringify(payload), iso(at));
}

export interface NewSubmission {
  title: string;
  product: Product;
  channel: Channel;
  partnerId: string | null;
  launchDate: string;
  assetUrl?: string;
  content: string;
  justifications?: Record<string, string>;
  /** Rule ids that fired while drafting and were fixed before submitting. */
  intakeCaught?: string[];
  /** Name of the uploaded file the copy was read from. The file itself is not sent. */
  sourceFile?: string;
  sourceKind?: string;
  /** Submitter confirmed the text against the image. Required for image-sourced copy. */
  sourceChecked?: boolean;
}

/** Keeps the bare file name only: no path, no unbounded length. */
export function cleanFileName(v: unknown): string {
  if (typeof v !== 'string') return '';
  return (v.split(/[\\/]/).pop() ?? '').trim().slice(0, 200);
}

/** OCR text is accepted only once the submitter has checked it against the image. */
export function cleanSource(input: { sourceKind?: unknown; sourceChecked?: unknown }): { kind: 'pdf' | 'image' | 'scan' | ''; checked: boolean } {
  const k = input.sourceKind;
  const kind = k === 'pdf' || k === 'image' || k === 'scan' ? k : '';
  const ocr = kind === 'image' || kind === 'scan';
  const checked = input.sourceChecked === true;
  if (ocr && !checked) {
    throw new HttpError(400, 'Check the text read from the image against the image before submitting.');
  }
  return { kind, checked: ocr && checked };
}

function validateJustifications(findings: Finding[], justifications: Record<string, string>) {
  const unjustified = findings.filter((f) => f.severity === 'blocking' && !(justifications[f.ruleId] ?? '').trim());
  if (unjustified.length) {
    throw new HttpError(
      400,
      `Fix or explain blocking findings before submitting: ${unjustified.map((f) => f.title).join('; ')}`,
    );
  }
}

const PRODUCTS = ['card', 'loan', 'mortgage'];
const CHANNELS = ['web', 'email', 'sms', 'search', 'social', 'direct_mail', 'video'];

export async function createSubmission(db: D1Database, actor: User, input: NewSubmission, now = new Date()) {
  if (!input.title?.trim()) throw new HttpError(400, 'Title is required');
  if (!PRODUCTS.includes(input.product)) throw new HttpError(400, 'Choose a product');
  if (!CHANNELS.includes(input.channel)) throw new HttpError(400, 'Choose a channel');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.launchDate ?? '')) throw new HttpError(400, 'Requested launch date is required');
  if (!input.content?.trim()) throw new HttpError(400, 'Paste the copy to review');

  const affiliate = !!input.partnerId;
  const findings = check({ content: input.content, product: input.product, channel: input.channel, affiliate });
  const justifications = input.justifications ?? {};
  validateJustifications(findings, justifications);
  const source = cleanSource(input);
  const risk = scoreRisk({ product: input.product, channel: input.channel, affiliate, findings });
  const due = dueDate(now, risk.tier, input.launchDate);
  const caught = (input.intakeCaught ?? []).filter((r) => typeof r === 'string' && !findings.some((f) => f.ruleId === r)).slice(0, 40);

  const n = await db.prepare('SELECT COUNT(*) AS n FROM submissions').first<{ n: number }>();
  const id = rid('sub');
  const ref = `MR-${1001 + (n?.n ?? 0)}`;
  await db.batch([
    db
      .prepare(
        `INSERT INTO submissions (id, ref, title, product, channel, partner_id, launch_date, asset_url, status,
          risk_tier, risk_score, risk_reasons, due_at, submitted_by, current_version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'in_review', ?, ?, ?, ?, ?, 1, ?, ?)`,
      )
      .bind(
        id,
        ref,
        input.title.trim(),
        input.product,
        input.channel,
        input.partnerId,
        input.launchDate,
        input.assetUrl ?? '',
        risk.tier,
        risk.score,
        JSON.stringify(risk.reasons),
        iso(due),
        actor.id,
        iso(now),
        iso(now),
      ),
    db
      .prepare(
        'INSERT INTO versions (submission_id, number, content, findings, justifications, intake_caught, note, created_at, created_by, source_file, source_kind, source_checked) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(
        id,
        input.content,
        JSON.stringify(findings),
        JSON.stringify(justifications),
        JSON.stringify(caught),
        '',
        iso(now),
        actor.id,
        cleanFileName(input.sourceFile),
        source.kind,
        source.checked ? 1 : 0,
      ),
    event(db, id, 'submitted', actor.id, { version: 1, findings: findings.length, tier: risk.tier, caughtAtIntake: caught.length }, now),
  ]);
  return id;
}

export async function resubmit(
  db: D1Database,
  actor: User,
  id: string,
  input: { content: string; justifications?: Record<string, string>; note?: string; sourceFile?: string; sourceKind?: string; sourceChecked?: boolean },
  now = new Date(),
) {
  const s = await getSubmission(db, id);
  if (s.status !== 'changes_requested') throw new HttpError(409, 'Only submissions with changes requested can be revised');
  if (actor.role === 'submitter' && actor.id !== s.submittedBy) throw new HttpError(403, 'Only the submitter can revise this');
  if (!input.content?.trim()) throw new HttpError(400, 'Content is required');
  const prev = s.versions[s.versions.length - 1];
  if (prev.content === input.content) throw new HttpError(400, 'No changes since the last version');

  const affiliate = !!s.partnerId;
  const findings = check({ content: input.content, product: s.product, channel: s.channel, affiliate });
  const justifications = input.justifications ?? {};
  validateJustifications(findings, justifications);
  const source = cleanSource(input);
  const risk = s.riskOverride
    ? { tier: s.riskTier, score: s.riskScore, reasons: s.riskReasons }
    : scoreRisk({ product: s.product, channel: s.channel, affiliate, findings });
  // Re-review of a revision gets the tier SLA from now, capped by launch.
  const due = dueDate(now, risk.tier, s.launchDate);
  const number = s.currentVersion + 1;

  // Carry required comments forward: re-anchor by quote; mark the ones whose text is gone.
  await db.batch([
    db
      .prepare(
        'INSERT INTO versions (submission_id, number, content, findings, justifications, note, created_at, created_by, source_file, source_kind, source_checked) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(
        id,
        number,
        input.content,
        JSON.stringify(findings),
        JSON.stringify(justifications),
        input.note ?? '',
        iso(now),
        actor.id,
        cleanFileName(input.sourceFile),
        source.kind,
        source.checked ? 1 : 0,
      ),
    db
      .prepare(
        `UPDATE submissions SET status = 'in_review', current_version = ?, risk_tier = ?, risk_score = ?, risk_reasons = ?, due_at = ?, updated_at = ? WHERE id = ?`,
      )
      .bind(number, risk.tier, risk.score, JSON.stringify(risk.reasons), iso(due), iso(now), id),
    event(db, id, 'resubmitted', actor.id, { version: number, findings: findings.length, note: input.note ?? '' }, now),
  ]);
}

export async function assign(db: D1Database, actor: User, id: string, userId: string | null, now = new Date()) {
  requireReviewer(actor);
  const s = await getSubmission(db, id);
  await db.batch([
    db.prepare('UPDATE submissions SET assignee = ?, updated_at = ? WHERE id = ?').bind(userId, iso(now), id),
    event(db, id, 'assigned', actor.id, { from: s.assignee, to: userId }, now),
  ]);
}

export async function setFlag(
  db: D1Database,
  actor: User,
  id: string,
  ruleId: string,
  state: FlagState,
  reason: string,
  now = new Date(),
) {
  requireReviewer(actor);
  const s = await getSubmission(db, id);
  const v = s.versions[s.versions.length - 1];
  if (!v.findings.some((f) => f.ruleId === ruleId)) throw new HttpError(404, 'No such finding on the current version');
  if (state === 'dismissed' && !reason.trim()) throw new HttpError(400, 'Give a reason for dismissing a finding');
  await db.batch([
    db
      .prepare(
        `INSERT INTO flags (submission_id, version, rule_id, state, reason, user_id, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (submission_id, version, rule_id) DO UPDATE SET state = excluded.state, reason = excluded.reason, user_id = excluded.user_id, updated_at = excluded.updated_at`,
      )
      .bind(id, v.number, ruleId, state, reason, actor.id, iso(now)),
    event(db, id, `finding_${state}`, actor.id, { ruleId, reason, version: v.number }, now),
  ]);
}

export async function addComment(
  db: D1Database,
  actor: User,
  id: string,
  input: { quote: string; offset: number; body: string; kind: CommentKind },
  now = new Date(),
) {
  const s = await getSubmission(db, id);
  if (!input.body?.trim()) throw new HttpError(400, 'Comment is empty');
  if (actor.role === 'submitter' && input.kind === 'required') throw new HttpError(403, 'Only reviewers can add required changes');
  const cid = rid('cm');
  await db.batch([
    db
      .prepare(
        'INSERT INTO comments (id, submission_id, version, quote, offset, body, kind, user_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(cid, id, s.currentVersion, input.quote ?? '', input.offset ?? 0, input.body.trim(), input.kind, actor.id, iso(now)),
    event(db, id, 'commented', actor.id, { commentId: cid, kind: input.kind, quote: input.quote }, now),
  ]);
  return cid;
}

export async function resolveComment(db: D1Database, actor: User, commentId: string, resolved: boolean, now = new Date()) {
  const c = await db.prepare('SELECT * FROM comments WHERE id = ?').bind(commentId).first<Row>();
  if (!c) throw new HttpError(404, 'Comment not found');
  if (c.kind === 'required' && actor.role === 'submitter') throw new HttpError(403, 'Reviewers resolve required changes');
  await db.batch([
    db
      .prepare('UPDATE comments SET resolved_at = ?, resolved_by = ? WHERE id = ?')
      .bind(resolved ? iso(now) : null, resolved ? actor.id : null, commentId),
    event(db, c.submission_id, resolved ? 'comment_resolved' : 'comment_reopened', actor.id, { commentId }, now),
  ]);
}

function requireReviewer(actor: User) {
  if (actor.role === 'submitter') throw new HttpError(403, 'Reviewer or lead role required');
}

export async function decide(
  db: D1Database,
  actor: User,
  id: string,
  input: { decision: Decision; note?: string; conditions?: string; expiresMonths?: number },
  now = new Date(),
) {
  requireReviewer(actor);
  const s = await getSubmission(db, id);
  if (s.status !== 'in_review') throw new HttpError(409, 'This submission is not waiting for review');
  if (actor.id === s.submittedBy) throw new HttpError(403, 'You cannot review your own submission');
  const v = s.versions[s.versions.length - 1];
  const note = (input.note ?? '').trim();

  if (input.decision === 'approve' || input.decision === 'approve_conditions') {
    const flagged = new Map(s.flags.filter((f) => f.version === v.number).map((f) => [f.ruleId, f.state]));
    const openBlocking = v.findings.filter((f) => f.severity === 'blocking' && flagged.get(f.ruleId) !== 'dismissed');
    if (openBlocking.length)
      throw new HttpError(409, `Dismiss with a reason or send back: ${openBlocking.map((f) => f.title).join('; ')}`);
    if (s.openRequired) throw new HttpError(409, `${s.openRequired} required change${s.openRequired > 1 ? 's are' : ' is'} still open`);
    if (input.decision === 'approve_conditions' && !(input.conditions ?? '').trim())
      throw new HttpError(400, 'State the conditions');

    const months = Math.min(Math.max(input.expiresMonths ?? 12, 1), 24);
    const expires = new Date(now);
    expires.setUTCMonth(expires.getUTCMonth() + months);
    const cnt = await db.prepare('SELECT COUNT(*) AS n FROM submissions WHERE approval_id IS NOT NULL').first<{ n: number }>();
    const approvalId = `CP-${String(now.getUTCFullYear()).slice(2)}-${String(101 + (cnt?.n ?? 0)).padStart(4, '0')}`;
    await db.batch([
      db
        .prepare(
          `UPDATE submissions SET status = 'approved', approval_id = ?, approved_version = ?, approved_at = ?, approved_by = ?, expires_at = ?, conditions = ?, updated_at = ? WHERE id = ?`,
        )
        .bind(approvalId, v.number, iso(now), actor.id, iso(expires), (input.conditions ?? '').trim(), iso(now), id),
      event(db, id, 'approved', actor.id, { version: v.number, approvalId, conditions: input.conditions ?? '', note, months }, now),
    ]);
    return;
  }

  if (input.decision === 'changes') {
    const required = s.comments.filter((c) => c.kind === 'required' && !c.resolvedAt).length;
    const flagged = new Map(s.flags.filter((f) => f.version === v.number).map((f) => [f.ruleId, f.state]));
    const confirmed = v.findings.filter((f) => flagged.get(f.ruleId) === 'confirmed').length;
    if (!required && !confirmed && !note)
      throw new HttpError(400, 'Add a required change, confirm a finding, or write a note so the submitter knows what to fix');
  }
  if (input.decision === 'reject' && !note) throw new HttpError(400, 'Give a reason for rejecting');

  const status: Status = input.decision === 'changes' ? 'changes_requested' : 'rejected';
  await db.batch([
    db.prepare('UPDATE submissions SET status = ?, updated_at = ? WHERE id = ?').bind(status, iso(now), id),
    event(db, id, input.decision === 'changes' ? 'changes_requested' : 'rejected', actor.id, { version: v.number, note }, now),
  ]);
}

export async function overrideRisk(db: D1Database, actor: User, id: string, tier: RiskTier, reason: string, now = new Date()) {
  requireReviewer(actor);
  if (!reason.trim()) throw new HttpError(400, 'Give a reason for the override');
  const s = await getSubmission(db, id);
  const created = new Date(s.versions[s.versions.length - 1].createdAt);
  const due = dueDate(created, tier, s.launchDate);
  await db.batch([
    db
      .prepare('UPDATE submissions SET risk_tier = ?, risk_override = ?, due_at = ?, updated_at = ? WHERE id = ?')
      .bind(tier, reason.trim(), iso(due), iso(now), id),
    event(db, id, 'risk_overridden', actor.id, { from: s.riskTier, to: tier, reason }, now),
  ]);
}

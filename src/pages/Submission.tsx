import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { diffWordsWithSpace } from 'diff';
import { api } from '../api';
import { useApp } from '../context';
import { Avatar, Due, Risk, SEV, SEV_LABEL, StatusChip } from '../components/ui';
import { CHANNELS, PRODUCTS } from '../../shared/types';
import type { Comment, Decision, Finding, Flag, SubmissionDetail } from '../../shared/types';
import { RULES_BY_ID } from '../../shared/rules';
import { ago, longDate, shortDate, time } from '../format';

// ------------------------------------------------------------ helpers

interface Mark {
  start: number;
  end: number;
  cls: string;
  key: string;
}

const RANK: Record<string, number> = { block: 0, warn: 1, note: 2, comment: 3 };

/** Split text into segments so overlapping highlights render as one span with the strongest class. */
function segments(text: string, marks: Mark[]) {
  const cuts = new Set([0, text.length]);
  for (const m of marks) {
    cuts.add(Math.max(0, Math.min(text.length, m.start)));
    cuts.add(Math.max(0, Math.min(text.length, m.end)));
  }
  const pts = [...cuts].sort((a, b) => a - b);
  const out: { start: number; end: number; marks: Mark[] }[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [s, e] = [pts[i], pts[i + 1]];
    out.push({ start: s, end: e, marks: marks.filter((m) => m.start <= s && m.end >= e) });
  }
  return out;
}

export function locate(content: string, c: Pick<Comment, 'quote' | 'offset'>): number {
  if (!c.quote) return -1;
  if (content.slice(c.offset, c.offset + c.quote.length) === c.quote) return c.offset;
  // Nearest occurrence to the original offset.
  let best = -1;
  for (let i = content.indexOf(c.quote); i !== -1; i = content.indexOf(c.quote, i + 1)) {
    if (best === -1 || Math.abs(i - c.offset) < Math.abs(best - c.offset)) best = i;
  }
  return best;
}

const EVENT_TEXT: Record<string, (p: any) => string> = {
  submitted: (p) => `submitted version 1${p.caughtAtIntake ? `, after fixing ${p.caughtAtIntake} issue${p.caughtAtIntake > 1 ? 's' : ''} the pre-check caught` : ''}`,
  resubmitted: (p) => `submitted version ${p.version}${p.note ? `: “${p.note}”` : ''}`,
  assigned: (p) => (p.to ? 'took ownership' : 'unassigned'),
  finding_confirmed: (p) => `confirmed “${RULES_BY_ID[p.ruleId]?.title ?? p.ruleId}”`,
  finding_dismissed: (p) => `dismissed “${RULES_BY_ID[p.ruleId]?.title ?? p.ruleId}”${p.reason ? `: ${p.reason}` : ''}`,
  finding_open: (p) => `reopened “${RULES_BY_ID[p.ruleId]?.title ?? p.ruleId}”`,
  commented: (p) => `added a ${p.kind === 'required' ? 'required change' : 'suggestion'}`,
  comment_resolved: () => 'resolved a required change',
  comment_reopened: () => 'reopened a comment',
  changes_requested: (p) => `requested changes on version ${p.version}${p.note ? `: “${p.note}”` : ''}`,
  approved: (p) => `approved version ${p.version} as ${p.approvalId}`,
  rejected: (p) => `rejected version ${p.version}${p.note ? `: “${p.note}”` : ''}`,
  risk_overridden: (p) => `changed risk from ${p.from} to ${p.to}: ${p.reason}`,
};

// ------------------------------------------------------------ page

export default function SubmissionPage() {
  const { id = '' } = useParams();
  const { me, user, userName, users, toast } = useApp();
  const nav = useNavigate();
  const [s, setS] = useState<SubmissionDetail | null>(null);
  const [error, setError] = useState('');
  const [viewV, setViewV] = useState(0);
  const [showDiff, setShowDiff] = useState(true);
  const [active, setActive] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await api.get(id);
      setS(d);
      setViewV((v) => (v && v <= d.currentVersion ? v : d.currentVersion));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const act = async (fn: () => Promise<SubmissionDetail>, ok?: string) => {
    setBusy(true);
    try {
      const d = await fn();
      setS(d);
      setViewV(d.currentVersion);
      if (ok) toast(ok);
      return true;
    } catch (e) {
      toast((e as Error).message, true);
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (error) return <div className="page"><div className="empty"><h3>{error}</h3><Link to="/">Back</Link></div></div>;
  if (!s) return <div className="page"><div className="empty faint">Loading…</div></div>;

  const reviewer = me.role !== 'submitter';
  const isSubmitter = me.id === s.submittedBy;
  const canReview = reviewer && s.status === 'in_review' && !isSubmitter;
  const version = s.versions.find((v) => v.number === viewV) ?? s.versions[s.versions.length - 1];
  const prev = s.versions.find((v) => v.number === version.number - 1);
  const isCurrent = version.number === s.currentVersion;
  const flagsFor = new Map(s.flags.filter((f) => f.version === version.number).map((f) => [f.ruleId, f]));
  const submitter = user(s.submittedBy);

  return (
    <div className="page">
      <Link to={reviewer ? '/queue' : '/mine'} className="crumb">
        ← {reviewer ? 'Review queue' : 'My submissions'}
      </Link>
      <div className="page-head" style={{ alignItems: 'flex-start' }}>
        <div>
          <h1 style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {s.title} <span className="mono faint" style={{ fontSize: 13, fontWeight: 400 }}>{s.ref}</span>
          </h1>
          <div className="meta-row">
            <StatusChip status={s.status} />
            <Risk tier={s.riskTier} title={s.riskOverride ? `Overridden: ${s.riskOverride}` : s.riskReasons.join(', ')} />
            {s.status === 'in_review' && (
              <span>
                Due <Due iso={s.dueAt} />
              </span>
            )}
            <span className="sep">|</span>
            <span>{PRODUCTS[s.product]}</span>
            <span>{CHANNELS[s.channel]}</span>
            <span>{s.partnerName ? `${s.partnerName} (affiliate)` : 'ClearPath'}</span>
            <span className="sep">|</span>
            <span>
              Launch {shortDate(s.launchDate, true)}
            </span>
            <span>
              From {submitter?.name} · {submitter?.team}
            </span>
            {s.assetUrl && (
              <a href={s.assetUrl} target="_blank" rel="noreferrer">
                Asset
              </a>
            )}
          </div>
        </div>
        <Owner s={s} busy={busy} onAssign={(uid) => act(() => api.assign(s.id, uid), uid === me.id ? 'Assigned to you' : 'Owner updated')} />
      </div>

      <StatusBanner s={s} isSubmitter={isSubmitter} onRevise={() => nav(`/s/${s.id}/revise`)} userName={userName} />

      <div className="workspace">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
          <div className="panel">
            <div className="version-bar">
              <div className="version-tabs" role="group" aria-label="Versions">
                {s.versions.map((v) => (
                  <button key={v.number} aria-pressed={v.number === version.number} onClick={() => setViewV(v.number)}>
                    Version {v.number}
                    {v.number === s.currentVersion && s.versions.length > 1 ? ' (current)' : ''}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
                {prev && (
                  <label className="check">
                    <input type="checkbox" checked={showDiff} onChange={(e) => setShowDiff(e.target.checked)} data-testid="diff-toggle" />
                    Show changes since version {prev.number}
                  </label>
                )}
                {version.sourceKind && (
                  <span
                    className={`chip ${version.sourceKind === 'image' && !version.sourceChecked ? 'warn' : 'ok'}`}
                    data-testid="source-chip"
                    title="Where this copy came from"
                  >
                    {version.sourceKind === 'image'
                      ? `OCR text from ${version.sourceFile}${version.sourceChecked ? ', checked by the submitter' : ', not checked against the image'}`
                      : `Text read from ${version.sourceFile}`}
                  </span>
                )}
                <span className="faint small">
                  {userName(version.createdBy)} · {shortDate(version.createdAt)} {time(version.createdAt)}
                </span>
              </div>
            </div>
            {version.note && (
              <div className="banner note" style={{ margin: '16px 36px 0' }}>
                <span>
                  <b>Submitter’s note:</b> {version.note}
                </span>
              </div>
            )}
            <Document
              s={s}
              content={version.content}
              findings={version.findings}
              comments={s.comments}
              diffFrom={prev && showDiff ? prev.content : null}
              active={active}
              setActive={setActive}
              canComment={reviewer && isCurrent && s.status === 'in_review'}
              canSuggest={isCurrent && s.status !== 'approved' && s.status !== 'rejected'}
              onComment={(body) => act(() => api.comment(s.id, body), 'Comment added')}
            />
          </div>

          <div className="panel">
            <div className="panel-head">
              <h3>Activity</h3>
              <span className="faint small">Append-only record of every action</span>
            </div>
            <div className="panel-body" style={{ paddingTop: 4, paddingBottom: 4 }}>
              <ul className="timeline">
                {[...s.events].reverse().map((e) => (
                  <li key={e.id}>
                    <Avatar user={user(e.userId)} />
                    <span>
                      <b style={{ fontWeight: 500 }}>{userName(e.userId)}</b> {(EVENT_TEXT[e.type] ?? (() => e.type))(e.payload)}
                    </span>
                    <span className="when" title={new Date(e.createdAt).toLocaleString()}>
                      {ago(e.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <aside className="side" aria-label="Review">
          <Findings
            findings={version.findings}
            flags={flagsFor}
            justifications={version.justifications}
            caught={version.intakeCaught ?? []}
            active={active}
            setActive={setActive}
            canAct={canReview && isCurrent}
            userName={userName}
            onFlag={(ruleId, state, reason) => act(() => api.flag(s.id, ruleId, state, reason))}
            busy={busy}
          />
          <Comments
            s={s}
            content={version.content}
            active={active}
            setActive={setActive}
            canResolve={reviewer && s.status !== 'approved'}
            onResolve={(c, r) => act(() => api.resolve(c.id, s.id, r), r ? 'Marked resolved' : 'Reopened')}
            userName={userName}
            users={users}
          />
          {canReview && <DecisionPanel s={s} busy={busy} onDecide={(b) => act(() => api.decide(s.id, b))} onRisk={(t, r) => act(() => api.risk(s.id, t, r), 'Risk tier updated')} />}
          {reviewer && s.status === 'in_review' && isSubmitter && (
            <div className="panel panel-body small muted">You submitted this piece, so another reviewer has to decide on it.</div>
          )}
        </aside>
      </div>
    </div>
  );
}

// ------------------------------------------------------------ header pieces

function Owner({ s, busy, onAssign }: { s: SubmissionDetail; busy: boolean; onAssign: (id: string | null) => void }) {
  const { me, users, user } = useApp();
  const reviewers = users.filter((u) => u.role !== 'submitter');
  const owner = user(s.assignee);
  if (me.role === 'submitter' || s.status === 'approved' || s.status === 'rejected')
    return owner ? (
      <div className="meta-row">
        Reviewer <Avatar user={owner} /> {owner.name}
      </div>
    ) : null;
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      {s.assignee !== me.id && (
        <button className="btn" disabled={busy} onClick={() => onAssign(me.id)}>
          Assign to me
        </button>
      )}
      <select className="input" style={{ width: 180 }} value={s.assignee ?? ''} onChange={(e) => onAssign(e.target.value || null)} aria-label="Owner">
        <option value="">Unassigned</option>
        {reviewers.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name}
          </option>
        ))}
      </select>
    </div>
  );
}

function StatusBanner({ s, isSubmitter, onRevise, userName }: { s: SubmissionDetail; isSubmitter: boolean; onRevise: () => void; userName: (id: string | null) => string }) {
  const last = [...s.events].reverse().find((e) => ['changes_requested', 'rejected'].includes(e.type));
  if (s.status === 'changes_requested') {
    const open = s.comments.filter((c) => c.kind === 'required' && !c.resolvedAt).length;
    const confirmed = s.flags.filter((f) => f.version === s.currentVersion && f.state === 'confirmed').length;
    return (
      <div className="banner block" style={{ alignItems: 'center' }}>
        <span style={{ flex: 1 }}>
          <b>Changes requested</b> by {userName(last?.userId ?? null)} {last && ago(last.createdAt)}: {open} required change{open === 1 ? '' : 's'}
          {confirmed ? ` and ${confirmed} confirmed finding${confirmed === 1 ? '' : 's'}` : ''}.
          {last?.payload.note ? ` “${String(last.payload.note)}”` : ''}
        </span>
        {isSubmitter && (
          <button className="btn primary" onClick={onRevise}>
            Revise and resubmit
          </button>
        )}
      </div>
    );
  }
  if (s.status === 'approved')
    return (
      <div className="banner ok" style={{ alignItems: 'center' }}>
        <span style={{ flex: 1 }}>
          <b>Approved as <span className="mono">{s.approvalId}</span></b> by {userName(s.approvedBy)} on {longDate(s.approvedAt!)}. Version {s.approvedVersion} is frozen. Re-review by {longDate(s.expiresAt!)}.
          {s.conditions && <> Conditions: {s.conditions}</>}
        </span>
        <Link className="btn" to={`/s/${s.id}/record`}>
          Approval record
        </Link>
      </div>
    );
  if (s.status === 'rejected')
    return (
      <div className="banner block">
        <span>
          <b>Rejected</b> by {userName(last?.userId ?? null)}. {last?.payload.note ? String(last.payload.note) : ''}
        </span>
      </div>
    );
  return null;
}

// ------------------------------------------------------------ document

function Document(props: {
  s: SubmissionDetail;
  content: string;
  findings: Finding[];
  comments: Comment[];
  diffFrom: string | null;
  active: string | null;
  setActive: (k: string | null) => void;
  canComment: boolean;
  canSuggest: boolean;
  onComment: (b: { quote: string; offset: number; body: string; kind: string }) => Promise<boolean>;
}) {
  const { content, findings, comments, diffFrom, active, setActive } = props;
  const ref = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState<{ quote: string; offset: number; x: number; y: number } | null>(null);
  const [body, setBody] = useState('');
  const [kind, setKind] = useState<'required' | 'suggestion'>(props.canComment ? 'required' : 'suggestion');

  const marks = useMemo(() => {
    const m: Mark[] = [];
    for (const f of findings) for (const sp of f.spans) m.push({ start: sp.start, end: sp.end, cls: SEV[f.severity], key: `f:${f.ruleId}` });
    for (const c of comments) {
      const at = locate(content, c);
      if (at >= 0 && !c.resolvedAt) m.push({ start: at, end: at + c.quote.length, cls: 'comment', key: `c:${c.id}` });
    }
    return m;
  }, [findings, comments, content]);

  useEffect(() => {
    if (!active) return;
    const el = ref.current?.querySelector(`[data-k~="${CSS.escape(active)}"]`);
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [active]);

  const onMouseUp = () => {
    if (!props.canComment && !props.canSuggest) return;
    const s = window.getSelection();
    if (!s || s.isCollapsed || !ref.current || diffFrom !== null) return;
    const r = s.getRangeAt(0);
    if (!ref.current.contains(r.startContainer)) return;
    const pre = document.createRange();
    pre.selectNodeContents(ref.current);
    pre.setEnd(r.startContainer, r.startOffset);
    const offset = pre.toString().length;
    const quote = r.toString();
    if (!quote.trim()) return;
    const rect = r.getBoundingClientRect();
    const host = ref.current.getBoundingClientRect();
    setSel({ quote, offset, x: Math.min(rect.left - host.left, host.width - 340), y: rect.bottom - host.top + 8 });
    setBody('');
  };

  let rendered: React.ReactNode;
  if (diffFrom !== null) {
    rendered = diffWordsWithSpace(diffFrom, content).map((p, i) =>
      p.added ? (
        <ins key={i} className="ins">{p.value}</ins>
      ) : p.removed ? (
        <del key={i} className="del">{p.value}</del>
      ) : (
        <span key={i}>{p.value}</span>
      ),
    );
  } else {
    rendered = segments(content, marks).map((seg, i) => {
      const text = content.slice(seg.start, seg.end);
      if (!seg.marks.length) return <span key={i}>{text}</span>;
      const top = [...seg.marks].sort((a, b) => RANK[a.cls] - RANK[b.cls])[0];
      const keys = seg.marks.map((m) => m.key).join(' ');
      const isActive = seg.marks.some((m) => m.key === active);
      return (
        <mark
          key={i}
          className={`hl ${top.cls} ${isActive ? 'active' : ''}`}
          data-k={keys}
          onClick={() => setActive(top.key)}
          style={{ color: 'inherit' }}
        >
          {text}
        </mark>
      );
    });
  }

  return (
    <div className="doc" style={{ position: 'relative' }}>
      {diffFrom !== null && (
        <div className="small faint" style={{ marginBottom: 14, display: 'flex', gap: 14 }}>
          <span><ins className="ins">Added</ins></span>
          <span><del className="del">Removed</del></span>
          <span>Untick “Show changes” to see findings and comment.</span>
        </div>
      )}
      <div className="doc-text" ref={ref} onMouseUp={onMouseUp} data-testid="doc">
        {rendered}
      </div>
      {(props.canComment || props.canSuggest) && diffFrom === null && !sel && (
        <p className="faint small" style={{ marginTop: 20, marginBottom: 0 }}>
          Select text to comment on it.
        </p>
      )}
      {sel && (
        <div className="popover" style={{ left: 36 + Math.max(0, sel.x), top: 28 + sel.y }} role="dialog" aria-label="Comment on selection">
          <div className="quote small muted" style={{ borderLeft: '2px solid #8a8f6a', paddingLeft: 8, marginBottom: 10, maxHeight: 60, overflow: 'hidden' }}>
            {sel.quote}
          </div>
          <textarea className="input" rows={3} autoFocus value={body} onChange={(e) => setBody(e.target.value)} placeholder="What needs to change, and why" />
          <div style={{ display: 'flex', gap: 8, marginTop: 10, alignItems: 'center' }}>
            {props.canComment ? (
              <div className="seg" role="group" aria-label="Comment type">
                <button aria-pressed={kind === 'required'} onClick={() => setKind('required')}>Required</button>
                <button aria-pressed={kind === 'suggestion'} onClick={() => setKind('suggestion')}>Suggestion</button>
              </div>
            ) : (
              <span className="small faint">Posted as a note</span>
            )}
            <span style={{ flex: 1 }} />
            <button className="btn ghost sm" onClick={() => setSel(null)}>Cancel</button>
            <button
              className="btn primary sm"
              disabled={!body.trim()}
              onClick={async () => {
                if (await props.onComment({ quote: sel.quote, offset: sel.offset, body, kind: props.canComment ? kind : 'suggestion' })) {
                  setSel(null);
                  window.getSelection()?.removeAllRanges();
                }
              }}
            >
              Comment
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------ findings

function Findings(props: {
  findings: Finding[];
  flags: Map<string, Flag>;
  justifications: Record<string, string>;
  caught: string[];
  active: string | null;
  setActive: (k: string | null) => void;
  canAct: boolean;
  busy: boolean;
  userName: (id: string) => string;
  onFlag: (ruleId: string, state: string, reason?: string) => Promise<boolean>;
}) {
  const { findings, flags } = props;
  const [dismissing, setDismissing] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const pending = findings.filter((f) => !flags.get(f.ruleId) || flags.get(f.ruleId)!.state === 'open').length;

  return (
    <div className="panel" data-testid="findings">
      <div className="panel-head">
        <h3>Automated findings</h3>
        <span className="small faint">{findings.length ? `${pending} of ${findings.length} not yet reviewed` : ''}</span>
      </div>
      {!findings.length && (
        <div className="panel-body small muted">
          <span className="dot ok" style={{ marginRight: 8 }} />
          No rule matched this version.
          {props.caught.length > 0 && ` The pre-check caught ${props.caught.length} issue${props.caught.length > 1 ? 's' : ''} that the submitter fixed before submitting.`}
        </div>
      )}
      {findings.map((f) => {
        const flag = flags.get(f.ruleId);
        const key = `f:${f.ruleId}`;
        const just = props.justifications[f.ruleId];
        return (
          <div key={f.ruleId} className={`finding ${props.active === key ? 'active' : ''}`} onClick={() => props.setActive(key)}>
            <div className="head">
              <span className={`dot ${SEV[f.severity]}`} title={SEV_LABEL[f.severity]} />
              <h4>{f.title}</h4>
              {flag && flag.state !== 'open' && (
                <span className={`chip ${flag.state === 'confirmed' ? 'block' : ''}`}>{flag.state === 'confirmed' ? 'Confirmed' : 'Dismissed'}</span>
              )}
            </div>
            <div className="cite">{f.citation}</div>
            <div className="body">
              {f.spans.slice(0, 2).map((sp, i) => (
                <div className="quote" key={i}>“{sp.text}”</div>
              ))}
              {f.spans.length > 2 && <div className="small faint">and {f.spans.length - 2} more in the text</div>}
              <p>{f.explanation}</p>
              {f.missing.length > 0 && (
                <>
                  <div className="small" style={{ fontWeight: 500, color: 'var(--ink)' }}>Not found in the copy:</div>
                  <ul className="missing">
                    {f.missing.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </>
              )}
              <p className="fix">
                <span className="faint">Fix: </span>
                {f.fix}
              </p>
            </div>
            {just && (
              <div className="justification">
                <b>Submitter’s explanation:</b> {just}
              </div>
            )}
            {flag && flag.state === 'dismissed' && flag.reason && (
              <div className="disposition">
                Dismissed by {props.userName(flag.userId)}: {flag.reason}
              </div>
            )}
            {props.canAct && (
              <div className="actions" onClick={(e) => e.stopPropagation()}>
                {dismissing === f.ruleId ? (
                  <div style={{ width: '100%' }}>
                    <input
                      className="input"
                      autoFocus
                      placeholder={just ? 'e.g. Justification accepted; checked the asset' : 'Why this does not apply'}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      onKeyDown={async (e) => {
                        if (e.key === 'Enter' && reason.trim() && (await props.onFlag(f.ruleId, 'dismissed', reason))) setDismissing(null);
                      }}
                    />
                    <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                      <button
                        className="btn sm primary"
                        disabled={!reason.trim() || props.busy}
                        onClick={async () => (await props.onFlag(f.ruleId, 'dismissed', reason)) && setDismissing(null)}
                      >
                        Dismiss finding
                      </button>
                      <button className="btn sm ghost" onClick={() => setDismissing(null)}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {flag?.state !== 'confirmed' && (
                      <button className="btn sm" disabled={props.busy} onClick={() => props.onFlag(f.ruleId, 'confirmed')}>
                        Confirm
                      </button>
                    )}
                    {flag?.state !== 'dismissed' && (
                      <button
                        className="btn sm"
                        disabled={props.busy}
                        onClick={() => {
                          setReason(just ? 'Justification accepted.' : '');
                          setDismissing(f.ruleId);
                        }}
                      >
                        {just ? 'Accept explanation' : 'Dismiss'}
                      </button>
                    )}
                    {flag && flag.state !== 'open' && (
                      <button className="btn sm ghost" disabled={props.busy} onClick={() => props.onFlag(f.ruleId, 'open')}>
                        Undo
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------ comments

function Comments(props: {
  s: SubmissionDetail;
  content: string;
  active: string | null;
  setActive: (k: string | null) => void;
  canResolve: boolean;
  onResolve: (c: Comment, resolved: boolean) => void;
  userName: (id: string) => string;
  users: { id: string; initials: string; name: string }[];
}) {
  const { s, content } = props;
  const { user } = useApp();
  const open = s.comments.filter((c) => c.kind === 'required' && !c.resolvedAt).length;
  return (
    <div className="panel" data-testid="comments">
      <div className="panel-head">
        <h3>Comments</h3>
        <span className="small faint">{open ? `${open} required change${open > 1 ? 's' : ''} open` : s.comments.length ? 'All required changes resolved' : ''}</span>
      </div>
      {!s.comments.length && <div className="panel-body small muted">No comments yet. Select text in the copy to add one.</div>}
      {s.comments.map((c) => {
        const at = locate(content, c);
        const carried = c.version < s.currentVersion;
        return (
          <div
            key={c.id}
            className={`comment ${c.resolvedAt ? 'resolved' : ''}`}
            onClick={() => props.setActive(`c:${c.id}`)}
            style={props.active === `c:${c.id}` ? { background: '#fafaf6', boxShadow: 'inset 3px 0 0 var(--ink)' } : undefined}
          >
            <div className="who">
              <Avatar user={user(c.userId)} />
              <b>{props.userName(c.userId)}</b>
              <span className={`chip ${c.kind === 'required' && !c.resolvedAt ? 'block' : ''}`}>{c.kind === 'required' ? 'Required' : 'Suggestion'}</span>
              <span className="faint small" style={{ marginLeft: 'auto' }}>
                v{c.version} · {ago(c.createdAt)}
              </span>
            </div>
            {c.quote && <div className="quote">“{c.quote}”</div>}
            <div className="text">{c.body}</div>
            <div className="foot">
              {carried && !c.resolvedAt && (
                <span className={`chip ${at < 0 ? 'ok' : ''}`} title="Whether the quoted text still appears in the current version">
                  {at < 0 ? `Quoted text changed in v${s.currentVersion}` : `Quoted text still in v${s.currentVersion}`}
                </span>
              )}
              {c.resolvedAt && (
                <span className="small faint">
                  <span className="dot ok" style={{ marginRight: 6 }} />
                  Resolved by {props.userName(c.resolvedBy!)} {ago(c.resolvedAt)}
                </span>
              )}
              <span style={{ flex: 1 }} />
              {props.canResolve && c.kind === 'required' && (
                <button
                  className="btn sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    props.onResolve(c, !c.resolvedAt);
                  }}
                >
                  {c.resolvedAt ? 'Reopen' : 'Resolve'}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------ decision

const OPTIONS: { k: Decision; label: string; d: string }[] = [
  { k: 'approve', label: 'Approve', d: 'Freezes this version and issues an approval ID.' },
  { k: 'approve_conditions', label: 'Approve with conditions', d: 'Approve, with conditions printed on the approval record.' },
  { k: 'changes', label: 'Request changes', d: 'Sends it back with the required changes and confirmed findings.' },
  { k: 'reject', label: 'Reject', d: 'Closes it. Use when the concept cannot be fixed by edits.' },
];

function DecisionPanel({ s, busy, onDecide, onRisk }: { s: SubmissionDetail; busy: boolean; onDecide: (b: object) => Promise<boolean>; onRisk: (tier: string, reason: string) => void }) {
  const [d, setD] = useState<Decision | null>(null);
  const [note, setNote] = useState('');
  const [conditions, setConditions] = useState('');
  const [months, setMonths] = useState(12);
  const [riskOpen, setRiskOpen] = useState(false);
  const [tier, setTier] = useState(s.riskTier);
  const [riskReason, setRiskReason] = useState('');

  const v = s.versions[s.versions.length - 1];
  const dismissed = new Set(s.flags.filter((f) => f.version === v.number && f.state === 'dismissed').map((f) => f.ruleId));
  const confirmed = s.flags.filter((f) => f.version === v.number && f.state === 'confirmed').length;
  const openBlocking = v.findings.filter((f) => f.severity === 'blocking' && !dismissed.has(f.ruleId));
  const approving = d === 'approve' || d === 'approve_conditions';
  const gates: string[] = [];
  if (approving) {
    if (openBlocking.length) gates.push(`${openBlocking.length} blocking finding${openBlocking.length > 1 ? 's' : ''} not dismissed`);
    if (s.openRequired) gates.push(`${s.openRequired} required change${s.openRequired > 1 ? 's' : ''} open`);
    if (d === 'approve_conditions' && !conditions.trim()) gates.push('Conditions are empty');
  }
  if (d === 'changes' && !s.openRequired && !confirmed && !note.trim()) gates.push('Add a required change, confirm a finding, or write a note');
  if (d === 'reject' && !note.trim()) gates.push('Give a reason');

  return (
    <div className="panel" data-testid="decision">
      <div className="panel-head">
        <h3>Decision</h3>
        <button className="btn ghost sm" onClick={() => setRiskOpen(!riskOpen)}>
          Change risk tier
        </button>
      </div>
      <div className="panel-body decision">
        {riskOpen && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingBottom: 12, borderBottom: '1px solid var(--line)' }}>
            <div className="seg" role="group" aria-label="Risk tier">
              {(['high', 'medium', 'low'] as const).map((t) => (
                <button key={t} aria-pressed={tier === t} onClick={() => setTier(t)}>
                  {t[0].toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>
            <input className="input" placeholder="Reason (logged)" value={riskReason} onChange={(e) => setRiskReason(e.target.value)} />
            <button
              className="btn sm"
              disabled={!riskReason.trim() || tier === s.riskTier}
              onClick={() => {
                onRisk(tier, riskReason);
                setRiskOpen(false);
                setRiskReason('');
              }}
            >
              Save tier
            </button>
          </div>
        )}
        <div className="radio-row" role="radiogroup">
          {OPTIONS.map((o) => (
            <label key={o.k} className={d === o.k ? 'on' : ''}>
              <input type="radio" name="decision" aria-label={o.label} checked={d === o.k} onChange={() => setD(o.k)} />
              <span>
                {o.label}
                <span className="d" style={{ display: 'block' }}>
                  {o.d}
                </span>
              </span>
            </label>
          ))}
        </div>
        {d === 'approve_conditions' && (
          <textarea className="input" rows={2} placeholder="e.g. Run only while the rate table on the landing page matches" value={conditions} onChange={(e) => setConditions(e.target.value)} />
        )}
        {approving && (
          <label className="field">
            <span>Re-review after</span>
            <select className="input" value={months} onChange={(e) => setMonths(Number(e.target.value))}>
              {[3, 6, 12].map((m) => (
                <option key={m} value={m}>
                  {m} months
                </option>
              ))}
            </select>
          </label>
        )}
        {d && (
          <textarea
            className="input"
            rows={2}
            placeholder={d === 'reject' ? 'Reason for rejecting (required)' : 'Note to the submitter (optional)'}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        )}
        {d && gates.length > 0 && (
          <div className="gate" role="alert">
            {gates.join('. ')}.
          </div>
        )}
        {d && (
          <button
            className="btn primary"
            disabled={busy || gates.length > 0}
            onClick={async () => {
              if (await onDecide({ decision: d, note, conditions, expiresMonths: months })) setD(null);
            }}
          >
            {d === 'approve' ? 'Approve version ' + v.number : OPTIONS.find((o) => o.k === d)!.label}
          </button>
        )}
      </div>
    </div>
  );
}

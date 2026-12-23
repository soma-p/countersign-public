import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import { useApp } from '../context';
import { CHANNELS, PRODUCTS } from '../../shared/types';
import type { SubmissionDetail } from '../../shared/types';
import { RULES_BY_ID } from '../../shared/rules';
import { longDate, time } from '../format';

export default function ApprovalRecord() {
  const { id = '' } = useParams();
  const { userName } = useApp();
  const [s, setS] = useState<SubmissionDetail | null>(null);
  useEffect(() => {
    api.get(id).then(setS);
  }, [id]);
  if (!s) return <div className="page"><div className="empty faint">Loading…</div></div>;
  if (s.status !== 'approved')
    return <div className="page"><div className="empty"><h3>Not approved</h3><Link to={`/s/${s.id}`}>Open {s.ref}</Link></div></div>;

  const v = s.versions.find((x) => x.number === s.approvedVersion)!;
  const dismissed = s.flags.filter((f) => f.version === v.number && f.state === 'dismissed');

  return (
    <div className="page">
      <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', maxWidth: 760, margin: '0 auto 12px' }}>
        <Link to={`/s/${s.id}`} className="crumb">← Review history for {s.ref}</Link>
        <button className="btn sm" onClick={() => window.print()}>Print or save as PDF</button>
      </div>
      <article className="slip" data-testid="record">
        <div className="slip-head">
          <div>
            <div className="section-label">Marketing compliance approval</div>
            <h1 style={{ margin: '0 0 6px', fontSize: 20 }}>{s.title}</h1>
            <div className="muted">ClearPath Financial · {PRODUCTS[s.product]} · {CHANNELS[s.channel]}{s.partnerName ? ` · ${s.partnerName} (affiliate)` : ''}</div>
          </div>
          <div className="stamp">
            <span>Approved</span>
            <b>{s.approvalId}</b>
          </div>
        </div>
        <div style={{ padding: '24px 36px', borderBottom: '1px solid var(--line)' }}>
          <dl className="dl">
            <dt>Approved by</dt>
            <dd>{userName(s.approvedBy)}, {longDate(s.approvedAt!)} at {time(s.approvedAt!)}</dd>
            <dt>Version</dt>
            <dd>{v.number} of {s.versions.length}, submitted by {userName(v.createdBy)} on {longDate(v.createdAt)}</dd>
            <dt>Re-review by</dt>
            <dd>{longDate(s.expiresAt!)}</dd>
            <dt>Conditions</dt>
            <dd>{s.conditions || 'None'}</dd>
            {dismissed.length > 0 && (
              <>
                <dt>Findings dismissed</dt>
                <dd>
                  {dismissed.map((f) => (
                    <div key={f.ruleId}>{RULES_BY_ID[f.ruleId]?.title ?? f.ruleId}: {f.reason}</div>
                  ))}
                </dd>
              </>
            )}
            <dt>Print on the piece</dt>
            <dd className="mono">{s.approvalId}</dd>
          </dl>
        </div>
        <div style={{ padding: '24px 36px 32px' }}>
          <div className="section-label">Approved copy</div>
          <div className="doc-text" style={{ fontSize: 15 }}>{v.content}</div>
        </div>
      </article>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useApp } from '../context';
import { Avatar, Counts, Due, Empty, StatusChip } from '../components/ui';
import { CHANNELS, PRODUCTS } from '../../shared/types';
import type { SubmissionSummary } from '../../shared/types';
import { ago, shortDate } from '../format';

const ORDER = { changes_requested: 0, in_review: 1, approved: 2, rejected: 3 };

export default function Mine() {
  const { me, user } = useApp();
  const nav = useNavigate();
  const [rows, setRows] = useState<SubmissionSummary[] | null>(null);
  useEffect(() => {
    api.list('mine').then((r) => setRows(r.sort((a, b) => ORDER[a.status] - ORDER[b.status] || b.updatedAt.localeCompare(a.updatedAt))));
  }, []);
  const waiting = rows?.filter((s) => s.status === 'changes_requested').length ?? 0;
  const inReview = rows?.filter((s) => s.status === 'in_review').length ?? 0;

  return (
    <div className="page narrow">
      <div className="page-head">
        <div>
          <h1>{me.role === 'submitter' ? 'My submissions' : 'Submitted by me'}</h1>
          <div className="stats">
            <span className="block"><b>{waiting}</b> need your changes</span>
            <span><b>{inReview}</b> with compliance</span>
          </div>
        </div>
        <Link to="/new" className="btn primary">New submission</Link>
      </div>
      <div className="panel">
        {!rows ? (
          <div className="empty faint">Loading…</div>
        ) : !rows.length ? (
          <Empty title="Nothing submitted yet">
            Start with <Link to="/new">a new submission</Link>. The pre-check shows what compliance will flag before you send it.
          </Empty>
        ) : (
          <table className="table" data-testid="mine">
            <thead>
              <tr>
                <th>Status</th>
                <th>Title</th>
                <th>Product · channel</th>
                <th>Round</th>
                <th>Findings</th>
                <th>Reviewer</th>
                <th>Decision expected</th>
                <th>Updated</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} onClick={() => nav(s.status === 'changes_requested' && s.submittedBy === me.id ? `/s/${s.id}/revise` : `/s/${s.id}`)}>
                  <td><StatusChip status={s.status} /></td>
                  <td className="title-cell">
                    <span className="t">{s.title}</span>
                    <span className="mono faint ref">{s.approvalId ?? s.ref}</span>
                  </td>
                  <td className="muted nowrap">{PRODUCTS[s.product]} · {CHANNELS[s.channel]}</td>
                  <td className="mono muted">{s.currentVersion}</td>
                  <td><Counts blocking={s.blocking} warnings={s.warnings} /></td>
                  <td><Avatar user={user(s.assignee)} /></td>
                  <td>{s.status === 'in_review' ? <Due iso={s.dueAt} /> : s.status === 'changes_requested' ? <span className="small" style={{ color: 'var(--block)', fontWeight: 500 }}>Waiting on you</span> : <span className="faint small">{s.approvedAt ? shortDate(s.approvedAt) : '–'}</span>}</td>
                  <td className="faint small nowrap">{ago(s.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

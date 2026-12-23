import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useApp } from '../context';
import { Avatar, Counts, Due, Empty, Risk, StatusChip } from '../components/ui';
import { CHANNELS, PRODUCTS } from '../../shared/types';
import type { SubmissionSummary } from '../../shared/types';
import { longDate, plural, shortDate } from '../format';

type View = 'all' | 'mine' | 'unassigned' | 'waiting';

export default function Queue({ scope }: { scope: 'queue' | 'approved' }) {
  const { me, user, partners } = useApp();
  const nav = useNavigate();
  const [rows, setRows] = useState<SubmissionSummary[] | null>(null);
  const [view, setView] = useState<View>('all');
  const [product, setProduct] = useState('');
  const [channel, setChannel] = useState('');
  const [partner, setPartner] = useState('');
  const [q, setQ] = useState('');

  useEffect(() => {
    setRows(null);
    api.list(scope).then(setRows);
  }, [scope]);

  const filtered = useMemo(() => {
    if (!rows) return [];
    return rows.filter((s) => {
      if (scope === 'queue') {
        if (view === 'waiting' ? s.status !== 'changes_requested' : s.status !== 'in_review') return false;
        if (view === 'mine' && s.assignee !== me.id) return false;
        if (view === 'unassigned' && s.assignee) return false;
      }
      if (product && s.product !== product) return false;
      if (channel && s.channel !== channel) return false;
      if (partner === 'none' && s.partnerId) return false;
      if (partner && partner !== 'none' && s.partnerId !== partner) return false;
      if (q && !`${s.title} ${s.ref} ${s.approvalId ?? ''}`.toLowerCase().includes(q.toLowerCase())) return false;
      return true;
    });
  }, [rows, view, product, channel, partner, q, scope, me.id]);

  const sorted = scope === 'approved' ? [...filtered].sort((a, b) => (b.approvedAt ?? '').localeCompare(a.approvedAt ?? '')) : filtered;
  const open = rows?.filter((s) => s.status === 'in_review') ?? [];
  const overdue = open.filter((s) => Date.parse(s.dueAt) < Date.now()).length;
  const soon = open.filter((s) => Date.parse(s.dueAt) >= Date.now() && Date.parse(s.dueAt) < Date.now() + 36 * 3_600_000).length;
  const counts: Record<View, number> = {
    all: open.length,
    mine: open.filter((s) => s.assignee === me.id).length,
    unassigned: open.filter((s) => !s.assignee).length,
    waiting: rows?.filter((s) => s.status === 'changes_requested').length ?? 0,
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{scope === 'queue' ? 'Review queue' : 'Approved materials'}</h1>
          {scope === 'queue' ? (
            <div className="stats">
              <span>
                <b>{open.length}</b> in review
              </span>
              <span className="block">
                <b>{overdue}</b> overdue
              </span>
              <span className="warn">
                <b>{soon}</b> due in the next 36 hours
              </span>
              <span>
                <b>{counts.waiting}</b> waiting on submitter
              </span>
            </div>
          ) : (
            <div className="sub">Every approved piece, its approval ID and when it needs re-review.</div>
          )}
        </div>
      </div>

      <div className="panel">
        <div className="toolbar">
          {scope === 'queue' && (
            <div className="seg" role="group" aria-label="View">
              {(
                [
                  ['all', 'All in review'],
                  ['mine', 'Assigned to me'],
                  ['unassigned', 'Unassigned'],
                  ['waiting', 'Waiting on submitter'],
                ] as [View, string][]
              ).map(([k, label]) => (
                <button key={k} aria-pressed={view === k} onClick={() => setView(k)}>
                  {label} <span className="mono" style={{ opacity: 0.7 }}>{counts[k]}</span>
                </button>
              ))}
            </div>
          )}
          <select className="input" value={product} onChange={(e) => setProduct(e.target.value)} aria-label="Product">
            <option value="">All products</option>
            {Object.entries(PRODUCTS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
          <select className="input" value={channel} onChange={(e) => setChannel(e.target.value)} aria-label="Channel">
            <option value="">All channels</option>
            {Object.entries(CHANNELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
          <select className="input" value={partner} onChange={(e) => setPartner(e.target.value)} aria-label="Source">
            <option value="">All sources</option>
            <option value="none">ClearPath only</option>
            {partners.map((p) => (
              <option key={p.id} value={p.id}>{p.name} (affiliate)</option>
            ))}
          </select>
          <span style={{ flex: 1 }} />
          <input className="input" style={{ width: 220, height: 30 }} placeholder="Search title, MR- or CP- ID" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        </div>

        {!rows ? (
          <div className="empty faint">Loading…</div>
        ) : !sorted.length ? (
          <Empty title={scope === 'queue' && view === 'mine' ? 'Nothing assigned to you' : 'Nothing matches'}>
            {scope === 'queue' && view === 'mine' ? 'Pick up an unassigned item to start.' : 'Try clearing a filter.'}
          </Empty>
        ) : scope === 'queue' ? (
          <table className="table" data-testid="queue">
            <thead>
              <tr>
                <th style={{ width: 130 }}>Due</th>
                <th style={{ width: 90 }}>Risk</th>
                <th>Title</th>
                <th>Product</th>
                <th>Channel</th>
                <th>Source</th>
                <th style={{ width: 60 }}>Round</th>
                <th style={{ width: 80 }}>Findings</th>
                <th style={{ width: 60 }}>Owner</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((s) => (
                <tr key={s.id} onClick={() => nav(`/s/${s.id}`)}>
                  <td>{s.status === 'changes_requested' ? <StatusChip status={s.status} /> : <Due iso={s.dueAt} />}</td>
                  <td>
                    <Risk tier={s.riskTier} title={s.riskOverride ? `Overridden: ${s.riskOverride}` : `Score ${s.riskScore}: ${s.riskReasons.join(', ') || 'standard'}`} />
                  </td>
                  <td className="title-cell">
                    <a href={`/s/${s.id}`} onClick={(e) => e.preventDefault()} className="t" style={{ textDecoration: 'none' }}>
                      {s.title}
                    </a>
                    <span className="mono faint ref">{s.ref}</span>
                  </td>
                  <td className="muted">{PRODUCTS[s.product]}</td>
                  <td className="muted">{CHANNELS[s.channel]}</td>
                  <td className="muted">{s.partnerName ?? <span className="faint">ClearPath</span>}</td>
                  <td className="mono muted">{s.currentVersion}</td>
                  <td>
                    <Counts blocking={s.blocking} warnings={s.warnings} />
                  </td>
                  <td>
                    <Avatar user={user(s.assignee)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="table" data-testid="approved">
            <thead>
              <tr>
                <th>Approval ID</th>
                <th>Title</th>
                <th>Product</th>
                <th>Channel</th>
                <th>Source</th>
                <th>Approved</th>
                <th>By</th>
                <th>Rounds</th>
                <th>Re-review by</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((s) => (
                <tr key={s.id} onClick={() => nav(`/s/${s.id}/record`)}>
                  <td className="mono">{s.approvalId}</td>
                  <td className="title-cell"><span className="t">{s.title}</span></td>
                  <td className="muted">{PRODUCTS[s.product]}</td>
                  <td className="muted">{CHANNELS[s.channel]}</td>
                  <td className="muted">{s.partnerName ?? <span className="faint">ClearPath</span>}</td>
                  <td className="muted nowrap">{shortDate(s.approvedAt!)}</td>
                  <td><Avatar user={user(s.approvedBy)} /></td>
                  <td className="mono muted">{s.approvedVersion}</td>
                  <td className="muted nowrap" title={longDate(s.expiresAt!)}>{shortDate(s.expiresAt!)} {new Date(s.expiresAt!).getFullYear()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {rows && scope === 'queue' && (
        <p className="faint small" style={{ marginTop: 10 }}>
          Sorted by due date. Due date is the earlier of the SLA for the risk tier (high 2, medium 3, low 5 business days) and one business day before the requested launch. {plural(sorted.length, 'item')} shown.
        </p>
      )}
    </div>
  );
}

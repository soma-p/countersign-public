import { useEffect, useState } from 'react';
import { api } from '../api';
import type { Insights } from '../api';
import { SEV } from '../components/ui';
import { shortDate } from '../format';

const fmt = (n: number | null, d = 1) => (n === null ? '–' : n.toFixed(d));

export default function InsightsPage() {
  const [d, setD] = useState<Insights | null>(null);
  useEffect(() => {
    api.insights().then(setD);
  }, []);
  if (!d) return <div className="page"><div className="empty faint">Loading…</div></div>;
  const maxWeek = Math.max(1, ...d.weekly.map((w) => w.approved));
  const maxRule = Math.max(1, ...d.topFindings.map((f) => f.count));
  const maxAge = Math.max(1, ...d.aging.map((a) => a.count));

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Insights</h1>
          <div className="sub">Last {d.windowDays} days. Where review time goes, and what to fix upstream.</div>
        </div>
      </div>

      <div className="kpis" data-testid="kpis">
        <div className="kpi">
          <div className="v">{fmt(d.medianCycleDays)}<span style={{ fontSize: 14 }}> d</span></div>
          <div className="l">Median submit to approval</div>
          <div className="s">{d.approved} approved, {d.rejected} rejected</div>
        </div>
        <div className="kpi">
          <div className="v">{fmt(d.roundsPerApproval, 2)}</div>
          <div className="l">Rounds per approval</div>
          <div className="s">{d.firstPassRate === null ? '' : `${Math.round(d.firstPassRate * 100)}% approved on the first round`}</div>
        </div>
        <div className="kpi">
          <div className="v">{d.caughtAtIntake}</div>
          <div className="l">Issues fixed at intake</div>
          <div className="s">Caught by the pre-check before a reviewer saw them, across {d.submittedInWindow} submissions</div>
        </div>
        <div className="kpi">
          <div className="v">{d.open}</div>
          <div className="l">In review now</div>
          <div className="s">{d.waitingOnSubmitter} waiting on submitters</div>
        </div>
        <div className="kpi">
          <div className="v" style={{ color: d.overdue ? 'var(--block)' : undefined }}>{d.overdue}</div>
          <div className="l">Past due</div>
          <div className="s">Against tier SLA or launch date</div>
        </div>
      </div>

      <div className="grid2">
        <div className="panel">
          <div className="panel-head">
            <h3>Most frequent first-draft issues</h3>
            <span className="small faint">Train the source, not the queue</span>
          </div>
          <table className="table">
            <thead>
              <tr><th>Rule</th><th style={{ width: 170 }}>First drafts</th><th>Mostly from</th></tr>
            </thead>
            <tbody>
              {d.topFindings.map((f) => (
                <tr key={f.ruleId} style={{ cursor: 'default' }}>
                  <td><span className={`dot ${SEV[f.severity as 'blocking']}`} style={{ marginRight: 8 }} />{f.title}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <div className="hbar" style={{ flex: 1 }}><i style={{ width: `${(f.count / maxRule) * 100}%` }} /></div>
                      <span className="mono small">{f.count}</span>
                    </div>
                  </td>
                  <td className="muted">{f.topSource} <span className="faint small">({Math.round(f.topSourceShare * 100)}%)</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="panel">
            <div className="panel-head"><h3>Approvals per week</h3></div>
            <div className="panel-body">
              <div className="cols">
                {d.weekly.map((w) => (
                  <div className="c" key={w.weekEnding}>
                    <b>{w.approved}</b>
                    <i style={{ height: `${(w.approved / maxWeek) * 80}%`, minHeight: 2 }} />
                    <span>{shortDate(w.weekEnding)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="panel">
            <div className="panel-head"><h3>Queue age</h3><span className="small faint">Items in review, by time since submission</span></div>
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {d.aging.map((a) => (
                <div key={a.label} style={{ display: 'grid', gridTemplateColumns: '120px 1fr 24px', gap: 10, alignItems: 'center' }} className="small">
                  <span className="muted">{a.label}</span>
                  <div className="hbar"><i style={{ width: `${(a.count / maxAge) * 100}%` }} /></div>
                  <span className="mono" style={{ textAlign: 'right' }}>{a.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="panel" style={{ marginTop: 20 }}>
        <div className="panel-head"><h3>By source</h3><span className="small faint">Teams and affiliate partners</span></div>
        <table className="table">
          <thead>
            <tr><th>Source</th><th className="num">Submissions</th><th className="num">Blocking findings per submission</th><th className="num">Rounds per approval</th></tr>
          </thead>
          <tbody>
            {d.sources.map((s) => (
              <tr key={s.source} style={{ cursor: 'default' }}>
                <td>{s.source}</td>
                <td className="num">{s.submissions}</td>
                <td className="num">{s.blockingPerSubmission.toFixed(2)}</td>
                <td className="num">{s.roundsPerApproval === null ? '–' : s.roundsPerApproval.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

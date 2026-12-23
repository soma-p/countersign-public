import { RULES_BY_ID } from '../shared/rules';
import type { Finding } from '../shared/types';

type Row = Record<string, any>;

const DAY = 86_400_000;

function median(xs: number[]) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * Metrics for the compliance lead (docs/03, capability 7).
 * Window is the last 30 days by decision date; queue metrics are current.
 */
export async function insights(db: D1Database, now = new Date()) {
  const since = new Date(now.getTime() - 30 * DAY).toISOString();
  const [subs, firsts, teams] = await db.batch<Row>([
    db.prepare(
      `SELECT s.id, s.status, s.created_at, s.approved_at, s.approved_version, s.current_version, s.due_at, s.partner_id,
              s.submitted_by, s.updated_at, p.name AS partner_name
       FROM submissions s LEFT JOIN partners p ON p.id = s.partner_id`,
    ),
    db.prepare(
      `SELECT v.submission_id, v.findings, v.intake_caught, s.partner_id, p.name AS partner_name, u.team, s.created_at
       FROM versions v JOIN submissions s ON s.id = v.submission_id
       LEFT JOIN partners p ON p.id = s.partner_id JOIN users u ON u.id = s.submitted_by
       WHERE v.number = 1 AND s.created_at >= ?`,
    ).bind(since),
    db.prepare('SELECT id, team FROM users'),
  ]);

  const teamOf = new Map(teams.results.map((u) => [u.id, u.team]));
  const all = subs.results;
  const approved = all.filter((s) => s.status === 'approved' && s.approved_at >= since);
  const rejected = all.filter((s) => s.status === 'rejected' && s.updated_at >= since);
  const cycle = approved.map((s) => (Date.parse(s.approved_at) - Date.parse(s.created_at)) / DAY);
  const rounds = approved.map((s) => s.approved_version as number);
  const open = all.filter((s) => s.status === 'in_review');
  const waiting = all.filter((s) => s.status === 'changes_requested');
  const overdue = open.filter((s) => Date.parse(s.due_at) < now.getTime());

  // Approvals per week, oldest first, last 6 weeks.
  const weekly = Array.from({ length: 6 }, (_, i) => {
    const end = now.getTime() - (5 - i) * 7 * DAY;
    const start = end - 7 * DAY;
    const n = all.filter((s) => s.approved_at && Date.parse(s.approved_at) > start && Date.parse(s.approved_at) <= end).length;
    return { weekEnding: new Date(end).toISOString().slice(0, 10), approved: n };
  });

  // What submitters get wrong on the first version, and who.
  const byRule = new Map<string, { count: number; sources: Map<string, number> }>();
  const bySource = new Map<string, { submissions: number; blocking: number; rounds: number[] }>();
  let caughtAtIntake = 0;
  for (const v of firsts.results) {
    const caught = JSON.parse(v.intake_caught || '[]') as string[];
    caughtAtIntake += caught.length;
    const source = v.partner_name ? `${v.partner_name} (affiliate)` : v.team;
    const fs = JSON.parse(v.findings) as Finding[];
    const src = bySource.get(source) ?? { submissions: 0, blocking: 0, rounds: [] };
    src.submissions += 1;
    src.blocking += fs.filter((f) => f.severity === 'blocking').length;
    const sub = all.find((s) => s.id === v.submission_id);
    if (sub?.status === 'approved') src.rounds.push(sub.approved_version);
    bySource.set(source, src);
    // Count both what was submitted and what the pre-check caught while drafting:
    // together they are what this team gets wrong on a first draft.
    for (const ruleId of [...fs.map((f) => f.ruleId), ...caught]) {
      const r = byRule.get(ruleId) ?? { count: 0, sources: new Map() };
      r.count += 1;
      r.sources.set(source, (r.sources.get(source) ?? 0) + 1);
      byRule.set(ruleId, r);
    }
  }

  const topFindings = [...byRule.entries()]
    .map(([ruleId, r]) => {
      const [topSource, topCount] = [...r.sources.entries()].sort((a, b) => b[1] - a[1])[0];
      return {
        ruleId,
        title: RULES_BY_ID[ruleId]?.title ?? ruleId,
        severity: RULES_BY_ID[ruleId]?.severity ?? 'advisory',
        count: r.count,
        topSource,
        topSourceShare: topCount / r.count,
      };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const sources = [...bySource.entries()]
    .map(([source, s]) => ({
      source,
      submissions: s.submissions,
      blockingPerSubmission: s.blocking / s.submissions,
      roundsPerApproval: s.rounds.length ? s.rounds.reduce((a, b) => a + b, 0) / s.rounds.length : null,
    }))
    .sort((a, b) => b.blockingPerSubmission - a.blockingPerSubmission);

  const ages = open.map((s) => (now.getTime() - Date.parse(s.created_at)) / DAY);
  const aging = [
    { label: 'Under 1 day', count: ages.filter((a) => a < 1).length },
    { label: '1 to 2 days', count: ages.filter((a) => a >= 1 && a < 3).length },
    { label: '3 to 5 days', count: ages.filter((a) => a >= 3 && a < 6).length },
    { label: '6 days or more', count: ages.filter((a) => a >= 6).length },
  ];

  return {
    windowDays: 30,
    approved: approved.length,
    rejected: rejected.length,
    medianCycleDays: median(cycle),
    roundsPerApproval: rounds.length ? rounds.reduce((a, b) => a + b, 0) / rounds.length : null,
    firstPassRate: rounds.length ? rounds.filter((r) => r === 1).length / rounds.length : null,
    caughtAtIntake,
    submittedInWindow: firsts.results.length,
    open: open.length,
    waitingOnSubmitter: waiting.length,
    overdue: overdue.length,
    weekly,
    topFindings,
    sources,
    aging,
    teams: Object.fromEntries(teamOf),
  };
}

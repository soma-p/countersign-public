import { describe, expect, it } from 'vitest';
import { buildSeed } from '../../worker/seed';
import type { Finding } from '../../shared/types';

describe('demo seed', () => {
  const now = new Date('2026-12-23T18:00:00Z');
  const d = buildSeed(now);
  const versions = d.versions as any[];

  it('never submits a blocking finding without a justification', () => {
    for (const v of versions) {
      const fs = JSON.parse(v.findings) as Finding[];
      const just = JSON.parse(v.justifications) as Record<string, string>;
      const bad = fs.filter((f) => f.severity === 'blocking' && !just[f.ruleId]).map((f) => `${v.submission_id} v${v.number} ${f.ruleId}`);
      expect(bad).toEqual([]);
    }
  });

  it('only approves versions with no blocking findings left undismissed', () => {
    for (const s of d.submissions as any[]) {
      if (s.status !== 'approved') continue;
      const v = versions.find((x) => x.submission_id === s.id && x.number === s.approved_version);
      const fs = JSON.parse(v.findings) as Finding[];
      const dismissed = new Set((d.flags as any[]).filter((f) => f.submission_id === s.id && f.state === 'dismissed').map((f) => f.rule_id));
      expect(fs.filter((f) => f.severity === 'blocking' && !dismissed.has(f.ruleId))).toEqual([]);
    }
  });

  it('has unique refs and approval ids', () => {
    const refs = (d.submissions as any[]).map((s) => s.ref);
    expect(new Set(refs).size).toBe(refs.length);
    const ids = (d.submissions as any[]).map((s) => s.approval_id).filter(Boolean);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('records something caught at intake for most submissions', () => {
    const v1 = versions.filter((v) => v.number === 1);
    const caught = v1.filter((v) => JSON.parse(v.intake_caught).length > 0).length;
    expect(caught / v1.length).toBeGreaterThan(0.6);
  });
});

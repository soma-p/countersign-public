import type { Channel, Finding, Product, RiskTier } from './types';

/** See docs/adr/0006. Weights are deliberately simple so the queue can explain them. */
const PRODUCT_WEIGHT: Record<Product, number> = { mortgage: 3, card: 2, loan: 2 };
const CHANNEL_WEIGHT: Record<Channel, number> = {
  direct_mail: 2,
  sms: 2,
  video: 2,
  email: 1,
  social: 1,
  web: 1,
  search: 1,
};
const CHANNEL_REASON: Partial<Record<Channel, string>> = {
  direct_mail: 'direct mail cannot be recalled',
  sms: 'SMS cannot be recalled',
  video: 'broadcast script',
};

export const SLA_DAYS: Record<RiskTier, number> = { high: 2, medium: 3, low: 5 };

export interface RiskInput {
  product: Product;
  channel: Channel;
  affiliate: boolean;
  findings: Finding[];
}

export function scoreRisk(input: RiskInput): { tier: RiskTier; score: number; reasons: string[] } {
  const reasons: string[] = [];
  let score = PRODUCT_WEIGHT[input.product];
  if (input.product === 'mortgage') reasons.push('mortgage');
  score += CHANNEL_WEIGHT[input.channel];
  const cr = CHANNEL_REASON[input.channel];
  if (cr) reasons.push(cr);
  if (input.affiliate) {
    score += 2;
    reasons.push('affiliate-produced');
  }
  const blockers = input.findings.filter((f) => f.severity === 'blocking').length;
  if (blockers) {
    score += Math.min(blockers, 3);
    reasons.push(`${blockers} blocking finding${blockers > 1 ? 's' : ''} justified at intake`);
  }
  const tier: RiskTier = score >= 6 ? 'high' : score >= 4 ? 'medium' : 'low';
  return { tier, score, reasons };
}

/** Add business days (Mon to Fri). Holidays are not modelled. */
export function addBusinessDays(from: Date, days: number): Date {
  const d = new Date(from);
  let left = days;
  const step = days >= 0 ? 1 : -1;
  while (left !== 0) {
    d.setUTCDate(d.getUTCDate() + step);
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) left -= step;
  }
  return d;
}

/** Earlier of (submitted + SLA) and (launch date - 1 business day), never before submission. */
export function dueDate(submittedAt: Date, tier: RiskTier, launchDate: string): Date {
  const bySla = addBusinessDays(submittedAt, SLA_DAYS[tier]);
  const launch = new Date(launchDate + 'T17:00:00Z');
  const byLaunch = addBusinessDays(launch, -1);
  const due = new Date(byLaunch < bySla ? byLaunch : bySla);
  // Reviews are due at close of business, 5 p.m. Eastern (22:00 UTC; DST is ignored).
  due.setUTCHours(22, 0, 0, 0);
  return due < submittedAt ? submittedAt : due;
}

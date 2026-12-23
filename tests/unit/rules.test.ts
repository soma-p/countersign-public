import { describe, expect, it } from 'vitest';
import { check } from '../../shared/rules';
import { addBusinessDays, dueDate, scoreRisk } from '../../shared/risk';
import type { Channel, Product } from '../../shared/types';

const ids = (content: string, product: Product = 'loan', channel: Channel = 'web', affiliate = false) =>
  check({ content, product, channel, affiliate }).map((f) => f.ruleId);

const OK_TAIL = ' Subject to credit approval.';

describe('approval claims', () => {
  it('flags guaranteed approval and its variants', () => {
    expect(ids('Guaranteed approval for everyone.')).toContain('UDAAP-GUARANTEE');
    expect(ids('Approval is guaranteed!')).toContain('UDAAP-GUARANTEE');
    expect(ids('We guarantee you will be approved')).toContain('UDAAP-GUARANTEE');
  });
  it('does not flag a rate-lock guarantee', () => {
    expect(ids('We guarantee your rate for 30 days.' + OK_TAIL)).not.toContain('UDAAP-GUARANTEE');
  });
  it('flags no credit check but not soft-pull language', () => {
    expect(ids('No credit check required!')).toContain('UDAAP-NO-CREDIT-CHECK');
    expect(ids('Checking your rate uses a soft inquiry.')).not.toContain('UDAAP-NO-CREDIT-CHECK');
  });
  it('requires the hard inquiry caveat with a credit score claim', () => {
    expect(ids("Checking your rate won't affect your credit score.")).toContain('UDAAP-SOFT-PULL');
    expect(
      ids("Checking your rate won't affect your credit score. A hard inquiry happens if you accept your loan."),
    ).not.toContain('UDAAP-SOFT-PULL');
  });
  it('flags bad credit OK', () => {
    expect(ids('Bad credit OK! Apply today.')).toContain('UDAAP-BAD-CREDIT');
    expect(ids('All credit types welcome!')).toContain('UDAAP-BAD-CREDIT');
    // The recommended fix wording must not trip the rule it fixes.
    expect(ids('All credit types are welcome to check their rate.')).not.toContain('UDAAP-BAD-CREDIT');
  });
});

describe('Reg Z closed-end', () => {
  it('flags a rate that is not an APR', () => {
    expect(ids('Rates as low as 7.99%.' + OK_TAIL)).toContain('REGZ-RATE-AS-APR');
    expect(ids('Rates as low as 7.99% APR.' + OK_TAIL)).not.toContain('REGZ-RATE-AS-APR');
  });
  it('treats a payment amount as a trigger term', () => {
    expect(ids('Payments as low as $289/mo.' + OK_TAIL)).toContain('REGZ-PAYMENT-TRIGGER');
    const f = check({ content: 'Only $289 per month with a 9.99% APR.', product: 'loan', channel: 'web', affiliate: false });
    const pay = f.find((x) => x.ruleId === 'REGZ-PAYMENT-TRIGGER');
    expect(pay?.missing).toEqual(['Repayment terms (length of loan or number of payments)']);
    expect(
      ids('A $10,000 loan over 36 months at 11.99% APR has 36 monthly payments of $332.' + OK_TAIL),
    ).not.toContain('REGZ-PAYMENT-TRIGGER');
  });
  it('treats repayment period as a trigger term', () => {
    expect(ids('Repay over 60 months.' + OK_TAIL)).toContain('REGZ-TERM-TRIGGER');
    expect(ids('Repay over 60 months. APRs from 8.99% to 35.99%.' + OK_TAIL)).not.toContain('REGZ-TERM-TRIGGER');
  });
  it('does not apply loan rules to cards', () => {
    expect(ids('Rates as low as 7.99%.', 'card')).not.toContain('REGZ-RATE-AS-APR');
  });
  it('flags a down payment on mortgage only', () => {
    expect(ids('Buy with 3% down.', 'mortgage')).toContain('REGZ-DOWN-PAYMENT');
    expect(ids('Buy with 3% down.', 'loan')).not.toContain('REGZ-DOWN-PAYMENT');
  });
});

describe('Reg Z open-end', () => {
  it('flags "no annual fee" without the APR', () => {
    expect(ids('No annual fee. Earn rewards.', 'card')).toContain('REGZ-CARD-TRIGGER');
    expect(ids('No annual fee. 19.24% to 29.24% variable APR. This APR will vary with the market based on the Prime Rate.', 'card')).not.toContain(
      'REGZ-CARD-TRIGGER',
    );
  });
  it('checks promotional rates', () => {
    const bad = check({ content: '0% APR for 15 months on balance transfers!', product: 'card', channel: 'web', affiliate: false });
    const intro = bad.find((f) => f.ruleId === 'REGZ-CARD-INTRO');
    expect(intro?.missing).toContain('The word "intro" or "introductory" next to the rate');
    expect(intro?.missing).toContain('The rate that applies after (go-to rate)');
    expect(
      ids('0% intro APR for 15 months on balance transfers, then 19.24% to 29.24% variable APR.', 'card'),
    ).not.toContain('REGZ-CARD-INTRO');
  });
});

describe('mortgage', () => {
  it('blocks pre-approved on prequal and requires NMLS and Equal Housing', () => {
    const r = ids('Get pre-approved today!', 'mortgage');
    expect(r).toEqual(expect.arrayContaining(['MTG-PREAPPROVAL', 'MTG-NMLS', 'MTG-EQUAL-HOUSING']));
    const ok = ids(
      'Prequalify in minutes. Prequalification is not a commitment to lend. ClearPath Financial, NMLS ID 2045173. Equal Housing Opportunity. Subject to credit approval.',
      'mortgage',
    );
    expect(ok).toEqual([]);
  });
  it('downgrades Equal Housing on SMS to a warning', () => {
    const f = check({ content: 'Prequalify today. Reply STOP to opt out.', product: 'mortgage', channel: 'sms', affiliate: false });
    expect(f.find((x) => x.ruleId === 'MTG-EQUAL-HOUSING')?.severity).toBe('warning');
  });
});

describe('channels and affiliates', () => {
  it('requires CAN-SPAM elements on email only', () => {
    expect(ids('Hello.', 'loan', 'email')).toEqual(expect.arrayContaining(['CANSPAM-UNSUBSCRIBE', 'CANSPAM-ADDRESS']));
    expect(ids('Hello.' + OK_TAIL, 'loan', 'web')).toEqual([]);
    expect(
      ids('Hello. Unsubscribe here. ClearPath Financial, 450 Market Street, Suite 900, San Francisco, CA 94105.' + OK_TAIL, 'loan', 'email'),
    ).toEqual([]);
  });
  it('requires STOP on SMS', () => {
    expect(ids('Check your rate: cp.co/x', 'loan', 'sms')).toContain('TCPA-STOP');
    expect(ids('Check your rate: cp.co/x Reply STOP to opt out. Msg & data rates may apply.', 'loan', 'sms')).toEqual([]);
  });
  it('requires the lender name on affiliate copy only', () => {
    expect(ids('Great loans here.' + OK_TAIL, 'loan', 'web', true)).toContain('AFFILIATE-LENDER-ID');
    expect(ids('Great loans here.' + OK_TAIL, 'loan', 'web', false)).not.toContain('AFFILIATE-LENDER-ID');
  });
  it('suppresses urgency when an end date is given', () => {
    expect(ids('Limited time offer.' + OK_TAIL)).toContain('UDAAP-URGENCY');
    expect(ids('Limited time offer, ends March 31, 2027.' + OK_TAIL)).not.toContain('UDAAP-URGENCY');
  });
});

describe('risk and due dates', () => {
  it('tiers an affiliate mortgage page as high', () => {
    expect(scoreRisk({ product: 'mortgage', channel: 'web', affiliate: true, findings: [] }).tier).toBe('high');
    expect(scoreRisk({ product: 'loan', channel: 'web', affiliate: false, findings: [] }).tier).toBe('low');
    expect(scoreRisk({ product: 'card', channel: 'direct_mail', affiliate: false, findings: [] }).tier).toBe('medium');
  });
  it('skips weekends', () => {
    const fri = new Date('2026-12-18T15:00:00Z');
    expect(addBusinessDays(fri, 1).toISOString().slice(0, 10)).toBe('2026-12-21');
  });
  it('caps the due date by the launch date', () => {
    const mon = new Date('2026-12-21T15:00:00Z');
    expect(dueDate(mon, 'low', '2026-12-23').toISOString()).toBe('2026-12-22T22:00:00.000Z');
  });
});

import { check } from '../shared/rules';
import { dueDate, scoreRisk } from '../shared/risk';
import type { Channel, Product } from '../shared/types';

/**
 * Demo data, generated relative to "now" so the queue always looks current.
 * Everything is fictional. The generator produces plain rows and one SQL script,
 * because D1 limits the number of queries per request and one exec() call is one query.
 */

export const USERS = [
  { id: 'u_dana', name: 'Dana Okafor', role: 'submitter', team: 'Growth marketing', initials: 'DO' },
  { id: 'u_jordan', name: 'Jordan Lee', role: 'submitter', team: 'Lifecycle marketing', initials: 'JL' },
  { id: 'u_sam', name: 'Sam Whitfield', role: 'submitter', team: 'Partner marketing', initials: 'SW' },
  { id: 'u_priya', name: 'Priya Raman', role: 'reviewer', team: 'Marketing compliance', initials: 'PR' },
  { id: 'u_marcus', name: 'Marcus Bell', role: 'reviewer', team: 'Marketing compliance', initials: 'MB' },
  { id: 'u_elena', name: 'Elena Torres', role: 'lead', team: 'Marketing compliance', initials: 'ET' },
] as const;

export const PARTNERS = [
  { id: 'p_ratescout', name: 'RateScout' },
  { id: 'p_nestfinder', name: 'NestFinder' },
  { id: 'p_cardwise', name: 'CardWise' },
  { id: 'p_lendbridge', name: 'LendBridge Media' },
];

const ADDRESS = 'ClearPath Financial, 450 Market Street, Suite 900, San Francisco, CA 94105';

export const DISCLOSURES = [
  {
    id: 'subject-to-approval',
    title: 'Subject to credit approval',
    products: ['card', 'loan', 'mortgage'],
    channels: ['web', 'email', 'direct_mail', 'video', 'social'],
    body: 'All offers are subject to credit approval. Not all applicants will qualify, and rates and terms depend on your credit profile.',
  },
  {
    id: 'soft-pull',
    title: 'Soft inquiry and hard inquiry',
    products: ['card', 'loan', 'mortgage'],
    channels: ['web', 'email', 'sms', 'direct_mail', 'social', 'video'],
    body: 'Checking your rate uses a soft credit inquiry, which does not affect your credit score. If you accept an offer, we will make a hard credit inquiry, which may affect your credit score.',
  },
  {
    id: 'loan-representative-example',
    title: 'Personal loan APR range and representative example',
    products: ['loan'],
    channels: ['web', 'email', 'direct_mail', 'social', 'video'],
    body: 'Personal loan APRs range from 8.99% to 35.99%, with terms from 24 to 60 months. Example: a $10,000 loan with a 36-month term and an 11.99% APR has 36 monthly payments of $332.10. APRs include an origination fee of 0% to 6% of the loan amount. Your APR is based on your credit and may be higher than the example.',
  },
  {
    id: 'mortgage-rate-assumptions',
    title: 'Mortgage rate example and assumptions',
    products: ['mortgage'],
    channels: ['web', 'email', 'direct_mail'],
    body: 'Example: a 30-year fixed-rate purchase loan of $320,000 with 10% down at a 6.375% interest rate has an APR of 6.512% and 360 monthly payments of $1,996.39. Payment does not include taxes and insurance, so the actual payment will be higher. Rates are as of the publication date and subject to change.',
  },
  {
    id: 'mortgage-prequal',
    title: 'Prequalification is not a commitment to lend',
    products: ['mortgage'],
    channels: ['web', 'email', 'sms', 'search', 'social', 'direct_mail', 'video'],
    body: 'Prequalification is based on information you provide and is not a commitment to lend. Final approval is subject to credit review, verification of income and assets, and an acceptable appraisal.',
  },
  {
    id: 'mortgage-nmls',
    title: 'NMLS ID and Equal Housing Opportunity',
    products: ['mortgage'],
    channels: ['web', 'email', 'sms', 'search', 'social', 'direct_mail', 'video'],
    body: 'ClearPath Financial, Inc. NMLS ID 2045173 (nmlsconsumeraccess.org). Equal Housing Opportunity.',
  },
  {
    id: 'card-pricing',
    title: 'Card pricing: intro APR, go-to APR, fees',
    products: ['card'],
    channels: ['web', 'email', 'direct_mail', 'social', 'video'],
    body: '0% intro APR for 15 months on balance transfers made within 60 days of account opening, then 19.24% to 29.24% variable APR. This APR will vary with the market based on the Prime Rate. Balance transfer fee: 3% of each transfer ($5 minimum). Annual fee: $0.',
  },
  {
    id: 'prescreen-notice',
    title: 'Prescreen and opt-out notice (FCRA)',
    products: ['card', 'loan'],
    channels: ['direct_mail', 'email'],
    body: 'PRESCREEN & OPT-OUT NOTICE: This "prescreened" offer of credit is based on information in your credit report indicating that you meet certain criteria. This offer is not guaranteed if you do not meet our criteria. If you do not want to receive prescreened offers of credit from this and other companies, call the consumer reporting agencies toll-free at 1-888-5-OPT-OUT (1-888-567-8688), or visit www.optoutprescreen.com.',
  },
  {
    id: 'email-footer',
    title: 'Email footer (CAN-SPAM)',
    products: ['card', 'loan', 'mortgage'],
    channels: ['email'],
    body: `You are receiving this email because you signed up at clearpath.com. Unsubscribe or manage email preferences. ${ADDRESS}.`,
  },
  {
    id: 'sms-footer',
    title: 'SMS footer (TCPA / CTIA)',
    products: ['card', 'loan', 'mortgage'],
    channels: ['sms'],
    body: 'Reply STOP to opt out, HELP for help. Msg & data rates may apply. Msg frequency varies.',
  },
];

interface Template {
  title: string;
  product: Product;
  channel: Channel;
  partnerId: string | null;
  submitter: string;
  /** What the submitter first typed; the rules that fired here and not in v1 count as caught at intake. */
  draft: string;
  v1: string;
  justifications?: Record<string, string>;
  /** Reviewer's required change on v1, anchored to `quote`. Absent means v1 is approvable. */
  ask?: { quote: string; body: string };
  v2?: string;
  conditions?: string;
}

const T: Record<string, Template> = {
  consolidation: {
    title: 'Debt consolidation landing page',
    product: 'loan',
    channel: 'web',
    partnerId: null,
    submitter: 'u_dana',
    draft:
      "Consolidate your credit card debt with one simple loan. Rates as low as 8.99%. Payments as low as $289/mo. Checking your rate won't affect your credit score. Bad credit OK!",
    v1: "Consolidate your credit card debt with one simple loan.\n\nAPRs from 8.99% to 35.99%. Checking your rate won't affect your credit score. Get your money as soon as the next business day.\n\nAll offers are subject to credit approval.",
    ask: {
      quote: 'as soon as the next business day',
      body: 'Next-day funding only applies to loans approved before 5 p.m. ET on a business day. State the condition next to the claim.',
    },
    v2: "Consolidate your credit card debt with one simple loan.\n\nAPRs from 8.99% to 35.99%. Checking your rate won't affect your credit score. If approved before 5 p.m. ET on a business day, get your money as soon as the next business day.\n\nChecking your rate uses a soft credit inquiry, which does not affect your credit score. If you accept an offer, we will make a hard credit inquiry, which may affect your credit score. All offers are subject to credit approval.",
  },
  btEmail: {
    title: 'Balance transfer email, January',
    product: 'card',
    channel: 'email',
    partnerId: null,
    submitter: 'u_jordan',
    draft: 'Subject: Pay down debt faster\n\n0% APR for 15 months on balance transfers! No annual fee. Apply now.',
    v1: `Subject: Pay down debt faster\n\nMove your balances and pay 0% intro APR for 15 months on balance transfers, then 19.24% to 29.24% variable APR. No annual fee. Balance transfer fee: 3% of each transfer ($5 minimum).\n\nSee your offer at clearpath.com/transfer.\n\nUnsubscribe | ${ADDRESS}`,
    ask: {
      quote: 'Pay down debt faster',
      body: 'The card does not pay down debt; it moves it. Suggest "Move your balance to 0% intro APR for 15 months."',
    },
    v2: `Subject: Move your balance to 0% intro APR for 15 months\n\nMove your balances and pay 0% intro APR for 15 months on balance transfers, then 19.24% to 29.24% variable APR. This APR will vary with the market based on the Prime Rate. No annual fee. Balance transfer fee: 3% of each transfer ($5 minimum). Subject to credit approval.\n\nSee your offer at clearpath.com/transfer.\n\nUnsubscribe | ${ADDRESS}`,
  },
  firstHome: {
    title: 'First-time buyer guide',
    product: 'mortgage',
    channel: 'web',
    partnerId: 'p_nestfinder',
    submitter: 'u_sam',
    draft: 'Get pre-approved for your first home in minutes with ClearPath. Buy with just 3% down. Lowest rates guaranteed.',
    v1: 'Prequalify for your first home in minutes with ClearPath Financial. Prequalification is not a commitment to lend.\n\nBuy with as little as 3% down. Example: a 30-year fixed-rate loan of $320,000 at a 6.375% interest rate has an APR of 6.512% and 360 monthly payments of $1,996.39, not including taxes and insurance.\n\nClearPath Financial, Inc. NMLS ID 2045173. Equal Housing Opportunity.',
    ask: {
      quote: 'Example: a 30-year fixed-rate loan',
      body: 'Rate examples need an "as of" date and a note that rates can change. Also add that the actual payment will be higher once taxes and insurance are included.',
    },
    v2: 'Prequalify for your first home in minutes with ClearPath Financial. Prequalification is not a commitment to lend.\n\nBuy with as little as 3% down. Example: a 30-year fixed-rate loan of $320,000 at a 6.375% interest rate has an APR of 6.512% and 360 monthly payments of $1,996.39. Payment does not include taxes and insurance, so the actual payment will be higher. Rates as of the publication date and subject to change. Subject to credit approval.\n\nClearPath Financial, Inc. NMLS ID 2045173. Equal Housing Opportunity.',
  },
  sms: {
    title: 'Personal loan rate check SMS',
    product: 'loan',
    channel: 'sms',
    partnerId: null,
    submitter: 'u_jordan',
    draft: 'ClearPath: Need cash fast? Get approved in minutes, no credit check! cp.co/go',
    v1: 'ClearPath: Check your personal loan rate in minutes. Checking will not affect your credit score; a hard inquiry happens only if you accept a loan. cp.co/go Reply STOP to opt out.',
    v2: 'ClearPath: Check your personal loan rate in minutes. Checking will not affect your credit score; a hard inquiry happens only if you accept a loan. cp.co/go Reply STOP to opt out. Msg & data rates may apply.',
    ask: { quote: 'Reply STOP to opt out.', body: 'Add "Msg & data rates may apply." Carriers have been filtering our sends without it.' },
  },
  rewardsMail: {
    title: 'Rewards card prescreened mailer',
    product: 'card',
    channel: 'direct_mail',
    partnerId: null,
    submitter: 'u_dana',
    draft: "You're pre-approved for the ClearPath Rewards Card! Earn 2% cash back. No annual fee.",
    v1: "You've been selected for the ClearPath Rewards Card.\n\nEarn 2% cash back on every purchase. No annual fee. Purchase APR: 21.24% to 29.24% variable APR, based on your creditworthiness. This APR will vary with the market based on the Prime Rate. Annual fee: $0.\n\nPRESCREEN & OPT-OUT NOTICE: This \"prescreened\" offer of credit is based on information in your credit report indicating that you meet certain criteria. This offer is not guaranteed if you do not meet our criteria. If you do not want to receive prescreened offers of credit from this and other companies, call the consumer reporting agencies toll-free at 1-888-5-OPT-OUT (1-888-567-8688), or visit www.optoutprescreen.com.",
    ask: {
      quote: 'on every purchase',
      body: 'Balance transfers, cash advances and fees do not earn rewards. Change to "on eligible purchases" and reference the rewards terms.',
    },
    v2: "You've been selected for the ClearPath Rewards Card.\n\nEarn 2% cash back on eligible purchases (see rewards terms). No annual fee. Purchase APR: 21.24% to 29.24% variable APR, based on your creditworthiness. This APR will vary with the market based on the Prime Rate. Annual fee: $0. Subject to credit approval.\n\nPRESCREEN & OPT-OUT NOTICE: This \"prescreened\" offer of credit is based on information in your credit report indicating that you meet certain criteria. This offer is not guaranteed if you do not meet our criteria. If you do not want to receive prescreened offers of credit from this and other companies, call the consumer reporting agencies toll-free at 1-888-5-OPT-OUT (1-888-567-8688), or visit www.optoutprescreen.com.",
  },
  rateScout: {
    title: 'RateScout comparison listing',
    product: 'loan',
    channel: 'web',
    partnerId: 'p_ratescout',
    submitter: 'u_sam',
    draft: 'Loans for every credit score! Lowest rates online. ClearPath personal loans: 5.99% interest.',
    v1: 'Personal loans from ClearPath Financial, compared on RateScout.\n\nAPRs from 8.99% to 35.99%. All credit types are welcome to check their rate. Subject to credit approval.',
    ask: {
      quote: 'compared on RateScout',
      body: 'RateScout is paid per funded loan. Disclose the compensation near the listing so the comparison is not misleading (CFPB Circular 2024-01).',
    },
    v2: 'Personal loans from ClearPath Financial, compared on RateScout. RateScout receives compensation from ClearPath when you take out a loan.\n\nAPRs from 8.99% to 35.99%. All credit types are welcome to check their rate. Subject to credit approval.',
  },
  refiEmail: {
    title: 'Refinance rate update email',
    product: 'mortgage',
    channel: 'email',
    partnerId: null,
    submitter: 'u_jordan',
    draft: 'Rates just dropped! Refinance now and save $400 a month. Act now.',
    v1: `Rates moved this week. See what a refinance could save you.\n\nExample: a 30-year fixed-rate refinance of $300,000 at a 6.250% interest rate has an APR of 6.402% and 360 monthly payments of $1,847.15, not including taxes and insurance. Prequalification is not a commitment to lend.\n\nClearPath Financial, Inc. NMLS ID 2045173. Equal Housing Opportunity.\n\nUnsubscribe | ${ADDRESS}`,
    ask: {
      quote: 'See what a refinance could save you.',
      body: 'Add that refinancing may increase total finance charges over the life of the loan. Savings depend on the existing loan.',
    },
    v2: `Rates moved this week. See what a refinance could save you. Refinancing may increase the total finance charges you pay over the life of the loan.\n\nExample: a 30-year fixed-rate refinance of $300,000 at a 6.250% interest rate has an APR of 6.402% and 360 monthly payments of $1,847.15, not including taxes and insurance. Prequalification is not a commitment to lend. Subject to credit approval.\n\nClearPath Financial, Inc. NMLS ID 2045173. Equal Housing Opportunity.\n\nUnsubscribe | ${ADDRESS}`,
  },
  search: {
    title: 'Paid search: personal loan brand terms',
    product: 'loan',
    channel: 'search',
    partnerId: null,
    submitter: 'u_dana',
    draft: 'ClearPath Personal Loans | Lowest Rates Online | Approved in Minutes',
    v1: 'ClearPath Personal Loans | APRs 8.99% to 35.99% | Check Your Rate in Minutes\nLoans from $2,000 to $50,000. Checking your rate does not affect your credit score; a hard inquiry happens if you accept.',
  },
  socialExplainer: {
    title: 'Paid social: "What APR means" explainer',
    product: 'loan',
    channel: 'social',
    partnerId: 'p_lendbridge',
    submitter: 'u_sam',
    draft: 'Gen Z, stop paying 25% on your cards! A ClearPath loan could save you $1,200 in interest.',
    v1: 'APR is the yearly cost of borrowing, including fees. ClearPath Financial personal loans have APRs from 8.99% to 35.99%, with terms from 24 to 60 months. Subject to credit approval.',
  },
};

interface Scenario {
  t: keyof typeof T;
  /** Days before now that v1 was submitted. */
  ago: number;
  launchIn: number;
  reviewer?: string;
  /** How far the scenario has progressed. */
  stage: 'queued' | 'reviewing' | 'changes' | 'resubmitted' | 'approved' | 'approved_r1' | 'rejected';
  title?: string;
}

const HISTORY: Scenario[] = [];
const keys = Object.keys(T) as (keyof typeof T)[];
for (let i = 0; i < 34; i++) {
  const t = keys[i % keys.length];
  const tpl = T[t];
  const stage: Scenario['stage'] = i === 9 || i === 23 ? 'rejected' : tpl.ask ? (i % 3 === 0 ? 'approved_r1' : 'approved') : 'approved_r1';
  HISTORY.push({
    t,
    ago: 4 + ((i * 37) % 38),
    launchIn: 0,
    reviewer: i % 2 ? 'u_priya' : 'u_marcus',
    stage,
    title: `${tpl.title} (${['A', 'B', 'C', 'D', 'E'][Math.floor(i / keys.length)]} test)`,
  });
}

const CURRENT: Scenario[] = [
  { t: 'firstHome', ago: 7, launchIn: 1, reviewer: 'u_priya', stage: 'resubmitted', title: 'Spring first-time buyer guide' },
  { t: 'rewardsMail', ago: 1.2, launchIn: 4, stage: 'queued', title: 'Rewards card prescreened mailer, wave 2' },
  { t: 'btEmail', ago: 0.9, launchIn: 6, reviewer: 'u_marcus', stage: 'reviewing', title: 'Balance transfer email, February' },
  { t: 'consolidation', ago: 0.3, launchIn: 9, stage: 'queued', title: 'Debt consolidation landing page v3 (new hero)' },
  { t: 'rateScout', ago: 2.1, launchIn: 3, reviewer: 'u_priya', stage: 'reviewing', title: 'RateScout comparison listing, Q1 refresh' },
  { t: 'search', ago: 0.15, launchIn: 12, stage: 'queued', title: 'Paid search: personal loan brand terms, Q1' },
  { t: 'socialExplainer', ago: 0.6, launchIn: 8, stage: 'queued', title: 'Paid social: "What APR means" explainer' },
  { t: 'sms', ago: 3.2, launchIn: 5, reviewer: 'u_marcus', stage: 'changes', title: 'Personal loan rate check SMS, January' },
  { t: 'refiEmail', ago: 2.6, launchIn: 7, reviewer: 'u_priya', stage: 'changes', title: 'Refinance rate update email, week 2' },
];

// Extra hand-written current items that show specific behaviour.
const SPECIAL: Template[] = [
  {
    title: 'CardWise rewards card review module',
    product: 'card',
    channel: 'web',
    partnerId: 'p_cardwise',
    submitter: 'u_sam',
    draft: 'The ClearPath Rewards Card: no annual fee and 2% cash back. Best rates on the market.',
    v1: 'Our pick for flat-rate cash back: the ClearPath Rewards Card from ClearPath Financial. No annual fee and 2% cash back on eligible purchases. See rates and fees.',
    justifications: {
      'REGZ-CARD-TRIGGER':
        'CardWise renders the full pricing table (purchase APR, variable rate statement, annual fee) directly under this module on the live page. Screenshot in the asset link.',
    },
  },
  {
    title: 'Holiday bills TikTok script',
    product: 'loan',
    channel: 'video',
    partnerId: null,
    submitter: 'u_dana',
    draft: 'Gen Z, holiday bills got you down? Get approved in minutes. No credit check.',
    v1: 'Voiceover: Holiday bills stacking up? Millennials and Gen Z are checking their rate with ClearPath in about two minutes.\nOn screen: APRs from 8.99% to 35.99%. Checking your rate does not affect your credit score. Subject to credit approval.',
  },
];

// ---------------------------------------------------------------- generator

const DAY = 86_400_000;
type R = Record<string, unknown>;

export function buildSeed(now = new Date()) {
  const submissions: R[] = [];
  const versions: R[] = [];
  const comments: R[] = [];
  const flags: R[] = [];
  const events: R[] = [];
  let ref = 1001;
  let approvalSeq = 101;
  let cid = 1;

  const at = (daysAgo: number) => new Date(now.getTime() - daysAgo * DAY);
  const ev = (sid: string, type: string, user: string, payload: object, when: Date) =>
    events.push({ submission_id: sid, type, user_id: user, payload: JSON.stringify(payload), created_at: when.toISOString() });

  function run(tpl: Template, sc: Omit<Scenario, 't'>) {
    const id = `sub_${String(ref).padStart(5, '0')}`;
    const affiliate = !!tpl.partnerId;
    const input = { product: tpl.product, channel: tpl.channel, affiliate };
    const draftIds = new Set(check({ ...input, content: tpl.draft }).map((f) => f.ruleId));
    const f1 = check({ ...input, content: tpl.v1 });
    const caught = [...draftIds].filter((r) => !f1.some((f) => f.ruleId === r));
    const risk = scoreRisk({ ...input, findings: f1 });
    const t1 = at(sc.ago);
    const launch = new Date(now.getTime() + sc.launchIn * DAY).toISOString().slice(0, 10);
    const launchDate = sc.launchIn ? launch : new Date(t1.getTime() + 10 * DAY).toISOString().slice(0, 10);
    const s: R = {
      id,
      ref: `MR-${ref++}`,
      title: sc.title ?? tpl.title,
      product: tpl.product,
      channel: tpl.channel,
      partner_id: tpl.partnerId,
      launch_date: launchDate,
      asset_url: tpl.justifications ? 'https://drive.example.com/clearpath/partner-screens/cardwise-module.png' : '',
      status: 'in_review',
      risk_tier: risk.tier,
      risk_score: risk.score,
      risk_reasons: JSON.stringify(risk.reasons),
      risk_override: null,
      due_at: dueDate(t1, risk.tier, launchDate).toISOString(),
      submitted_by: tpl.submitter,
      assignee: sc.reviewer ?? null,
      current_version: 1,
      created_at: t1.toISOString(),
      updated_at: t1.toISOString(),
      approval_id: null,
      approved_version: null,
      approved_at: null,
      approved_by: null,
      expires_at: null,
      conditions: '',
    };
    submissions.push(s);
    versions.push({
      submission_id: id,
      number: 1,
      content: tpl.v1,
      findings: JSON.stringify(f1),
      justifications: JSON.stringify(tpl.justifications ?? {}),
      intake_caught: JSON.stringify(caught),
      note: '',
      created_at: t1.toISOString(),
      created_by: tpl.submitter,
    });
    ev(id, 'submitted', tpl.submitter, { version: 1, findings: f1.length, tier: risk.tier, caughtAtIntake: caught.length }, t1);
    const reviewer = sc.reviewer ?? 'u_priya';
    if (sc.stage === 'queued') return;

    const tAssign = new Date(t1.getTime() + 0.08 * DAY);
    ev(id, 'assigned', reviewer, { from: null, to: reviewer }, tAssign);

    // Reviewer confirms advisory/warning findings it agrees with.
    const tReview = new Date(t1.getTime() + Math.min(sc.ago * 0.35, 1.4) * DAY);
    for (const f of f1.filter((x) => x.severity !== 'advisory').slice(0, 2)) {
      if (sc.stage === 'reviewing' && tpl.justifications?.[f.ruleId]) continue;
      flags.push({
        submission_id: id,
        version: 1,
        rule_id: f.ruleId,
        state: f.severity === 'blocking' ? 'dismissed' : 'confirmed',
        reason: f.severity === 'blocking' ? 'Justification accepted; checked the asset.' : '',
        user_id: reviewer,
        updated_at: tReview.toISOString(),
      });
      ev(id, f.severity === 'blocking' ? 'finding_dismissed' : 'finding_confirmed', reviewer, { ruleId: f.ruleId, version: 1 }, tReview);
    }

    const approve = (version: number, when: Date) => {
      const exp = new Date(when);
      exp.setUTCMonth(exp.getUTCMonth() + 12);
      const approvalId = `CP-${String(when.getUTCFullYear()).slice(2)}-${String(approvalSeq++).padStart(4, '0')}`;
      Object.assign(s, {
        status: 'approved',
        approval_id: approvalId,
        approved_version: version,
        approved_at: when.toISOString(),
        approved_by: reviewer,
        expires_at: exp.toISOString(),
        updated_at: when.toISOString(),
      });
      ev(id, 'approved', reviewer, { version, approvalId, months: 12 }, when);
    };

    if (sc.stage === 'approved_r1' || (sc.stage === 'approved' && !tpl.ask)) {
      approve(1, tReview);
      return;
    }
    if (sc.stage === 'rejected') {
      Object.assign(s, { status: 'rejected', updated_at: tReview.toISOString() });
      ev(id, 'rejected', reviewer, { version: 1, note: 'Campaign concept relies on a savings claim we cannot substantiate. Discussed with Dana; a new brief is coming.' }, tReview);
      return;
    }

    // Reviewer raises the required change.
    if (tpl.ask) {
      const c = {
        id: `cm_${String(cid++).padStart(5, '0')}`,
        submission_id: id,
        version: 1,
        quote: tpl.ask.quote,
        offset: Math.max(0, tpl.v1.indexOf(tpl.ask.quote)),
        body: tpl.ask.body,
        kind: 'required',
        user_id: reviewer,
        created_at: tReview.toISOString(),
        resolved_at: null as string | null,
        resolved_by: null as string | null,
      };
      comments.push(c);
      ev(id, 'commented', reviewer, { commentId: c.id, kind: 'required', quote: c.quote }, tReview);
      if (sc.stage === 'reviewing') return;
      const tChanges = new Date(tReview.getTime() + 0.02 * DAY);
      Object.assign(s, { status: 'changes_requested', updated_at: tChanges.toISOString() });
      ev(id, 'changes_requested', reviewer, { version: 1, note: '' }, tChanges);
      if (sc.stage === 'changes') return;

      // Submitter revises.
      const t2 = new Date(tChanges.getTime() + Math.min(sc.ago * 0.25, 1) * DAY);
      const f2 = check({ ...input, content: tpl.v2! });
      const r2 = scoreRisk({ ...input, findings: f2 });
      versions.push({
        submission_id: id,
        number: 2,
        content: tpl.v2,
        findings: JSON.stringify(f2),
        justifications: '{}',
        intake_caught: '[]',
        note: 'Made the requested change.',
        created_at: t2.toISOString(),
        created_by: tpl.submitter,
      });
      Object.assign(s, {
        status: 'in_review',
        current_version: 2,
        risk_tier: r2.tier,
        risk_score: r2.score,
        risk_reasons: JSON.stringify(r2.reasons),
        due_at: dueDate(t2, r2.tier, launchDate).toISOString(),
        updated_at: t2.toISOString(),
      });
      ev(id, 'resubmitted', tpl.submitter, { version: 2, findings: f2.length, note: 'Made the requested change.' }, t2);
      if (sc.stage === 'resubmitted') return;

      const t3 = new Date(t2.getTime() + 0.3 * DAY);
      c.resolved_at = t3.toISOString();
      c.resolved_by = reviewer;
      ev(id, 'comment_resolved', reviewer, { commentId: c.id }, t3);
      approve(2, t3);
    }
  }

  // Oldest first so ids and refs run in time order.
  const all = [
    ...HISTORY.map((sc) => ({ tpl: T[sc.t], sc })),
    ...CURRENT.map((sc) => ({ tpl: T[sc.t], sc })),
    { tpl: SPECIAL[0], sc: { ago: 1.6, launchIn: 2, stage: 'queued' as const, reviewer: 'u_marcus' } },
    { tpl: SPECIAL[1], sc: { ago: 0.4, launchIn: 10, stage: 'queued' as const } },
  ].sort((a, b) => b.sc.ago - a.sc.ago);
  for (const { tpl, sc } of all) run(tpl, sc);

  // Special queued items that already have an owner.
  for (const s of submissions) if (s.title === SPECIAL[0].title) s.assignee = 'u_marcus';

  return { submissions, versions, comments, flags, events };
}

// ---------------------------------------------------------------- SQL

function lit(v: unknown): string {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') return String(v);
  // exec() splits statements on newlines, so encode them with char(10).
  return "'" + String(v).replace(/'/g, "''").replace(/\n/g, "' || char(10) || '") + "'";
}

function insert(table: string, rows: R[]): string[] {
  return rows.map((r) => {
    const cols = Object.keys(r);
    return `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map((c) => lit(r[c])).join(', ')});`;
  });
}

export function seedSql(now = new Date()): string {
  const d = buildSeed(now);
  const ts = now.toISOString();
  const lines = [
    'DELETE FROM events;',
    'DELETE FROM comments;',
    'DELETE FROM flags;',
    'DELETE FROM versions;',
    'DELETE FROM submissions;',
    'DELETE FROM disclosures;',
    'DELETE FROM partners;',
    'DELETE FROM users;',
    "DELETE FROM sqlite_sequence WHERE name = 'events';",
    ...insert('users', USERS.map((u) => ({ ...u }))),
    ...insert('partners', PARTNERS),
    ...insert(
      'disclosures',
      DISCLOSURES.map((x) => ({
        ...x,
        products: JSON.stringify(x.products),
        channels: JSON.stringify(x.channels),
        updated_at: ts,
        updated_by: 'u_elena',
      })),
    ),
    ...insert('submissions', d.submissions),
    ...insert('versions', d.versions),
    ...insert('flags', d.flags),
    ...insert('comments', d.comments),
    ...insert('events', d.events.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))),
  ];
  return lines.join('\n');
}

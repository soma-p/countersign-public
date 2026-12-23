import type { Channel, Finding, Product, Severity, Span } from './types';

/**
 * Rule catalogue. Three shapes (see docs/adr/0003):
 *  - prohibited: a pattern that should not appear
 *  - trigger:    if `trigger` appears, every entry in `requires` must also appear
 *  - required:   every entry in `requires` must appear
 * Patterns are case-insensitive. Keep them precise: a noisy rule at intake trains
 * people to justify without reading.
 */
interface Requirement {
  label: string;
  pattern: RegExp;
}

interface BaseRule {
  id: string;
  severity: Severity;
  title: string;
  explanation: string;
  citation: string;
  fix: string;
  products?: Product[];
  channels?: Channel[];
  /** Only when the piece is produced by an affiliate partner. */
  affiliateOnly?: boolean;
  disclosureIds?: string[];
  /** Severity override per channel, e.g. Equal Housing on SMS is a warning. */
  severityByChannel?: Partial<Record<Channel, Severity>>;
  group: string;
}

export interface ProhibitedRule extends BaseRule {
  kind: 'prohibited';
  pattern: RegExp;
  /** If any of these appear, the rule does not fire (e.g. the claim is qualified). */
  unless?: RegExp;
}

export interface TriggerRule extends BaseRule {
  kind: 'trigger';
  trigger: RegExp;
  requires: Requirement[];
}

export interface RequiredRule extends BaseRule {
  kind: 'required';
  requires: Requirement[];
}

export type Rule = ProhibitedRule | TriggerRule | RequiredRule;

// Reusable fragments
const APR = { label: 'APR stated as "APR" or "annual percentage rate"', pattern: /\bAPRs?\b|annual percentage rates?/i };
const TERM = {
  label: 'Repayment terms (length of loan or number of payments)',
  pattern: /\b\d{1,3}[\s-]*(?:to\s*\d{1,3}[\s-]*)?(?:months?|years?|yrs?|monthly payments|payments)\b|\bterms? (?:of|from) \d/i,
};
const PERCENT = String.raw`\d{1,2}(?:\.\d{1,3})?\s?%`;
const MONEY = String.raw`\$\s?\d[\d,]*(?:\.\d{2})?`;

export const RULES: Rule[] = [
  // ---------- UDAAP / FTC Act: claims about approval and cost ----------
  {
    id: 'UDAAP-GUARANTEE',
    group: 'Approval claims',
    kind: 'prohibited',
    severity: 'blocking',
    title: 'Guaranteed approval claim',
    pattern: /guarantee[ds]?\s+(?:approval|to be approved|you(?:'ll| will) be approved|acceptance)|approval\s+(?:is\s+)?guaranteed|everyone (?:is |gets )?approved|100\s?% approval/gi,
    explanation: 'Every application is underwritten, so approval cannot be promised. Promising it is a deceptive claim.',
    citation: '12 U.S.C. 5531, 5536 (UDAAP); 15 U.S.C. 45',
    fix: 'Remove the guarantee. State that approval is subject to credit review.',
    disclosureIds: ['subject-to-approval'],
  },
  {
    id: 'UDAAP-NO-CREDIT-CHECK',
    group: 'Approval claims',
    kind: 'prohibited',
    severity: 'blocking',
    title: '"No credit check" claim',
    pattern: /no[\s-]credit[\s-]check|without (?:a |any )?credit check|(?:we|won['’]t|will not|don['’]t) (?:ever )?(?:check|pull) your credit/gi,
    explanation: 'ClearPath pulls credit before every product is issued. Only the rate check is a soft inquiry.',
    citation: '12 U.S.C. 5531, 5536 (UDAAP)',
    fix: 'Say that checking your rate uses a soft inquiry that does not affect your credit score, and that a hard inquiry happens if you accept an offer.',
    disclosureIds: ['soft-pull'],
  },
  {
    id: 'UDAAP-INSTANT',
    group: 'Approval claims',
    kind: 'prohibited',
    severity: 'warning',
    title: 'Instant approval claim',
    pattern: /instant(?:ly)?\s+approv\w*|immediate(?:ly)?\s+approv\w*|approved in (?:seconds|minutes|\d+\s*(?:seconds|minutes))/gi,
    explanation: 'Some applications go to manual review or need documents. "Instant approval" is only acceptable if it is true for every applicant who sees it.',
    citation: '12 U.S.C. 5531, 5536 (UDAAP)',
    fix: 'Describe what is fast: "Check your rate in minutes" or "Decisions as soon as the same day".',
  },
  {
    id: 'UDAAP-BAD-CREDIT',
    group: 'Approval claims',
    kind: 'prohibited',
    severity: 'blocking',
    title: 'Implies approval regardless of credit',
    pattern: /bad credit (?:ok|okay|welcome|no problem|accepted|approved)|(?:all|any) credit (?:types|scores|history)\s+(?:are\s+)?(?:approved|accepted|welcome(?!\s+to (?:check|apply|see)))|(?:poor|no) credit\?? no problem/gi,
    explanation: 'Suggests applicants will be approved whatever their credit, which is not how ClearPath underwrites.',
    citation: '12 U.S.C. 5531, 5536 (UDAAP)',
    fix: 'Say "All credit types are welcome to check their rate" and that approval is subject to credit review.',
    disclosureIds: ['subject-to-approval'],
  },
  {
    id: 'UDAAP-SUPERLATIVE',
    group: 'Cost claims',
    kind: 'prohibited',
    severity: 'warning',
    title: 'Unsubstantiated superlative',
    pattern: /lowest (?:rates?|aprs?|payments?|cost)|best (?:rates?|aprs?) (?:in|on|available)|cheapest (?:loan|card|mortgage|rates?)|unbeatable rates?/gi,
    explanation: 'Comparative claims need current evidence on file. Reviewers will ask for the comparison data and its date.',
    citation: '15 U.S.C. 45 (FTC Act); 12 CFR 1026.24(i)(3)',
    fix: 'Remove the superlative or attach the substantiation (source, date, comparison set) in the asset link.',
  },
  {
    id: 'UDAAP-FREE-MONEY',
    group: 'Cost claims',
    kind: 'prohibited',
    severity: 'blocking',
    title: 'Credit described as free money',
    pattern: /free (?:money|cash)|cash (?:gift|bonus) (?:loan|for borrowing)/gi,
    explanation: 'Credit is repaid with interest. Describing it as free money misrepresents the product.',
    citation: '12 U.S.C. 5531, 5536 (UDAAP)',
    fix: 'Describe the loan amount and the cost of credit as an APR.',
  },
  {
    id: 'UDAAP-NO-FEES',
    group: 'Cost claims',
    kind: 'prohibited',
    severity: 'warning',
    title: 'Absolute "no fees" claim',
    pattern: /\bno (?:hidden )?fees\b|\bzero fees\b|\bfee[\s-]free\b/gi,
    explanation: 'Must be true for every fee the product can charge, including late and returned-payment fees. Usually a narrower claim is accurate.',
    citation: '12 U.S.C. 5531, 5536 (UDAAP)',
    fix: 'Name the fee you mean: "No origination fee" or "No annual fee".',
  },
  {
    id: 'UDAAP-GOVERNMENT',
    group: 'Cost claims',
    kind: 'prohibited',
    severity: 'blocking',
    title: 'Implied government affiliation',
    pattern: /government[\s-](?:program|backed relief|sponsored|approved)|federal (?:relief|debt|stimulus) (?:program|loan)|stimulus (?:loan|program)/gi,
    explanation: 'ClearPath is a private lender. Copy must not suggest a government program or endorsement.',
    citation: '12 CFR 1014.3(c) (MAP Rule); 12 U.S.C. 5531',
    fix: 'Remove the reference. If the product is an FHA or VA loan, name it exactly and add the agency disclaimer.',
  },
  {
    id: 'UDAAP-DEBT-ELIMINATION',
    group: 'Cost claims',
    kind: 'prohibited',
    severity: 'warning',
    title: 'Debt elimination claim',
    pattern: /eliminate (?:your |all )?(?:your )?debt|erase (?:your )?debt|debt[\s-]free (?:in|fast|forever)|wipe out (?:your )?debt/gi,
    explanation: 'Consolidation moves debt to a new loan; it does not eliminate it.',
    citation: '12 CFR 1026.24(i)(7); 12 U.S.C. 5531',
    fix: 'Say "Combine your balances into one fixed monthly payment."',
  },
  {
    id: 'UDAAP-URGENCY',
    group: 'Cost claims',
    kind: 'prohibited',
    severity: 'advisory',
    title: 'Urgency language without an end date',
    pattern: /act now|limited[\s-]time(?: offer)?|offer ends soon|expires (?:today|tonight|soon)|only \d+ (?:spots|offers) left/gi,
    unless: /(?:ends|expires|through|until|by)\s+(?:on\s+)?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/i,
    explanation: 'If the offer really ends, say when. If it does not, urgency language is misleading.',
    citation: '12 U.S.C. 5531 (UDAAP)',
    fix: 'Add the end date ("Offer ends March 31, 2027") or remove the urgency.',
  },
  {
    id: 'UDAAP-SOFT-PULL',
    group: 'Approval claims',
    kind: 'trigger',
    severity: 'warning',
    title: 'Credit-score claim without the hard inquiry caveat',
    trigger: /(?:won['’]t|will not|doesn['’]t|does not|no) (?:affect|hurt|impact|harm|ding) (?:your )?credit(?: score)?/gi,
    requires: [{ label: 'Statement that a hard inquiry happens if the applicant accepts', pattern: /hard (?:credit )?(?:inquiry|pull)/i }],
    explanation: 'True for the rate check only. Accepting an offer causes a hard inquiry, which can affect the score.',
    citation: '12 U.S.C. 5531 (UDAAP)',
    fix: 'Insert the soft-pull disclosure from the library.',
    disclosureIds: ['soft-pull'],
  },
  {
    id: 'UDAAP-SUBJECT-TO-APPROVAL',
    group: 'Approval claims',
    kind: 'required',
    severity: 'warning',
    title: 'No "subject to credit approval" statement',
    channels: ['web', 'email', 'direct_mail', 'video', 'social'],
    requires: [{ label: '"Subject to credit approval" or equivalent', pattern: /subject to (?:credit )?(?:approval|review|underwriting)|not all applicants (?:will )?qualify|approval (?:is )?not guaranteed/i }],
    explanation: 'Offers of credit should make clear that terms depend on underwriting.',
    citation: '12 U.S.C. 5531 (UDAAP); 12 CFR 1026.16(a), 1026.24(a)',
    fix: 'Insert the approval statement from the library.',
    disclosureIds: ['subject-to-approval'],
  },

  // ---------- Reg Z closed-end (personal loans, mortgage) ----------
  {
    id: 'REGZ-RATE-AS-APR',
    group: 'Reg Z: loans',
    kind: 'trigger',
    severity: 'blocking',
    title: 'Rate stated without an APR',
    products: ['loan', 'mortgage'],
    trigger: new RegExp(String.raw`(?:rates?|interest)(?:\s+(?:as low as|from|starting at|of))?\s+${PERCENT}|${PERCENT}\s*(?:fixed\s+)?(?:interest|rate)\b`, 'gi'),
    requires: [APR],
    explanation: 'Any rate of finance charge in an ad for closed-end credit must be stated as an annual percentage rate.',
    citation: '12 CFR 1026.24(c)',
    fix: 'State the rate as an APR, e.g. "APRs from 8.99% to 35.99%".',
    disclosureIds: ['loan-representative-example', 'mortgage-rate-assumptions'],
  },
  {
    id: 'REGZ-PAYMENT-TRIGGER',
    group: 'Reg Z: loans',
    kind: 'trigger',
    severity: 'blocking',
    title: 'Payment amount without APR and terms',
    products: ['loan', 'mortgage'],
    trigger: new RegExp(String.raw`${MONEY}\s*(?:\/|per|a|each)\s*(?:mo\b|month)|(?:monthly payments?|payments?)\s+(?:of|as low as|from|starting at)\s+${MONEY}`, 'gi'),
    requires: [APR, TERM],
    explanation: 'A payment amount is a trigger term. The ad must also state the terms of repayment and the APR (and that it may increase, if it can).',
    citation: '12 CFR 1026.24(d)(1)(iii), (d)(2)',
    fix: 'Add a representative example with loan amount, term, payment and APR, or remove the payment amount.',
    disclosureIds: ['loan-representative-example'],
  },
  {
    id: 'REGZ-TERM-TRIGGER',
    group: 'Reg Z: loans',
    kind: 'trigger',
    severity: 'blocking',
    title: 'Repayment period without APR',
    products: ['loan', 'mortgage'],
    trigger: /(?:repay|pay (?:it )?back|terms?)\s+(?:over|in|of|from)\s+(?:up to\s+)?\d{1,3}(?:\s*(?:to|-)\s*\d{1,3})?\s*(?:months|years)|\b\d{2,3} monthly payments|\b\d{1,2}[\s-]year (?:fixed|term|loan)/gi,
    requires: [APR],
    explanation: 'The number of payments or the period of repayment is a trigger term and requires the APR and the payment terms.',
    citation: '12 CFR 1026.24(d)(1)(ii), (d)(2)',
    fix: 'Add the APR next to the term, or use the representative example from the library.',
    disclosureIds: ['loan-representative-example'],
  },
  {
    id: 'REGZ-FINANCE-CHARGE-TRIGGER',
    group: 'Reg Z: loans',
    kind: 'trigger',
    severity: 'blocking',
    title: 'Finance charge amount without APR',
    products: ['loan', 'mortgage'],
    trigger: new RegExp(String.raw`(?:save|pay(?: only)?|less than)\s+${MONEY}\s+(?:in|of)\s+interest|${MONEY}\s+in interest|interest[\s-]free|no interest`, 'gi'),
    requires: [APR, TERM],
    explanation: 'An amount of finance charge (including "no interest" or interest savings) triggers the full APR and terms disclosure.',
    citation: '12 CFR 1026.24(d)(1)(iv), (d)(2)',
    fix: 'Add the APR and repayment terms, and show how savings were calculated.',
    disclosureIds: ['loan-representative-example'],
  },
  {
    id: 'REGZ-DOWN-PAYMENT',
    group: 'Reg Z: loans',
    kind: 'trigger',
    severity: 'blocking',
    title: 'Down payment without APR and terms',
    products: ['mortgage'],
    trigger: new RegExp(String.raw`${PERCENT}\s+down|${MONEY}\s+down|down payments? (?:of|as low as|from)\s+(?:${MONEY}|${PERCENT})|(?:zero|no|0\s?%)\s+down`, 'gi'),
    requires: [APR, TERM],
    explanation: 'The amount or percentage of a down payment is a trigger term.',
    citation: '12 CFR 1026.24(d)(1)(i), (d)(2)',
    fix: 'Add the rate assumptions disclosure with APR and loan terms.',
    disclosureIds: ['mortgage-rate-assumptions'],
  },
  {
    id: 'REGZ-VARIABLE-INCREASE',
    group: 'Reg Z: loans',
    kind: 'trigger',
    severity: 'warning',
    title: 'Variable rate without "may increase"',
    products: ['loan', 'mortgage', 'card'],
    trigger: /variable(?:[\s-]rate)?\s+(?:APR|rate)|adjustable[\s-]rate/gi,
    requires: [{ label: 'Statement that the rate may increase or vary', pattern: /may (?:increase|vary|change|adjust)|(?:will|can) (?:vary|change) (?:with|based on)/i }],
    explanation: 'When the APR can change after the account is opened, the ad must say so.',
    citation: '12 CFR 1026.24(d)(2)(iii); 1026.16(b)(1)(ii)',
    fix: 'Add "APR may increase after consummation" (loans) or "This APR will vary with the market based on the Prime Rate" (cards).',
  },

  // ---------- Reg Z open-end (credit cards) ----------
  {
    id: 'REGZ-CARD-TRIGGER',
    group: 'Reg Z: cards',
    kind: 'trigger',
    severity: 'blocking',
    title: 'Card rate or fee term without full pricing',
    products: ['card'],
    trigger: new RegExp(String.raw`${PERCENT}\s*(?:intro(?:ductory)?\s+)?(?:APR|interest|rate)|no annual fee|${MONEY}\s+annual fee|annual fee of|balance transfer fee`, 'gi'),
    requires: [
      { label: 'Ongoing APR stated as an APR', pattern: new RegExp(String.raw`${PERCENT}\s*(?:to\s*${PERCENT}\s*)?(?:standard\s+|regular\s+|ongoing\s+|purchase\s+)?(?:variable\s+)?APR|APR\s+(?:of|is)\s+${PERCENT}`, 'i') },
      { label: 'Annual fee statement', pattern: /annual fee/i },
    ],
    explanation: 'A finance charge, periodic rate or fee stated in a card ad (even "no annual fee") requires the APR, whether it is variable, and the annual fee.',
    citation: '12 CFR 1026.16(b)(1)',
    fix: 'Insert the card pricing disclosure from the library.',
    disclosureIds: ['card-pricing'],
  },
  {
    id: 'REGZ-CARD-INTRO',
    group: 'Reg Z: cards',
    kind: 'trigger',
    severity: 'blocking',
    title: 'Promotional rate missing intro label, length or go-to rate',
    products: ['card'],
    trigger: new RegExp(String.raw`${PERCENT}\s*(?:intro(?:ductory)?\s+)?APR\s+(?:for|on)\s+[^.\n]{0,40}?\d{1,2}\s*(?:months|billing cycles)|${PERCENT}\s*(?:promo(?:tional)?|intro(?:ductory)?)\s+(?:APR|rate)`, 'gi'),
    requires: [
      { label: 'The word "intro" or "introductory" next to the rate', pattern: new RegExp(String.raw`${PERCENT}\s*intro(?:ductory)?\b`, 'i') },
      { label: 'How long the rate lasts', pattern: /\d{1,2}\s*(?:months|billing cycles)/i },
      { label: 'The rate that applies after (go-to rate)', pattern: /(?:after that|after the (?:intro(?:ductory)?|promotional) period|thereafter|then)[^.\n]{0,40}\d{1,2}(?:\.\d{1,3})?\s?%/i },
    ],
    explanation: 'Promotional rates must be labelled "introductory" or "intro" next to the rate, with how long it lasts and the APR that applies after.',
    citation: '12 CFR 1026.16(g)',
    fix: 'Write it as "0% intro APR for 15 months on balance transfers, then 19.24% to 29.24% variable APR."',
    disclosureIds: ['card-pricing'],
  },
  {
    id: 'REGZ-CARD-FIXED',
    group: 'Reg Z: cards',
    kind: 'trigger',
    severity: 'warning',
    title: '"Fixed" APR without the period it is fixed for',
    products: ['card'],
    trigger: /fixed (?:rate|APR)/gi,
    requires: [{ label: 'Period the rate is fixed for', pattern: /fixed (?:rate|APR)?\s*(?:for|until|through)\s+[^.\n]{0,30}(?:\d|life)/i }],
    explanation: '"Fixed" on a card APR must say how long the rate is fixed, or it must be fixed for the life of the plan.',
    citation: '12 CFR 1026.16(f)',
    fix: 'Say "fixed for the first 12 months" or remove "fixed".',
  },
  {
    id: 'REGZ-DEFERRED-INTEREST',
    group: 'Reg Z: cards',
    kind: 'trigger',
    severity: 'blocking',
    title: 'Deferred interest offer without the retroactive interest warning',
    products: ['card'],
    trigger: /no interest if paid in full|deferred interest|same as cash/gi,
    requires: [{ label: 'Warning that interest is charged from the purchase date if not paid in full', pattern: /interest will be charged[^.\n]{0,80}purchase date|from the (?:date of )?purchase if[^.\n]{0,40}not paid in full/i }],
    explanation: 'Deferred interest promotions must say that interest is charged back to the purchase date if the balance is not paid in full.',
    citation: '12 CFR 1026.16(h)',
    fix: 'Add: "Interest will be charged to your account from the purchase date if the purchase balance is not paid in full within the promotional period."',
  },

  // ---------- Mortgage ----------
  {
    id: 'MTG-PREAPPROVAL',
    group: 'Mortgage',
    kind: 'prohibited',
    severity: 'blocking',
    title: '"Pre-approved" on a prequalification product',
    products: ['mortgage'],
    pattern: /pre[\s-]?approv\w*/gi,
    explanation: 'Prequalification is an estimate based on self-reported information. Calling it pre-approval implies a credit decision that has not been made.',
    citation: '12 CFR 1014.3(n) (MAP Rule); 12 U.S.C. 5531',
    fix: 'Use "prequalify" or "prequalification" and add the prequalification disclaimer.',
    disclosureIds: ['mortgage-prequal'],
  },
  {
    id: 'MTG-PREQUAL-DISCLAIMER',
    group: 'Mortgage',
    kind: 'trigger',
    severity: 'warning',
    title: 'Prequalification without "not a commitment to lend"',
    products: ['mortgage'],
    trigger: /pre[\s-]?qualif\w*/gi,
    requires: [{ label: 'Statement that prequalification is not a commitment to lend', pattern: /not a (?:commitment|guarantee|loan approval|credit decision)/i }],
    explanation: 'Consumers often read prequalification as approval. The ad should say it is not a commitment to lend.',
    citation: '12 CFR 1014.3(n) (MAP Rule)',
    fix: 'Insert the prequalification disclaimer from the library.',
    disclosureIds: ['mortgage-prequal'],
  },
  {
    id: 'MTG-NMLS',
    group: 'Mortgage',
    kind: 'required',
    severity: 'blocking',
    title: 'NMLS ID missing',
    products: ['mortgage'],
    requires: [{ label: 'Company NMLS ID', pattern: /NMLS\s*(?:ID|#|No\.?)?\s*:?\s*#?\s*\d{4,}/i }],
    explanation: 'Mortgage advertising must show the company NMLS unique identifier.',
    citation: 'SAFE Act, 12 U.S.C. 5101 et seq.; state licensing rules',
    fix: 'Add "ClearPath Financial, NMLS ID 2045173".',
    disclosureIds: ['mortgage-nmls'],
  },
  {
    id: 'MTG-EQUAL-HOUSING',
    group: 'Mortgage',
    kind: 'required',
    severity: 'blocking',
    severityByChannel: { sms: 'warning', search: 'warning' },
    title: 'Equal Housing Opportunity statement missing',
    products: ['mortgage'],
    requires: [{ label: '"Equal Housing Opportunity" or "Equal Housing Lender"', pattern: /equal housing (?:opportunity|lender)/i }],
    explanation: 'Residential mortgage advertising must carry the Equal Housing Opportunity statement or logo.',
    citation: 'Fair Housing Act, 42 U.S.C. 3604(c); 24 CFR 100.75',
    fix: 'Add "Equal Housing Opportunity" (or the logo, noted in the asset).',
    disclosureIds: ['mortgage-nmls'],
  },

  // ---------- FCRA prescreen ----------
  {
    id: 'FCRA-PRESCREEN',
    group: 'Fair lending and FCRA',
    kind: 'trigger',
    severity: 'blocking',
    title: 'Prescreened offer without the opt-out notice',
    products: ['card', 'loan'],
    trigger: /pre[\s-]?(?:approved|selected|screened)|you(?:['’]ve| have) been (?:selected|chosen)|firm offer of credit/gi,
    requires: [{ label: 'Prescreen opt-out notice (1-888-5-OPT-OUT / optoutprescreen.com)', pattern: /1-888-5-?OPT-?OUT|1-888-567-8688|optoutprescreen\.com/i }],
    explanation: 'An offer based on a prescreened list needs the short-form and long-form opt-out notices. If the offer is not prescreened, "pre-approved" is misleading.',
    citation: 'FCRA 15 U.S.C. 1681m(d); 16 CFR 642.3',
    fix: 'Insert the prescreen notice, or change "pre-approved" to "check your rate".',
    disclosureIds: ['prescreen-notice'],
  },
  {
    id: 'ECOA-DISCOURAGE',
    group: 'Fair lending and FCRA',
    kind: 'prohibited',
    severity: 'blocking',
    title: 'Language that discourages applicants on a prohibited basis',
    pattern: /(?:english[\s-]speakers?|citizens|married (?:couples|applicants)) only|no (?:immigrants|foreigners|seniors|retirees)|(?:must|need to) be (?:married|under \d{2}|a (?:u\.?s\.? )?citizen)|(?:not|isn['’]t) for (?:retirees|seniors|people on (?:public assistance|welfare|social security))|(?:public assistance|welfare|social security) (?:recipients )?(?:need not|not accepted|not eligible)/gi,
    explanation: 'Statements that would discourage a reasonable person from applying because of age, marital status, national origin, receipt of public assistance or another prohibited basis.',
    citation: '12 CFR 1002.4(b) (Reg B)',
    fix: 'Remove the statement. Eligibility criteria belong in the application, stated neutrally.',
  },
  {
    id: 'ECOA-AGE-TARGET',
    group: 'Fair lending and FCRA',
    kind: 'prohibited',
    severity: 'advisory',
    title: 'Age-targeted language',
    pattern: /\b(?:millennials|gen[\s-]?z|young (?:people|adults|professionals)|seniors|retirees)\b/gi,
    explanation: 'Targeting by age is not prohibited on its own, but the copy and the media plan should not exclude or discourage other ages. Reviewer judgment.',
    citation: '12 CFR 1002.4(b) (Reg B)',
    fix: 'Confirm the audience targeting and that the copy does not suggest other ages need not apply.',
  },

  // ---------- Channel rules ----------
  {
    id: 'CANSPAM-UNSUBSCRIBE',
    group: 'Channel',
    kind: 'required',
    severity: 'blocking',
    title: 'Email without an unsubscribe',
    channels: ['email'],
    requires: [{ label: 'Unsubscribe link or opt-out instructions', pattern: /unsubscribe|opt[\s-]out of (?:these |marketing )?emails|manage (?:your )?email preferences/i }],
    explanation: 'Commercial email must give a working way to opt out.',
    citation: '15 U.S.C. 7704(a)(3), (a)(5)(A)(ii); 16 CFR 316',
    fix: 'Insert the email footer from the library.',
    disclosureIds: ['email-footer'],
  },
  {
    id: 'CANSPAM-ADDRESS',
    group: 'Channel',
    kind: 'required',
    severity: 'blocking',
    title: 'Email without a postal address',
    channels: ['email'],
    requires: [{ label: 'Valid physical postal address', pattern: /\d{2,6}\s+[A-Za-z0-9.' ]+\s(?:street|st|avenue|ave|road|rd|boulevard|blvd|drive|dr|way|lane|ln|parkway|pkwy|place|pl)\b\.?|P\.?\s?O\.?\s+Box\s+\d+/i }],
    explanation: 'Commercial email must include the sender\'s valid physical postal address.',
    citation: '15 U.S.C. 7704(a)(5)(A)(iii)',
    fix: 'Insert the email footer from the library.',
    disclosureIds: ['email-footer'],
  },
  {
    id: 'TCPA-STOP',
    group: 'Channel',
    kind: 'required',
    severity: 'blocking',
    title: 'SMS without STOP instructions',
    channels: ['sms'],
    requires: [{ label: 'Opt-out instruction (Reply STOP)', pattern: /(?:reply|text|send)\s+STOP|STOP to (?:opt[\s-]out|end|cancel|unsubscribe|quit)/i }],
    explanation: 'Marketing texts must tell the recipient how to opt out.',
    citation: '47 CFR 64.1200; CTIA Messaging Principles 5.1',
    fix: 'Insert the SMS footer from the library.',
    disclosureIds: ['sms-footer'],
  },
  {
    id: 'TCPA-RATES',
    group: 'Channel',
    kind: 'required',
    severity: 'warning',
    title: 'SMS without "Msg & data rates may apply"',
    channels: ['sms'],
    requires: [{ label: '"Msg & data rates may apply"', pattern: /(?:msg|message)s?\s*(?:&|and)\s*data rates may apply/i }],
    explanation: 'Carrier rules expect the rates notice on recurring marketing messages.',
    citation: 'CTIA Messaging Principles 5.1.2',
    fix: 'Insert the SMS footer from the library.',
    disclosureIds: ['sms-footer'],
  },
  {
    id: 'AFFILIATE-LENDER-ID',
    group: 'Affiliates',
    kind: 'required',
    severity: 'warning',
    affiliateOnly: true,
    title: 'Affiliate copy does not name the lender',
    requires: [{ label: 'ClearPath Financial named as the lender', pattern: /ClearPath/i }],
    explanation: 'Consumers must be able to tell who the creditor is. Affiliate content that hides the lender is a steering and deception risk.',
    citation: 'CFPB Circular 2024-01; 12 U.S.C. 5531',
    fix: 'Add "Loans are made by ClearPath Financial" or similar.',
  },
];

export const RULES_BY_ID: Record<string, Rule> = Object.fromEntries(RULES.map((r) => [r.id, r]));

export interface CheckInput {
  content: string;
  product: Product;
  channel: Channel;
  affiliate: boolean;
}

function applies(rule: Rule, input: CheckInput): boolean {
  if (rule.products && !rule.products.includes(input.product)) return false;
  if (rule.channels && !rule.channels.includes(input.channel)) return false;
  if (rule.affiliateOnly && !input.affiliate) return false;
  return true;
}

function spans(pattern: RegExp, text: string): Span[] {
  const re = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g');
  const out: Span[] = [];
  for (const m of text.matchAll(re)) {
    if (m.index === undefined || m[0].length === 0) continue;
    out.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
  }
  return out;
}

const SEVERITY_ORDER: Record<Severity, number> = { blocking: 0, warning: 1, advisory: 2 };

export function rulesFor(input: Omit<CheckInput, 'content'>): Rule[] {
  return RULES.filter((r) => applies(r, { ...input, content: '' }));
}

export function check(input: CheckInput): Finding[] {
  const text = input.content;
  const findings: Finding[] = [];
  if (!text.trim()) return findings;

  for (const rule of RULES) {
    if (!applies(rule, input)) continue;
    const severity = rule.severityByChannel?.[input.channel] ?? rule.severity;
    const base = {
      ruleId: rule.id,
      severity,
      title: rule.title,
      explanation: rule.explanation,
      citation: rule.citation,
      fix: rule.fix,
      disclosureIds: rule.disclosureIds ?? [],
    };

    if (rule.kind === 'prohibited') {
      if (rule.unless && rule.unless.test(text)) continue;
      const hits = spans(rule.pattern, text);
      if (hits.length) findings.push({ ...base, spans: hits, missing: [] });
    } else if (rule.kind === 'trigger') {
      const hits = spans(rule.trigger, text);
      if (!hits.length) continue;
      const missing = rule.requires.filter((req) => !req.pattern.test(text)).map((req) => req.label);
      if (missing.length) findings.push({ ...base, spans: hits, missing });
    } else {
      const missing = rule.requires.filter((req) => !req.pattern.test(text)).map((req) => req.label);
      if (missing.length) findings.push({ ...base, spans: [], missing });
    }
  }

  return findings.sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      (a.spans[0]?.start ?? Infinity) - (b.spans[0]?.start ?? Infinity),
  );
}

export function countBySeverity(findings: Finding[]) {
  return {
    blocking: findings.filter((f) => f.severity === 'blocking').length,
    warning: findings.filter((f) => f.severity === 'warning').length,
    advisory: findings.filter((f) => f.severity === 'advisory').length,
  };
}

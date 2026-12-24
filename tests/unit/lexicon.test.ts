import { describe, expect, it } from 'vitest';
import { lexiconFixes } from '../../src/extract/lexicon';

describe('lexicon fixes for OCR misreads', () => {
  it('suggests the compliance term for common misreads', () => {
    const text = 'Rates vary. Subiect to credlt approva1. Member FDlC. Equa1 Housing Lender. NMLS ID 2045173. Fixed APR5 from 8.99%.';
    expect(lexiconFixes(text)).toEqual([
      { from: 'Subiect to credlt approva1', to: 'Subject to credit approval' },
      { from: 'Equa1 Housing Lender', to: 'Equal Housing Lender' },
      { from: 'Member FDlC', to: 'Member FDIC' },
      { from: 'APR5', to: 'APRs' },
    ]);
  });

  it('handles split lines and rn for m', () => {
    expect(lexiconFixes('ClearPath Financia1,\nMernber FDIC')).toEqual([
      { from: 'ClearPath Financia1', to: 'ClearPath Financial' },
      { from: 'Mernber FDIC', to: 'Member FDIC' },
    ]);
  });

  it('leaves clean copy and ordinary words alone', () => {
    const clean = [
      'Personal loans from ClearPath Financial. APRs from 8.99% to 35.99%, APY 4.10%.',
      'Subject to credit approval. Subject to credit approvals by each lender.',
      'Member FDIC. Equal Housing Opportunity. NMLS ID 2045173. Annual Percentage Rate.',
      'Apply today, apps are open, an API key, April payments, the APP, FDA, NILS, ARR, apt.',
      'Annual percentage rates differ. Equal housing for all. Fixed rate lender.',
    ].join('\n');
    expect(lexiconFixes(clean)).toEqual([]);
  });
});

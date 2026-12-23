import { describe, expect, it } from 'vitest';
import { suspectTokens } from '../../src/extract/checks';

describe('suspectTokens', () => {
  it('flags low-confidence words and number-shaped tokens with a misread letter, and leaves clean copy alone', () => {
    const clean = 'APRs from 8.99% to 35.99%, $289/mo, terms from 24 to 60 months.';
    expect(suspectTokens(clean, [{ text: 'APRs', confidence: 95 }, { text: '8.99%', confidence: 91 }])).toEqual([]);

    const noisy = 'Rates from 8.gg% and $2O0/mo. Terms 24 to 60 months.';
    const flags = suspectTokens(noisy, [{ text: 'Terms', confidence: 40 }, { text: 'a', confidence: 10 }]);
    expect(flags).toEqual(['Terms', '8.gg%', '$2O0/mo']);
  });
});

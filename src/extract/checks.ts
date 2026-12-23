/**
 * Flags OCR output that most needs a human look before the copy is submitted:
 * words the engine was unsure of, and number-shaped tokens with a letter where a digit belongs.
 * Pure, so it is unit-tested.
 */
export interface Word {
  text: string;
  /** tesseract confidence, 0 to 100 */
  confidence: number;
}

export const LOW_CONFIDENCE = 70;
const MAX_FLAGS = 12;

const trimEdges = (t: string) => t.replace(/^[^\w$%]+|[^\w$%]+$/g, '');

export function suspectTokens(text: string, words: Word[]): string[] {
  const out: string[] = [];
  const add = (t: string) => {
    if (t && out.length < MAX_FLAGS && !out.includes(t)) out.push(t);
  };

  for (const w of words) {
    const t = trimEdges(w.text);
    if (t.length >= 2 && w.confidence < LOW_CONFIDENCE) add(t);
  }

  for (const raw of text.split(/\s+/)) {
    const t = trimEdges(raw);
    if (!/\d/.test(t)) continue;
    const percentWithoutDigit = /[^\d\s]%/.test(t); // "8.gg%"
    const dollarWithLetter = /\$[A-Za-z]/.test(t); // "$g89"
    const letterInDigits = /\d[OIlSBZg]|[OIlSBZg]\d/.test(t); // "2O0", "5S"
    if (percentWithoutDigit || dollarWithLetter || letterInDigits) add(t);
  }

  return out;
}

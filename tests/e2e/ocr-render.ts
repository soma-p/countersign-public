import type { Page } from '@playwright/test';

/** Draws lines of text on a white canvas in the browser and returns the PNG bytes, so tests need no image files. */
export interface Degrade {
  /** canvas blur in px, applied while drawing */
  blur?: number;
  /** if set, encode as JPEG at this quality (0 to 1) instead of PNG */
  jpegQuality?: number;
}

export async function renderPng(
  page: Page,
  lines: string[],
  font = '44px Arial, Helvetica, sans-serif',
  degrade: Degrade = {},
): Promise<Buffer> {
  const b64 = await page.evaluate(
    ({ lines, font, degrade }) => {
      const c = document.createElement('canvas');
      c.width = 1400;
      c.height = 60 + lines.length * 70;
      const g = c.getContext('2d')!;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = '#000';
      g.font = font;
      if (degrade.blur) g.filter = `blur(${degrade.blur}px)`;
      lines.forEach((t, i) => g.fillText(t, 40, 80 + i * 70));
      return degrade.jpegQuality !== undefined
        ? c.toDataURL('image/jpeg', degrade.jpegQuality).split(',')[1]
        : c.toDataURL('image/png').split(',')[1];
    },
    { lines, font, degrade },
  );
  return Buffer.from(b64, 'base64');
}

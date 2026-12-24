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

/** Wraps one JPEG as a single-page PDF with no text layer, the shape of a scanned page. */
export function jpegPdf(jpeg: Buffer, w: number, h: number): Buffer {
  const content = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`;
  const objs: (string | Buffer)[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`,
    Buffer.concat([
      Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`),
      jpeg,
      Buffer.from('\nendstream'),
    ]),
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  const parts: Buffer[] = [Buffer.from('%PDF-1.4\n')];
  const offsets: number[] = [];
  let at = parts[0].length;
  objs.forEach((o, i) => {
    const b = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), Buffer.isBuffer(o) ? o : Buffer.from(o), Buffer.from('\nendobj\n')]);
    offsets.push(at);
    parts.push(b);
    at += b.length;
  });
  const xref = ['xref', `0 ${objs.length + 1}`, '0000000000 65535 f ', ...offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n `)].join('\n');
  parts.push(Buffer.from(`${xref}\ntrailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${at}\n%%EOF\n`));
  return Buffer.concat(parts);
}

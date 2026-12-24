import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { Progress, Read } from './index';
import { tidy } from './index';
import type { ArtworkStats } from './pixels';

type Doc = Awaited<ReturnType<typeof getDocument>['promise']>;

async function readScan(doc: Doc, n: number, onProgress?: (p: Progress) => void): Promise<Read> {
  const [{ recognizeAll }, { loadPixels }, { assessArtwork }] = await Promise.all([import('./ocr'), import('./preprocess'), import('./pixels')]);
  const images: Blob[] = [];
  let artwork: ArtworkStats | undefined;
  for (let i = 1; i <= n; i++) {
    onProgress?.({ label: `Rendering page ${i} of ${n}`, fraction: (i - 1) / n });
    const page = await doc.getPage(i);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(4, SCAN_SIDE / Math.max(base.width, base.height)) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvas, viewport }).promise;
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not render this PDF page'))), 'image/png'),
    );
    images.push(blob);
    // Route the whole document as artwork if any page looks like artwork.
    const stats = assessArtwork(await loadPixels(blob, 1200));
    if (!artwork || stats.colours > artwork.colours) artwork = stats;
  }
  const r = await recognizeAll(images, onProgress);
  return { ...r, pages: n, artwork, kind: 'scan' };
}

const MAX_PAGES = 30;
/** OCR is slow, so scanned PDFs are capped lower than text PDFs. */
const MAX_SCAN_PAGES = 10;
/** Longest edge of a rendered page, in pixels (about 250 dpi for US Letter). */
const SCAN_SIDE = 2600;

/**
 * Reads the text layer. A PDF with no text layer is treated as a scan: each page is rendered to a canvas
 * and read with OCR, with the same flags, check and artwork routing as an uploaded image.
 */
export async function extractPdf(file: File, onProgress?: (p: Progress) => void): Promise<Read> {
  GlobalWorkerOptions.workerSrc = pdfWorker;
  onProgress?.({ label: 'Reading PDF', fraction: 0 });
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await task.promise;
  try {
    const n = doc.numPages;
    if (n > MAX_PAGES) throw new Error(`PDFs up to ${MAX_PAGES} pages can be read. This one has ${n}.`);
    const pages: string[] = [];
    for (let i = 1; i <= n; i++) {
      const content = await (await doc.getPage(i)).getTextContent();
      let line = '';
      const lines: string[] = [];
      for (const item of content.items) {
        if (!('str' in item)) continue;
        line += item.str;
        if (item.hasEOL) {
          lines.push(line);
          line = '';
        } else {
          line += ' ';
        }
      }
      lines.push(line);
      pages.push(tidy(lines));
      onProgress?.({ label: 'Reading PDF', fraction: i / n });
    }
    const text = pages.filter(Boolean).join('\n\n');
    if (text) return { text, pages: n, suspects: [] };
    if (n > MAX_SCAN_PAGES) throw new Error(`Scanned PDFs up to ${MAX_SCAN_PAGES} pages can be read. This one has ${n}.`);
    return await readScan(doc, n, onProgress);
  } finally {
    await task.destroy();
  }
}

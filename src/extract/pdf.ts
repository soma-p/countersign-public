import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { Progress } from './index';
import { tidy } from './index';

const MAX_PAGES = 30;

/** Text layer only. A scanned PDF has no text layer; it is refused with a pointer to upload the image instead. */
export async function extractPdf(file: File, onProgress?: (p: Progress) => void): Promise<{ text: string; pages: number }> {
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
    if (!text) throw new Error('No text found in this PDF. If it is a scan, save the page as a PNG or JPEG and upload that.');
    return { text, pages: n };
  } finally {
    await task.destroy();
  }
}

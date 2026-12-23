/**
 * Reads text out of an uploaded PDF or image in the browser. Nothing is sent to the server;
 * the caller gets the text and the file name. pdf.js and tesseract.js load only when used,
 * so the main bundle does not carry them.
 */
export type ExtractKind = 'pdf' | 'image';

export interface Progress {
  label: string;
  /** 0 to 1 */
  fraction: number;
}

/** What a reader returns before the wrapper adds the kind. */
export interface Read {
  text: string;
  pages: number;
  /** Tokens the reader was unsure of or that look wrong as numbers. Empty for PDFs with a text layer. */
  suspects: string[];
  /** Image artwork check. Only set for images. When likely, the copy is offered rather than filled in. */
  artwork?: { colours: number; edgeShare: number; likely: boolean };
}

export interface Extracted extends Read {
  kind: ExtractKind;
}

const MAX_BYTES = 20 * 1024 * 1024;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

export function kindOf(file: Pick<File, 'name' | 'type'>): ExtractKind | null {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return 'pdf';
  if (IMAGE_TYPES.includes(file.type) || /\.(png|jpe?g|webp)$/i.test(file.name)) return 'image';
  return null;
}

export async function extractText(file: File, onProgress?: (p: Progress) => void): Promise<Extracted> {
  const kind = kindOf(file);
  if (!kind) throw new Error('Upload a PDF, PNG, JPEG or WebP file.');
  if (file.size > MAX_BYTES) throw new Error('Files over 20 MB are too large to read in the browser.');
  if (kind === 'pdf') {
    const { extractPdf } = await import('./pdf');
    return { ...(await extractPdf(file, onProgress)), kind };
  }
  const { ocrImage } = await import('./ocr');
  return { ...(await ocrImage(file, onProgress)), kind };
}

/** Collapses the spaces inside each line and drops empty lines. */
export function tidy(lines: string[]): string {
  return lines
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

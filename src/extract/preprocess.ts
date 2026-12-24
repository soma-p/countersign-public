/**
 * Image preparation for OCR, in the page. Each mode is measured against the others by the OCR benchmark
 * (tests/e2e/ocr-bench.spec.ts) before it becomes the default.
 *   none     the original file
 *   sauvola  local adaptive threshold to black ink on white
 *   ink      keep the printed-ink colour plane only (for posters and other artwork)
 */
import { inkMask, sauvolaMask, type Pixels } from './pixels';

export type Preprocess = 'none' | 'sauvola' | 'ink';

/** Read from localStorage so the benchmark can compare modes. Falls back to the measured default. */
export const DEFAULT_PRE: Preprocess = 'none';
export function activePreprocess(): Preprocess {
  const v = typeof localStorage !== 'undefined' ? localStorage.getItem('countersign.ocrPre') : null;
  return v === 'none' || v === 'sauvola' || v === 'ink' ? v : DEFAULT_PRE;
}

/** Decodes the image at up to maxSide pixels on the longest edge. */
export async function loadPixels(file: Blob, maxSide: number): Promise<Pixels> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const img = ctx.getImageData(0, 0, w, h);
  return { w, h, data: img.data };
}

/** Returns the image to OCR. Falls back to the original file when a mode cannot apply (for example, no ink cluster found). */
export async function preprocess(file: File, mode: Preprocess): Promise<Blob> {
  if (mode === 'none') return file;
  const px = await loadPixels(file, Infinity);
  const out = mode === 'sauvola' ? sauvolaMask(px) : inkMask(px);
  if (!out) return file;
  const canvas = document.createElement('canvas');
  canvas.width = px.w;
  canvas.height = px.h;
  canvas.getContext('2d')!.putImageData(new ImageData(out as Uint8ClampedArray<ArrayBuffer>, px.w, px.h), 0, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not prepare the image for reading'))), 'image/png'),
  );
}

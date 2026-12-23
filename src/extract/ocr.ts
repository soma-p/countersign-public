import { OEM, createWorker } from 'tesseract.js';
import type { Progress, Read } from './index';
import { tidy } from './index';
import { suspectTokens, type Word } from './checks';
import { activePreprocess, loadPixels, preprocess } from './preprocess';
import { assessArtwork } from './pixels';

const TIMEOUT_MS = 90_000;

/**
 * English OCR with tesseract.js, served from our own origin (public/ocr, copied at build by vite.config.ts).
 * The image never leaves the page. Words come back with confidence, and suspicious tokens are flagged.
 */
export async function ocrImage(file: File, onProgress?: (p: Progress) => void): Promise<Read> {
  const worker = await createWorker('eng', OEM.LSTM_ONLY, {
    workerPath: '/ocr/worker.min.js',
    corePath: '/ocr/core/',
    langPath: '/ocr/lang/',
    gzip: true,
    logger: (m) => {
      const label = m.status === 'recognizing text' ? 'Reading image' : 'Loading OCR engine';
      onProgress?.({ label, fraction: m.progress });
    },
  });
  try {
    const artwork = assessArtwork(await loadPixels(file, 1200));
    const input = await preprocess(file, activePreprocess());
    const run = worker.recognize(input, {}, { blocks: true });
    const { data } = await withTimeout(run, TIMEOUT_MS);
    const text = tidy(data.text.split('\n'));
    if (!text) throw new Error('No text found in this image. Try a sharper image, or type the copy in.');
    const words: Word[] = (data.blocks ?? []).flatMap((b) =>
      b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words.map((w) => ({ text: w.text, confidence: w.confidence })))),
    );
    return { text, pages: 1, suspects: suspectTokens(text, words), artwork };
  } finally {
    await worker.terminate();
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('OCR took too long. Try a smaller or sharper image, or type the copy in.')), ms);
  });
  return Promise.race([p, late]).finally(() => clearTimeout(timer));
}

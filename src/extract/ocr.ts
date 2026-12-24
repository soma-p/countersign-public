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
  const artwork = assessArtwork(await loadPixels(file, 1200));
  const input = await preprocess(file, activePreprocess());
  const r = await recognizeAll([input], onProgress);
  return { ...r, pages: 1, artwork };
}

/** Reads several page images with one engine instance (scanned PDFs). */
export async function recognizeAll(inputs: Blob[], onProgress?: (p: Progress) => void): Promise<{ text: string; suspects: string[] }> {
  let current = 0;
  const pageLabel = () => (inputs.length > 1 ? `Reading page ${current + 1} of ${inputs.length}` : 'Reading image');
  const worker = await createWorker('eng', OEM.LSTM_ONLY, {
    workerPath: '/ocr/worker.min.js',
    corePath: '/ocr/core/',
    langPath: '/ocr/lang/',
    gzip: true,
    logger: (m) => {
      const label = m.status === 'recognizing text' ? pageLabel() : 'Loading OCR engine';
      onProgress?.({ label, fraction: m.progress });
    },
  });
  try {
    const texts: string[] = [];
    const words: Word[] = [];
    for (current = 0; current < inputs.length; current++) {
      const { data } = await withTimeout(worker.recognize(inputs[current], {}, { blocks: true }), TIMEOUT_MS);
      texts.push(tidy(data.text.split('\n')));
      for (const b of data.blocks ?? [])
        for (const p of b.paragraphs) for (const l of p.lines) for (const w of l.words) words.push({ text: w.text, confidence: w.confidence });
    }
    const text = texts.filter(Boolean).join('\n\n');
    if (!text) throw new Error('No text found. Try a sharper image, or type the copy in.');
    return { text, suspects: suspectTokens(text, words) };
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

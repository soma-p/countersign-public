import { OEM, createWorker } from 'tesseract.js';
import type { Progress } from './index';
import { tidy } from './index';

/**
 * English OCR with tesseract.js. The first use downloads the engine and English language data
 * from the library's CDN (about 10 MB, then cached by the browser). The image itself never leaves the page.
 */
export async function ocrImage(file: File, onProgress?: (p: Progress) => void): Promise<{ text: string; pages: number }> {
  const worker = await createWorker('eng', OEM.LSTM_ONLY, {
    logger: (m) => {
      const label = m.status === 'recognizing text' ? 'Reading image' : 'Loading OCR engine';
      onProgress?.({ label, fraction: m.progress });
    },
  });
  try {
    const { data } = await worker.recognize(file);
    const text = tidy(data.text.split('\n'));
    if (!text) throw new Error('No text found in this image.');
    return { text, pages: 1 };
  } finally {
    await worker.terminate();
  }
}

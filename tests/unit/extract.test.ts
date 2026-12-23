import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/extract/pdf', () => ({
  extractPdf: vi.fn(async (f: File) => ({ text: `pdf text of ${f.name}`, pages: 2, suspects: [] })),
}));
vi.mock('../../src/extract/ocr', () => ({
  ocrImage: vi.fn(async (f: File) => ({ text: `ocr text of ${f.name}`, pages: 1, suspects: ['8.gg%'] })),
}));

import { extractText } from '../../src/extract';

describe('extractText', () => {
  it('sends PDFs to the pdf.js reader and images to OCR, and refuses other file types', async () => {
    const pdf = await extractText(new File(['%PDF'], 'offer.pdf', { type: 'application/pdf' }));
    expect(pdf).toEqual({ text: 'pdf text of offer.pdf', pages: 2, suspects: [], kind: 'pdf' });

    const img = await extractText(new File(['png'], 'banner.png', { type: 'image/png' }));
    expect(img).toEqual({ text: 'ocr text of banner.png', pages: 1, suspects: ['8.gg%'], kind: 'image' });

    await expect(extractText(new File(['x'], 'notes.docx', { type: 'application/msword' }))).rejects.toThrow(/PDF, PNG, JPEG or WebP/);
  });
});

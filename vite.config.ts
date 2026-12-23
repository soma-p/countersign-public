import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Serves OCR from our own origin instead of a CDN (docs: intake risk mitigation 5).
 * Copies the tesseract worker, the LSTM engine variants and English data into public/ocr
 * before every build or dev start. public/ocr is generated and git-ignored.
 */
function ocrAssets(): Plugin {
  return {
    name: 'ocr-assets',
    buildStart() {
      const out = join(import.meta.dirname, 'public/ocr');
      const core = join(import.meta.dirname, 'node_modules/tesseract.js-core');
      mkdirSync(join(out, 'core'), { recursive: true });
      mkdirSync(join(out, 'lang'), { recursive: true });
      copyFileSync(join(import.meta.dirname, 'node_modules/tesseract.js/dist/worker.min.js'), join(out, 'worker.min.js'));
      for (const f of readdirSync(core)) if (/-lstm\.wasm(\.js)?$/.test(f)) copyFileSync(join(core, f), join(out, 'core', f));
      const lang = join(import.meta.dirname, 'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz');
      if (!existsSync(lang)) throw new Error('Missing English OCR data; run npm install');
      copyFileSync(lang, join(out, 'lang/eng.traineddata.gz'));
    },
  };
}

export default defineConfig({
  plugins: [react(), ocrAssets()],
  server: { proxy: { '/api': 'http://localhost:8787' } },
});

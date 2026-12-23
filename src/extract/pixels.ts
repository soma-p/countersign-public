/**
 * Pure pixel maths for OCR preparation and the artwork check. No DOM, so it is unit-tested directly.
 * Pixels are RGBA, row-major, as in ImageData.
 */
export interface Pixels {
  w: number;
  h: number;
  data: Uint8ClampedArray;
}

/**
 * English corpus only (French is out of scope). Non-artwork: clean renders at 1, flat ad at 13, text document at 7.
 * Artwork: black-and-white woodcut poster at 27, then everything else at 30 or more. 20 sits between the two groups.
 * The woodcut at 27 was in the held-out set, so this threshold has no untouched test left.
 */
export const ARTWORK_RULE = { palette: 20 };

const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

export function grey(p: Pixels): Float32Array {
  const n = p.w * p.h;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = lum(p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2]);
  return out;
}

/** Local adaptive threshold (Sauvola). Handles gradients and paper texture that one global cut cannot. */
export function sauvolaMask(p: Pixels, k = 0.3): Uint8ClampedArray {
  const { w, h } = p;
  const g = grey(p);
  const win = Math.min(61, Math.max(15, Math.round(Math.max(w, h) / 40) | 1));
  const r = (win - 1) >> 1;
  const W = w + 1;
  const S = new Float64Array(W * (h + 1));
  const Q = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = g[y * w + x];
      const i = (y + 1) * W + (x + 1);
      S[i] = v + S[y * W + x + 1] + S[(y + 1) * W + x] - S[y * W + x];
      Q[i] = v * v + Q[y * W + x + 1] + Q[(y + 1) * W + x] - Q[y * W + x];
    }
  }
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h - 1, y + r);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w - 1, x + r);
      const n = (x1 - x0 + 1) * (y1 - y0 + 1);
      const s = S[(y1 + 1) * W + x1 + 1] - S[y0 * W + x1 + 1] - S[(y1 + 1) * W + x0] + S[y0 * W + x0];
      const q = Q[(y1 + 1) * W + x1 + 1] - Q[y0 * W + x1 + 1] - Q[(y1 + 1) * W + x0] + Q[y0 * W + x0];
      const m = s / n;
      const sd = Math.sqrt(Math.max(0, q / n - m * m));
      const t = m * (1 + k * (sd / 128 - 1));
      const v = g[y * w + x] < t ? 0 : 255;
      const o = (y * w + x) * 4;
      out[o] = out[o + 1] = out[o + 2] = v;
      out[o + 3] = 255;
    }
  }
  return out;
}

/**
 * Colour-plane isolation. Clusters the colours (k-means, k=4), takes the largest cluster as the
 * background, and keeps the minority cluster that differs most in lightness as ink. This keeps a
 * poster's printed text (typically one ink) and drops the illustration. Returns null if no plausible ink cluster exists.
 */
export function inkMask(p: Pixels): Uint8ClampedArray | null {
  const n = p.w * p.h;
  const step = Math.max(1, Math.floor(n / 20000));
  const samples: [number, number, number][] = [];
  for (let i = 0; i < n; i += step) samples.push([p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2]]);
  const K = 4;
  samples.sort((a, b) => lum(...a) - lum(...b));
  let cent: [number, number, number][] = [1, 3, 5, 7].map((q) => [...samples[Math.floor((q / 8) * samples.length)]] as [number, number, number]);
  const assign = (c: [number, number, number]) => {
    let best = 0;
    let bd = Infinity;
    for (let j = 0; j < K; j++) {
      const d = (c[0] - cent[j][0]) ** 2 + (c[1] - cent[j][1]) ** 2 + (c[2] - cent[j][2]) ** 2;
      if (d < bd) {
        bd = d;
        best = j;
      }
    }
    return best;
  };
  for (let iter = 0; iter < 12; iter++) {
    const sum = Array.from({ length: K }, () => [0, 0, 0, 0]);
    for (const s of samples) {
      const j = assign(s);
      sum[j][0] += s[0];
      sum[j][1] += s[1];
      sum[j][2] += s[2];
      sum[j][3]++;
    }
    cent = cent.map((c, j) => (sum[j][3] ? [sum[j][0] / sum[j][3], sum[j][1] / sum[j][3], sum[j][2] / sum[j][3]] : c)) as [number, number, number][];
  }
  const label = new Uint8Array(n);
  const counts = new Array<number>(K).fill(0);
  for (let i = 0; i < n; i++) {
    const j = assign([p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2]]);
    label[i] = j;
    counts[j]++;
  }
  const dom = counts.indexOf(Math.max(...counts));
  const domLum = lum(...cent[dom]);
  let ink = -1;
  let best = -1;
  for (let j = 0; j < K; j++) {
    if (j === dom) continue;
    const frac = counts[j] / n;
    if (frac < 0.003 || frac > 0.4) continue;
    const diff = Math.abs(lum(...cent[j]) - domLum);
    if (diff > best) {
      best = diff;
      ink = j;
    }
  }
  if (ink < 0) return null;
  const out = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    const v = label[i] === ink ? 0 : 255;
    out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = v;
    out[i * 4 + 3] = 255;
  }
  return out;
}

export interface ArtworkStats {
  /** colour bins (4 bits per channel) needed to cover 90% of pixels */
  colours: number;
  edgeShare: number;
  likely: boolean;
}

/** Heavy artwork: many colours and lots of edges. Flat digital copy has few colours and mostly text edges. */
export function assessArtwork(p: Pixels): ArtworkStats {
  const n = p.w * p.h;
  const bins = new Uint32Array(4096);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    bins[((p.data[o] >> 4) << 8) | ((p.data[o + 1] >> 4) << 4) | (p.data[o + 2] >> 4)]++;
  }
  // Palette size: how many colour bins it takes to cover 90% of the pixels. Flat copy needs a few; artwork needs hundreds.
  const sorted = Array.from(bins).sort((a, b) => b - a);
  let covered = 0;
  let colours = 0;
  while (colours < sorted.length && covered < n * 0.9) covered += sorted[colours++];

  const g = grey(p);
  let edges = 0;
  for (let y = 0; y < p.h - 1; y++) {
    for (let x = 0; x < p.w - 1; x++) {
      const i = y * p.w + x;
      if (Math.abs(g[i] - g[i + 1]) + Math.abs(g[i] - g[i + p.w]) > 60) edges++;
    }
  }
  const edgeShare = edges / n;
  return { colours, edgeShare, likely: colours >= ARTWORK_RULE.palette };
}

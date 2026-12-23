import { describe, expect, it } from 'vitest';
import { assessArtwork, inkMask, sauvolaMask, type Pixels } from '../../src/extract/pixels';

function canvas(w: number, h: number, paint: (x: number, y: number) => [number, number, number]): Pixels {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b] = paint(x, y);
      const o = (y * w + x) * 4;
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      data[o + 3] = 255;
    }
  return { w, h, data };
}

const isInk = (m: Uint8ClampedArray, w: number, x: number, y: number) => m[(y * w + x) * 4] === 0;

describe('pixel modes and artwork check', () => {
  it('sauvola keeps a dark stroke on a uneven background, ink colour plane keeps cream text on blue, and artwork is told apart from flat copy', () => {
    // Uneven background: a left-to-right gradient with a dark vertical stroke at x=50.
    const grad = canvas(120, 60, (x) => {
      const bg = 120 + x;
      return x >= 50 && x <= 52 ? [20, 20, 20] : [bg, bg, bg];
    });
    const s = sauvolaMask(grad);
    expect(isInk(s, 120, 51, 30)).toBe(true);
    expect(isInk(s, 120, 90, 30)).toBe(false);

    // Blue poster with a cream text block in the middle.
    const poster = canvas(160, 100, (x, y) => (x > 40 && x < 120 && y > 40 && y < 60 ? [240, 230, 200] : [30, 60, 140]));
    const ink = inkMask(poster)!;
    expect(isInk(ink, 160, 80, 50)).toBe(true);
    expect(isInk(ink, 160, 10, 10)).toBe(false);

    // Flat two-colour copy is not artwork; a busy multi-colour image is.
    const flat = canvas(200, 100, (x, y) => (x > 20 && x < 180 && y > 30 && y < 40 ? [0, 0, 0] : [255, 255, 255]));
    expect(assessArtwork(flat).likely).toBe(false);
    const hash = (n: number) => (Math.imul(n ^ (n >>> 15), 2654435761) >>> 0) & 255;
    const busy = canvas(200, 100, (x, y) => [hash(x * 7919 + y), hash(x * 104729 + y * 3), hash(x * 31 + y * 65537)]);
    expect(assessArtwork(busy).likely).toBe(true);
  });
});

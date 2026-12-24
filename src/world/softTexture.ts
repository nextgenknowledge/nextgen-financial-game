/**
 * Soft round glows, worked out in numbers rather than painted on a canvas. iPhone and iPad Safari
 * slightly changes the pixels of any canvas it hands back (a privacy measure), and in nearly
 * see-through pixels that shows up as pink and green specks.
 */
import * as THREE from 'three';

type Stop = readonly [at: number, r: number, g: number, b: number, a: number];

function finish(data: Uint8Array, w: number, h: number, srgb: boolean): THREE.DataTexture {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** A square texture fading outward through the stops (0 = where the fade starts, 1 = `outer`). */
export function softDot(size: number, stops: readonly Stop[], { inner = 0, outer = size / 2, srgb = false } = {}): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const mid = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = Math.min(1, Math.max(0, (Math.hypot(x + 0.5 - mid, y + 0.5 - mid) - inner) / (outer - inner)));
      let i = 0;
      while (i < stops.length - 2 && at > stops[i + 1][0]) i++;
      const [a, b] = [stops[i], stops[i + 1]];
      const k = Math.min(1, Math.max(0, (at - a[0]) / (b[0] - a[0])));
      const o = (y * size + x) * 4;
      for (let c = 0; c < 3; c++) data[o + c] = Math.round(a[c + 1] + (b[c + 1] - a[c + 1]) * k);
      data[o + 3] = Math.round((a[4] + (b[4] - a[4]) * k) * 255);
    }
  }
  return finish(data, size, size, srgb);
}

/** White puffs laid over each other, for clouds. */
export function softPuffs(w: number, h: number, puffs: readonly { x: number; y: number; r: number; a: number }[]): THREE.DataTexture {
  const data = new Uint8Array(w * h * 4).fill(255);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let clear = 1;
      for (const p of puffs) clear *= 1 - p.a * Math.max(0, 1 - Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) / p.r);
      // Texture rows run bottom to top, canvas rows top to bottom
      data[((h - 1 - y) * w + x) * 4 + 3] = Math.round((1 - clear) * 255);
    }
  }
  return finish(data, w, h, true);
}

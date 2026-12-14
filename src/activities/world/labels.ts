/** Text painted onto a canvas texture, for signs, screens and floating labels in the sims. */
import * as THREE from 'three';

const FONT = "'Montserrat', 'Nunito', system-ui, sans-serif";

export interface Label {
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
  w: number;
  h: number;
  /** What is drawn now, so it only repaints on a change. */
  key: string;
}

export function makeLabel(w: number, h: number): Label {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { ctx: c.getContext('2d')!, tex, w, h, key: '' };
}

export function paint(l: Label, key: string, draw: (c: CanvasRenderingContext2D) => void) {
  if (l.key === key) return;
  l.key = key;
  l.ctx.clearRect(0, 0, l.w, l.h);
  draw(l.ctx);
  l.tex.needsUpdate = true;
}

export function text(c: CanvasRenderingContext2D, t: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'center', weight = 800, max?: number) {
  c.font = `${weight} ${size}px ${FONT}`;
  c.fillStyle = color;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillText(t, x, y, max);
}

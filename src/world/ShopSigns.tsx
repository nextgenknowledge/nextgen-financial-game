'use client';
/**
 * Every shop name in a city on one texture and one mesh, so a street full of signs is a single
 * draw call. Names come from builders/shopfronts.ts.
 */
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { rt } from '@/engine/runtime';
import { SHOPS, TALL, type ShopName, type ShopSign } from './builders/shopfronts';
import { loadSignFonts } from './signage';

const W = 1024;
const H = 1536;
/** Boards: two columns, 64 px a row. Tall signs: 96 × 384 px along the bottom. */
const ROW = 64;
const TW = 96;
const TH = 384;

const FONT: Record<string, string> = {
  park: '700 38px Georgia, serif',
  london: '700 40px Georgia, "Times New Roman", serif',
  'new-york': '900 40px "Arial Narrow", Impact, sans-serif',
  'hong-kong': '900 34px "Arial Narrow", Arial, sans-serif',
  'san-francisco': '700 38px "Trebuchet MS", Verdana, sans-serif',
  singapore: '800 36px Verdana, Arial, sans-serif',
};
const LOCAL = '"PingFang HK", "Microsoft JhengHei", "Noto Sans CJK TC", "Noto Sans TC", "Heiti TC", sans-serif';

/** Some computers have no font for these characters and would draw empty boxes: leave them out there. */
function canDraw(ch: string) {
  const px = (s: string) => {
    const c = document.createElement('canvas');
    c.width = c.height = 24;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.font = `20px ${LOCAL}`;
    g.fillText(s, 1, 20);
    return g.getImageData(0, 0, 24, 24).data.join();
  };
  return px(ch) !== px('\u{10FFFD}') && px(ch) !== px('\uFFFF');
}

function fit(g: CanvasRenderingContext2D, text: string, font: string, max: number) {
  let size = parseInt(font.match(/(\d+)px/)![1], 10);
  g.font = font;
  while (g.measureText(text).width > max && size > 12) g.font = font.replace(/\d+px/, `${--size}px`);
}

function paint(g: CanvasRenderingContext2D, city: string, local: boolean) {
  g.clearRect(0, 0, W, H);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  (SHOPS[city] ?? SHOPS.park).forEach((s: ShopName, i) => {
    const x = (i % 2) * (W / 2);
    const y = Math.floor(i / 2) * ROW;
    g.fillStyle = s.bg;
    g.fillRect(x, y, W / 2, ROW);
    g.fillStyle = 'rgba(255,255,255,0.10)';
    g.fillRect(x, y, W / 2, 5);
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.fillRect(x, y + ROW - 5, W / 2, 5);
    if (city === 'london' || city === 'park') {
      g.strokeStyle = s.fg;
      g.lineWidth = 2;
      g.strokeRect(x + 9, y + 9, W / 2 - 18, ROW - 18);
    }
    const zh = local && s.local;
    if (zh) {
      g.fillStyle = s.fg;
      g.font = `900 50px ${LOCAL}`;
      g.fillText(zh, x + 100, y + ROW / 2 + 2);
    }
    const cx = x + (zh ? 338 : W / 4);
    fit(g, s.text, FONT[city] ?? FONT.park, zh ? 310 : W / 2 - 50);
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.fillText(s.text, cx + 2, y + ROW / 2 + 4);
    g.fillStyle = s.fg;
    g.fillText(s.text, cx, y + ROW / 2 + 2);
  });
  (TALL[city] ?? TALL.park).forEach((s, i) => {
    const x = i * TW;
    const y = H - TH;
    g.fillStyle = s.bg;
    g.fillRect(x, y, TW, TH);
    g.strokeStyle = s.fg;
    g.lineWidth = 4;
    g.strokeRect(x + 6, y + 6, TW - 12, TH - 12);
    const zh = local && s.local;
    const letters = [...(zh || s.text)];
    const room = zh ? TH - 80 : TH - 30;
    const step = Math.min(zh ? 130 : 78, room / letters.length);
    const size = Math.min(zh ? 72 : 60, step * 0.92);
    g.fillStyle = s.fg;
    g.font = zh ? `900 ${size}px ${LOCAL}` : `900 ${size}px "Arial Narrow", Impact, sans-serif`;
    const y0 = y + (zh ? 14 : 15) + (room - step * letters.length) / 2;
    letters.forEach((ch, k) => g.fillText(ch, x + TW / 2, y0 + step * (k + 0.5)));
    if (zh) {
      fit(g, s.text, '900 24px "Arial Narrow", Arial, sans-serif', TW - 20);
      g.fillText(s.text, x + TW / 2, y + TH - 36);
    }
  });
}

export function ShopSigns({ signs, city }: { signs: ShopSign[]; city: string }) {
  const geo = useMemo(() => {
    const pos: number[] = [];
    const nor: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    signs.forEach((s, k) => {
      const c = Math.cos(s.rotY);
      const n = Math.sin(s.rotY);
      for (const [lx, ly] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        pos.push(s.x + (lx * s.w * c) / 2, s.y + (ly * s.h) / 2, s.z - (lx * s.w * n) / 2);
        nor.push(n, 0, c);
      }
      const [u0, v0, u1, v1] = s.tall
        ? [(s.i * TW) / W, (H - TH) / H, ((s.i + 1) * TW) / W, 1]
        : [((s.i % 2) * W) / 2 / W, (Math.floor(s.i / 2) * ROW) / H, ((s.i % 2) + 1) / 2, ((Math.floor(s.i / 2) + 1) * ROW) / H];
      const e = 0.6 / W;
      uv.push(u0 + e, 1 - v1 + e, u1 - e, 1 - v1 + e, u1 - e, 1 - v0 - e, u0 + e, 1 - v0 - e);
      const o = k * 4;
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  }, [signs]);
  const mat = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d')!;
    const local = city === 'hong-kong' && canDraw('茶');
    paint(g, city, local);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    loadSignFonts().then(() => {
      paint(g, city, local);
      t.needsUpdate = true;
    });
    return new THREE.MeshLambertMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.12 });
  }, [city]);
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => () => {
    mat.map?.dispose();
    mat.dispose();
  }, [mat]);
  useFrame(() => {
    // Lit boxes after dark; Hong Kong's are always switched on
    mat.emissiveIntensity = (city === 'hong-kong' ? 0.3 : 0.12) + Math.max(0, 1 - rt.dayLight) * 0.75;
  });
  if (!signs.length) return null;
  return <mesh geometry={geo} material={mat} />;
}

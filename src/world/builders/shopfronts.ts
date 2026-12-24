/**
 * Street level. Every city fits out its shops its own way: painted timber fronts with gilt names
 * in London, canvas awnings and dark fascias in New York, bright sign boxes and crates spilling
 * onto the pavement in Hong Kong, tiled stall risers in San Francisco, boards hung in the
 * five-foot way in Singapore and striped village shops in the park.
 *
 * Names are painted into one texture per city (ShopSigns.tsx), so a street full of shops costs a
 * single draw call. All names are made up.
 */
import * as THREE from 'three';
import { cylinder, sphere } from '@/engine/voxel';
import type { Rng } from '@/game/rng';
import { Frame, shade, type Builders } from './buildings';

type Goods = 'grocer' | 'bakery' | 'books' | 'fashion' | 'cafe' | 'gadget' | 'roast' | 'pharmacy';
export interface ShopName {
  text: string;
  /** Local-language name beside it, where the city would have one. */
  local?: string;
  goods: Goods;
  bg: string;
  fg: string;
}

export const SHOPS: Record<string, ShopName[]> = {
  park: [
    { text: 'Meadow Bakery', goods: 'bakery', bg: '#7a3b2e', fg: '#f6e7c4' },
    { text: 'The Book Nook', goods: 'books', bg: '#24453a', fg: '#f0dca0' },
    { text: 'Lakeside Tea Room', goods: 'cafe', bg: '#2f4f6a', fg: '#f4ead0' },
    { text: 'Orchard Greens', goods: 'grocer', bg: '#3f6236', fg: '#f6efcf' },
    { text: 'Thimble & Thread', goods: 'fashion', bg: '#6a3a56', fg: '#f4e2ea' },
    { text: 'Village Chemist', goods: 'pharmacy', bg: '#e9efe6', fg: '#2f6a4a' },
  ],
  'new-york': [
    { text: 'CORNER DELI', goods: 'grocer', bg: '#1f5a36', fg: '#fff3c4' },
    { text: 'BIG SLICE PIZZA', goods: 'bakery', bg: '#b3261e', fg: '#ffffff' },
    { text: 'BAGELS ALL DAY', goods: 'bakery', bg: '#e0a22a', fg: '#1c1a18' },
    { text: 'UPTOWN SHOES', goods: 'fashion', bg: '#18191c', fg: '#f4f1ea' },
    { text: 'LUCKY LAUNDROMAT', goods: 'gadget', bg: '#1f4f8a', fg: '#ffffff' },
    { text: 'BROWNSTONE BOOKS', goods: 'books', bg: '#4a2a1e', fg: '#e9cf94' },
    { text: 'STOOP COFFEE', goods: 'cafe', bg: '#23272b', fg: '#f0b04a' },
    { text: 'HARDWARE & KEYS', goods: 'gadget', bg: '#d0562a', fg: '#fff6e0' },
    { text: 'CROSSTOWN DRUGS', goods: 'pharmacy', bg: '#f2efe6', fg: '#b3261e' },
    { text: 'LATE NIGHT DINER', goods: 'cafe', bg: '#8a1f2a', fg: '#ffe9b0' },
    { text: 'VINYL CELLAR', goods: 'gadget', bg: '#2a1f3a', fg: '#ff9ac0' },
    { text: 'FLOWERS 24 HRS', goods: 'grocer', bg: '#2f6a4a', fg: '#ffd9e6' },
  ],
  london: [
    { text: 'Hartley & Sons', goods: 'fashion', bg: '#1f2f28', fg: '#dcb860' },
    { text: 'The Tea Merchant', goods: 'cafe', bg: '#5a1a24', fg: '#e8c878' },
    { text: 'Penrose Books', goods: 'books', bg: '#16263f', fg: '#e8d5a0' },
    { text: 'Bramble & Rye', goods: 'bakery', bg: '#e9dfc6', fg: '#3a2f26' },
    { text: 'Fishmonger & Co', goods: 'grocer', bg: '#2a5f74', fg: '#f4ecd6' },
    { text: 'Umbrellas & Canes', goods: 'fashion', bg: '#17181a', fg: '#dcb860' },
    { text: 'Apothecary', goods: 'pharmacy', bg: '#2f4a3a', fg: '#e8d5a0' },
    { text: 'Greengrocer', goods: 'grocer', bg: '#34562f', fg: '#f4ecd6' },
    { text: 'Fish & Chips', goods: 'roast', bg: '#1f4f8a', fg: '#ffffff' },
    { text: 'Marlowe Tailors', goods: 'fashion', bg: '#2a2030', fg: '#d9c08a' },
    { text: 'Pie & Mash', goods: 'bakery', bg: '#6b2420', fg: '#f6e6c0' },
    { text: 'Clocks & Watches', goods: 'gadget', bg: '#3a2c20', fg: '#e8c878' },
  ],
  'hong-kong': [
    { text: 'TEA HOUSE', local: '茶樓', goods: 'cafe', bg: '#a81f1f', fg: '#ffe27a' },
    { text: 'NOODLES', local: '麵家', goods: 'roast', bg: '#f0c020', fg: '#a01818' },
    { text: 'GOLD', local: '金行', goods: 'gadget', bg: '#7a1414', fg: '#ffd54a' },
    { text: 'ROAST MEATS', local: '燒臘', goods: 'roast', bg: '#e8e2d0', fg: '#b01f1f' },
    { text: 'HERBAL TEA', local: '涼茶', goods: 'pharmacy', bg: '#1f6a44', fg: '#ffffff' },
    { text: 'BAKERY', local: '餅店', goods: 'bakery', bg: '#e86a2a', fg: '#fff6e0' },
    { text: 'PHARMACY', local: '藥房', goods: 'pharmacy', bg: '#ffffff', fg: '#c01f1f' },
    { text: 'DRIED SEAFOOD', local: '海味', goods: 'grocer', bg: '#1f4f8a', fg: '#ffe27a' },
    { text: 'FRUIT', local: '生果', goods: 'grocer', bg: '#2f8a3a', fg: '#ffffff' },
    { text: 'PHONE REPAIR', local: '手機', goods: 'gadget', bg: '#17a0b0', fg: '#ffffff' },
    { text: 'TAILOR', local: '洋服', goods: 'fashion', bg: '#241f3a', fg: '#ffd54a' },
    { text: 'CONGEE', local: '粥', goods: 'cafe', bg: '#f4ecd0', fg: '#1f6a44' },
    { text: 'TOYS', local: '玩具', goods: 'gadget', bg: '#d83a7a', fg: '#ffffff' },
    { text: 'STATIONERY', local: '文具', goods: 'books', bg: '#2a6fb0', fg: '#ffffff' },
  ],
  'san-francisco': [
    { text: 'Fogline Coffee', goods: 'cafe', bg: '#1f4a4a', fg: '#f6d9a0' },
    { text: 'Sourdough Co-op', goods: 'bakery', bg: '#d98a3a', fg: '#fff6e4' },
    { text: 'Hilltop Records', goods: 'gadget', bg: '#5a2a6a', fg: '#ffd27a' },
    { text: 'City Beacon Books', goods: 'books', bg: '#20355a', fg: '#ffe9b8' },
    { text: 'Taqueria del Sol', goods: 'roast', bg: '#c23b2e', fg: '#ffe27a' },
    { text: 'Second Bloom Vintage', goods: 'fashion', bg: '#e88aa0', fg: '#3a1f2a' },
    { text: 'Bayside Bikes', goods: 'gadget', bg: '#2a8aa0', fg: '#ffffff' },
    { text: 'Golden Dumpling', goods: 'cafe', bg: '#a81f1f', fg: '#ffd54a' },
    { text: 'Farm Stand', goods: 'grocer', bg: '#4a7a3a', fg: '#fff6d8' },
    { text: 'Surf & Wax', goods: 'fashion', bg: '#f2c14a', fg: '#1f4a5a' },
    { text: 'Corner Pharmacy', goods: 'pharmacy', bg: '#eef4f0', fg: '#2a6a5a' },
  ],
  singapore: [
    { text: 'KOPI & TOAST', goods: 'cafe', bg: '#5a2f1a', fg: '#ffdf9a' },
    { text: 'NASI LEMAK', goods: 'roast', bg: '#2f7a4a', fg: '#ffffff' },
    { text: 'ORCHID FLORIST', goods: 'grocer', bg: '#a83a7a', fg: '#ffffff' },
    { text: 'BATIK HOUSE', goods: 'fashion', bg: '#1f5a8a', fg: '#ffe2a0' },
    { text: 'SPICE TRADER', goods: 'grocer', bg: '#c9622a', fg: '#fff3d8' },
    { text: 'SATAY CORNER', goods: 'roast', bg: '#a82a1f', fg: '#ffe27a' },
    { text: 'KUEH & CAKES', goods: 'bakery', bg: '#e87a9a', fg: '#ffffff' },
    { text: 'OLD TOWN BOOKS', goods: 'books', bg: '#1f4a44', fg: '#f4e2b0' },
    { text: 'TROPICAL FRUIT', goods: 'grocer', bg: '#f0b52a', fg: '#1f4a2a' },
    { text: 'GADGET MART', goods: 'gadget', bg: '#1f9ab0', fg: '#ffffff' },
    { text: 'CLINIC & PHARMACY', goods: 'pharmacy', bg: '#ffffff', fg: '#1f7a5a' },
  ],
};
/** Names for the tall signs (one column of letters). */
export const TALL: Record<string, ShopName[]> = {
  'new-york': [
    { text: 'HOTEL', goods: 'cafe', bg: '#1b1c20', fg: '#ff6a5a' },
    { text: 'DINER', goods: 'cafe', bg: '#7a1f24', fg: '#ffe9b0' },
    { text: 'PIZZA', goods: 'bakery', bg: '#1f4a2f', fg: '#ffffff' },
    { text: 'JAZZ', goods: 'cafe', bg: '#1f2a5a', fg: '#ffd54a' },
    { text: 'LOANS', goods: 'cafe', bg: '#e0a22a', fg: '#1c1a18' },
  ],
  'hong-kong': [
    { text: 'TEA', local: '茶樓', goods: 'cafe', bg: '#b01f1f', fg: '#ffe27a' },
    { text: 'GOLD', local: '金飾', goods: 'gadget', bg: '#d9a01f', fg: '#7a1010' },
    { text: 'HOTEL', local: '酒店', goods: 'cafe', bg: '#1b1430', fg: '#ff6ac0' },
    { text: 'NOODLE', local: '麵家', goods: 'cafe', bg: '#1f7a4a', fg: '#fff27a' },
    { text: 'PAWN', local: '押', goods: 'gadget', bg: '#1f3f8a', fg: '#ff7a5a' },
    { text: 'SPA', local: '足浴', goods: 'cafe', bg: '#6a1f6a', fg: '#ffd0f0' },
    { text: 'HERBS', local: '藥材', goods: 'pharmacy', bg: '#f4ecd6', fg: '#b01f1f' },
    { text: 'MUSIC', local: '唱片', goods: 'gadget', bg: '#101a2a', fg: '#5affea' },
    { text: 'SEAFOOD', local: '海鮮', goods: 'roast', bg: '#e8541f', fg: '#ffffff' },
    { text: 'OPTICAL', local: '眼鏡', goods: 'gadget', bg: '#ffffff', fg: '#1f4f9a' },
  ],
  singapore: [
    { text: 'KOPI', goods: 'cafe', bg: '#7a2f1a', fg: '#ffe2a0' },
    { text: 'HOTEL', goods: 'cafe', bg: '#14524a', fg: '#ffffff' },
    { text: 'LAKSA', goods: 'cafe', bg: '#d9622a', fg: '#ffffff' },
  ],
  'san-francisco': [
    { text: 'TACOS', goods: 'roast', bg: '#c23b2e', fg: '#ffe27a' },
    { text: 'BOOKS', goods: 'books', bg: '#20355a', fg: '#ffe9b8' },
    { text: 'THEATRE', goods: 'cafe', bg: '#2a1f4a', fg: '#ff9a6a' },
    { text: 'MOTEL', goods: 'cafe', bg: '#1f7a7a', fg: '#fff2b0' },
  ],
  london: [
    { text: 'TAILORS', goods: 'fashion', bg: '#1f2f28', fg: '#dcb860' },
    { text: 'THEATRE', goods: 'cafe', bg: '#5a1a24', fg: '#ffe2a0' },
  ],
  park: [{ text: 'CAFE', goods: 'cafe', bg: '#24453a', fg: '#f0dca0' }],
};

/** One painted name on the street: which name (index into SHOPS or TALL), where and how big. */
export interface ShopSign {
  city: string;
  tall: boolean;
  i: number;
  x: number;
  y: number;
  z: number;
  rotY: number;
  w: number;
  h: number;
}

const choose = <T,>(rng: Rng, xs: readonly T[]) => xs[Math.floor(rng.next() * xs.length) % xs.length];
const AWNINGS: Record<string, string[]> = {
  park: ['#a8432f', '#2f6a5a', '#c9952a', '#2f5f9a'],
  'new-york': ['#1f4a36', '#7a1f24', '#1f2f4f', '#2a2c30', '#b3562a'],
  london: ['#24402f', '#1f2c4a', '#5a1a24', '#d9cba8'],
  'hong-kong': ['#2f7a5a', '#c9502a', '#2a5f9a', '#c9a22a'],
  'san-francisco': ['#e07a4a', '#2a7a7a', '#d9b24a', '#5a7ab0'],
  singapore: ['#d9502a', '#2f8a5a', '#e0b02a', '#2f7fa8'],
};

/** Sloping canvas awning, plain or striped, with a scalloped edge. */
export function awning(f: Frame, x: number, y: number, z: number, w: number, color: string, stripe?: string, reach = 1.3) {
  const n = Math.max(2, Math.round(w / 0.55));
  const drop = 0.5;
  const tilt = Math.atan2(drop, reach);
  for (let i = 0; i < n; i++) {
    const c = stripe && i % 2 ? stripe : color;
    const ax = x - w / 2 + (w / n) * (i + 0.5);
    f.geom(new THREE.BoxGeometry(w / n + 0.01, 0.06, Math.hypot(reach, drop)), ax, y - drop / 2, z + reach / 2, c, tilt);
    f.block(ax, y - drop - 0.24, z + reach, w / n + 0.01, i % 2 ? 0.2 : 0.26, 0.04, shade(c, 0.88), 'fine');
  }
  for (const s of [-1, 1]) f.block(x + s * (w / 2 - 0.05), y - drop - 0.02, z + reach / 2, 0.04, 0.04, reach, '#2b2d30', 'fine');
}

function sign(f: Frame, b: Builders, city: string, tall: boolean, i: number, x: number, y: number, z: number, w: number, h: number, rot = 0) {
  const [wx, wz] = f.world(x, z);
  b.shopSigns.push({ city, tall, i, x: wx, y, z: wz, rotY: f.rot + rot, w, h });
}

/** Tall sign hung out over the pavement on a steel arm, lettered on both faces. */
export function hangingSign(f: Frame, b: Builders, city: string, x: number, y: number, z: number, rng: Rng, h = 3.4, reach = 1.2) {
  const list = TALL[city] ?? TALL.park;
  const i = Math.floor(rng.next() * list.length);
  const w = h * 0.26;
  const zc = z + reach + w / 2 - 0.5;
  f.block(x, y - h / 2 - 0.06, zc, 0.2, h + 0.12, w + 0.12, '#2a2c30');
  for (const yy of [y + h / 2 - 0.3, y - h / 2 + 0.3]) f.block(x, yy, z + (zc - z) / 2, 0.08, 0.08, zc - z, '#4a4f55');
  for (const s of [1, -1]) sign(f, b, city, true, i, x + s * 0.115, y, zc, w, h, (s * Math.PI) / 2);
}

/** Big sign on a frame reaching out over the road, the way Hong Kong's main streets had them. */
export function streetSign(f: Frame, b: Builders, city: string, x: number, y: number, z: number, rng: Rng, w = 4.4, h = 1.5) {
  const list = SHOPS[city] ?? SHOPS.park;
  const i = Math.floor(rng.next() * list.length);
  const steel = '#5a5f66';
  f.block(x, y - h / 2 - 0.08, z + 0.5 + w / 2, 0.24, h + 0.16, w + 0.16, list[i].bg);
  f.block(x, y + h / 2 + 0.25, z + w / 2, 0.1, 0.1, w + 0.8, steel);
  f.block(x, y - h / 2 - 0.35, z + w / 2, 0.1, 0.1, w + 0.8, steel);
  f.geom(new THREE.BoxGeometry(0.05, 0.05, w * 0.9), x, y + h / 2 + 1.1, z + w * 0.38, steel, 0.42, 0, 0, 1, 'fine');
  for (const s of [1, -1]) sign(f, b, city, false, i, x + s * 0.135, y, z + 0.5 + w / 2, w, h, (s * Math.PI) / 2);
}

/** Crates of fruit and veg stacked on a stepped stand. */
export function produce(f: Frame, x: number, z: number, w: number, rng: Rng) {
  const cols = ['#d8452a', '#f0a52a', '#7fae3a', '#f2d23a', '#8a3a5a', '#4f8a3a', '#e87a3a'];
  const n = Math.max(1, Math.floor(w / 0.75));
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < n; i++) {
      const cx = x - w / 2 + (w / n) * (i + 0.5);
      const y = 0.16 + (1 - row) * 0.32;
      f.tb(cx, y, z + row * 0.52, w / n - 0.06, 0.4, 0.5, '#b08a5a', 'wood', 'wood');
      const c = choose(rng, cols);
      f.block(cx, y + 0.36, z + row * 0.52, w / n - 0.14, 0.1, 0.42, c);
      for (let k = 0; k < 4; k++) f.geom(sphere(0.09, 5, 4), cx + rng.range(-0.2, 0.2), y + 0.49, z + row * 0.52 + rng.range(-0.14, 0.14), shade(c, rng.range(0.85, 1.2)), 0, 0, 0, 1, 'fine');
    }
}

/** Café table with two chairs, and a parasol now and then. */
export function cafeTable(f: Frame, x: number, z: number, rng: Rng, color: string) {
  f.geom(cylinder(0.38, 0.38, 0.05, 10), x, 0.9, z, '#efe9dc');
  f.geom(cylinder(0.04, 0.05, 0.72, 6), x, 0.54, z, '#2b2d30');
  for (const s of [-1, 1]) {
    f.block(x + s * 0.68, 0.56, z, 0.4, 0.05, 0.4, color);
    f.block(x + s * 0.87, 0.6, z, 0.05, 0.44, 0.4, color);
    for (const k of [-0.16, 0.16]) f.block(x + s * 0.68 + k, 0.16, z, 0.04, 0.4, 0.34, '#2b2d30', 'fine');
  }
  if (rng.chance(0.45)) {
    f.geom(cylinder(0.03, 0.03, 2.2, 5), x, 1.9, z, '#c9c4b8');
    f.geom(new THREE.ConeGeometry(1.15, 0.42, 8), x, 2.95, z, color);
  }
}

/** Window box or hanging basket of flowers. */
export function flowers(f: Frame, x: number, y: number, z: number, w: number, rng: Rng) {
  f.block(x, y, z, w, 0.2, 0.26, '#5a4030', 'fine');
  const cols = ['#e8506a', '#f6c23a', '#ffffff', '#b05ac0', '#f08a4a'];
  const n = Math.max(2, Math.round(w / 0.22));
  for (let i = 0; i < n; i++) f.geom(sphere(0.13, 5, 4), x - w / 2 + (w / n) * (i + 0.5), y + 0.27, z + rng.range(-0.05, 0.08), i % 2 ? '#4a7a3a' : choose(rng, cols), 0, 0, 0, 1, 'fine', i % 2 ? 'leaves' : undefined);
}

/**
 * One shop on a wall. The wall's street face is at `z` in the frame; the shop spans `w` metres
 * round `x` and stands 3.9 m tall. Returns the height the building carries on from.
 */
export function shopfront(f: Frame, b: Builders, city: string, x: number, z: number, w: number, rng: Rng, o: { furniture?: boolean; i?: number } = {}) {
  const list = SHOPS[city] ?? SHOPS.park;
  const i = o.i ?? Math.floor(rng.next() * list.length);
  const shop = list[i];
  const layer = `shop-${shop.goods}`;
  const furniture = o.furniture ?? true;
  const aw = AWNINGS[city] ?? AWNINGS.park;
  const doorW = w > 3.4 ? 1.15 : 0;
  const side = rng.chance(0.5) ? 1 : -1;
  const winW = w - doorW - 0.7;
  const wx = x - (side * doorW) / 2;
  const dx = x + side * (w / 2 - 0.35 - doorW / 2);
  const frame = city === 'new-york' ? '#2f3236' : city === 'london' || city === 'park' ? shop.bg : city === 'san-francisco' ? '#f0e8d8' : city === 'hong-kong' ? '#b9bcc0' : '#6a4a34';
  // Glazing, door and the piers either side
  f.tb(wx, 0.3, z + 0.02, winW, 2.62, 0.16, frame, layer, 'wood');
  if (doorW) {
    f.block(dx, 0.16, z + 0.02, doorW, 2.76, 0.12, shade(frame, 0.8));
    f.tb(dx, 0.3, z + 0.05, doorW - 0.24, 2.45, 0.12, shade(frame, 0.95), layer);
    f.block(dx - side * (doorW / 2 - 0.24), 1.1, z + 0.14, 0.05, 0.5, 0.06, '#c9a24a', 'fine');
    f.tb(dx, 0.1, z + 0.35, doorW + 0.3, 0.12, 0.6, '#b9b2a2', 'stone', 'stone');
  }
  const pier = city === 'new-york' ? '#5a4a40' : city === 'singapore' ? '#f4efe4' : shade(frame, 0.9);
  for (const s of [-1, 1]) f.tb(x + s * (w / 2 - 0.16), 0.1, z + 0.1, 0.32, 3.2, 0.34, pier, city === 'new-york' ? 'brick' : 'stucco');
  const signW = Math.min(w - 0.5, 5.6);
  switch (city) {
    case 'london':
    case 'park': {
      // Timber fascia between carved brackets, cornice above, brass lamps over the name
      f.block(x, 2.98, z + 0.16, w - 0.1, 0.78, 0.3, shop.bg);
      f.block(x, 3.74, z + 0.22, w + 0.06, 0.16, 0.5, shade(shop.bg, 1.25));
      for (const s of [-1, 1]) f.block(x + s * (w / 2 - 0.16), 2.9, z + 0.26, 0.3, 0.92, 0.42, shade(shop.bg, 1.15));
      sign(f, b, city, false, i, x, 3.36, z + 0.325, signW, signW * 0.125);
      for (let k = -1; k <= 1; k++) f.block(x + (k * signW) / 3, 3.9, z + 0.62, 0.08, 0.08, 0.34, '#c9a24a', 'fine');
      if (city === 'park' || rng.chance(0.4)) awning(f, x, 2.96, z + 0.3, w - 0.5, choose(rng, aw), '#f4efe2', 1.1);
      else if (rng.chance(0.6)) hangingSign(f, b, city, x - side * (w / 2 - 0.1), 4.9, z, rng, 1.7, 0.5);
      if (furniture) {
        for (const s of [-1, 1]) f.geom(sphere(0.34, 7, 5), x + s * (w / 2 - 0.3), 0.95, z + 0.65, '#3a6a34', 0, 0, 0, 1, 'fine', 'leaves');
        for (const s of [-1, 1]) f.geom(cylinder(0.22, 0.17, 0.5, 8), x + s * (w / 2 - 0.3), 0.41, z + 0.65, '#8a5a44', 0, 0, 0, 1, 'fine');
      }
      break;
    }
    case 'new-york': {
      f.block(x, 2.95, z + 0.14, w - 0.1, 0.85, 0.26, shop.bg);
      sign(f, b, city, false, i, x, 3.38, z + 0.275, signW, signW * 0.125);
      // Rolled-up security gate, then a canvas awning
      f.block(x, 3.8, z + 0.2, w - 0.2, 0.26, 0.36, '#8a8f96');
      if (rng.chance(0.62)) awning(f, x, 3.0, z + 0.28, w - 0.5, choose(rng, aw), undefined, 1.35);
      if (rng.chance(0.35)) hangingSign(f, b, city, x - side * (w / 2), 5.4, z, rng, 2.6, 0.7);
      break;
    }
    case 'hong-kong': {
      // Bright sign box taller than the shop is deep, tin canopy, strip lights
      f.block(x, 2.95, z + 0.35, w - 0.12, 1.15, 0.7, shop.bg);
      sign(f, b, city, false, i, x, 3.53, z + 0.715, Math.min(w - 0.3, 6), Math.min(w - 0.3, 6) * 0.17);
      f.block(x, 2.86, z + 0.5, w - 0.5, 0.06, 0.12, '#fff6dc', 'neon');
      f.tb(x, 2.7, z + 0.95, w - 0.2, 0.07, 1.6, choose(rng, aw), 'metal', 'metal');
      break;
    }
    case 'san-francisco': {
      f.tb(x, 0.1, z + 0.12, w - 0.4, 0.55, 0.16, choose(rng, ['#2a6a7a', '#c96a3a', '#4a7a5a', '#d9a94a']), 'tactile');
      f.block(x, 2.98, z + 0.2, w - 0.06, 0.8, 0.4, shop.bg);
      sign(f, b, city, false, i, x, 3.38, z + 0.41, signW, signW * 0.125);
      f.block(x, 3.78, z + 0.45, w + 0.04, 0.12, 0.9, '#f0e8d8');
      if (rng.chance(0.5)) awning(f, x, 2.98, z + 0.4, w - 0.5, choose(rng, aw), rng.chance(0.5) ? '#fbf6ea' : undefined, 1.2);
      if (rng.chance(0.35)) hangingSign(f, b, city, x - side * (w / 2 - 0.1), 5.2, z, rng, 2.6, 0.6);
      break;
    }
    default: {
      // Singapore: painted board hung from the beam, louvred fanlight above the glass
      f.block(x, 2.95, z + 0.1, w - 0.3, 0.75, 0.16, shop.bg);
      sign(f, b, city, false, i, x, 3.33, z + 0.185, signW, signW * 0.125);
      for (let k = 0; k < 5; k++) f.block(x, 3.72 + k * 0.07, z + 0.1, w - 0.4, 0.03, 0.12, '#2f6a5a', 'fine');
    }
  }
  if (!furniture) return 3.9;
  // What spills out onto the pavement
  const out = z + (city === 'hong-kong' ? 0.75 : 0.62);
  if (shop.goods === 'grocer') produce(f, wx, out, Math.min(winW, 3.4), rng);
  else if (shop.goods === 'cafe' && rng.chance(0.7)) cafeTable(f, wx, z + 1.15, rng, choose(rng, aw));
  else if (rng.chance(0.4)) {
    // Folding board on the pavement
    f.block(wx + winW * 0.3, 0.16, z + 1.2, 0.6, 0.95, 0.08, '#3a2c20', 'fine');
    f.block(wx + winW * 0.3, 0.3, z + 1.25, 0.48, 0.68, 0.02, '#20302a', 'fine');
  }
  return 3.9;
}

/** A row of shops along a wall `w` metres long. */
export function shopRow(f: Frame, b: Builders, city: string, z: number, w: number, rng: Rng, unit = 4.8, furniture = true) {
  const n = Math.max(1, Math.round(w / unit));
  const list = SHOPS[city] ?? SHOPS.park;
  const first = Math.floor(rng.next() * list.length);
  for (let k = 0; k < n; k++) shopfront(f, b, city, -w / 2 + (w / n) * (k + 0.5), z, w / n - 0.05, rng, { i: (first + k * 5) % list.length, furniture });
}

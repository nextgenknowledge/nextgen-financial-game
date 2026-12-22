/**
 * Earnings Desk's corner office, forty floors up. Unlike the voxel city this room is seen from a
 * metre away, so it uses rounded edges, physically based materials and painted textures. Static
 * parts are merged per material to keep draw calls low.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { makeRng, type Rng } from '@/game/rng';

/** The middle monitor's glass: centre and size. The terminal page is laid exactly over it. */
export const SCREEN = { x: 0, y: 1.66, z: -0.3, w: 2.72, h: 1.52 };
export const SIDE = { w: 1.66, h: 0.98 };
export const SIDES: { x: number; y: number; z: number; ry: number }[] = [
  { x: -2.28, y: 1.5, z: 0.16, ry: 0.52 },
  { x: 2.28, y: 1.5, z: 0.16, ry: -0.52 },
];
const TOP = 0.78; // desk surface

export function painted(w: number, h: number, draw: (c: CanvasRenderingContext2D, r: Rng) => void, seed = 1): THREE.CanvasTexture {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  draw(el.getContext('2d')!, makeRng(seed));
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Long walnut grain: thousands of faint strokes that wander together. */
export const walnut = () =>
  painted(1024, 512, (c, r) => {
    c.fillStyle = '#5b3a24';
    c.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 900; i++) {
      const y = r.next() * 512;
      const a = r.next() * 0.16;
      c.strokeStyle = r.chance(0.55) ? `rgba(34,18,9,${a})` : `rgba(156,104,62,${a})`;
      c.lineWidth = 0.5 + r.next() * 2;
      c.beginPath();
      c.moveTo(0, y);
      for (let x = 0; x <= 1024; x += 64) c.lineTo(x, y + Math.sin(x * 0.006 + y * 0.02) * 9);
      c.stroke();
    }
  });
const carpet = () =>
  painted(256, 256, (c, r) => {
    c.fillStyle = '#34383c';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = r.chance(0.5) ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.12)';
      c.fillRect(r.next() * 256, r.next() * 256, 1.4, 3);
    }
  });

/** Eight bays by eight floors of one kind of building, each window its own shade. */
export function facade(kind: number) {
  return painted(
    512,
    512,
    (c, r) => {
      const wall = ['#73899a', '#a3957f', '#86695c'][kind];
      c.fillStyle = wall;
      c.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++) {
          const X = x * 64;
          const Y = y * 64;
          const pad = kind === 0 ? [2, 10, 60, 50] : kind === 1 ? [16, 10, 32, 44] : [12, 12, 40, 38];
          const g = c.createLinearGradient(X, Y, X + 30, Y + 64);
          const lit = r.chance(0.05);
          const k = r.range(0.75, 1.15);
          if (lit) {
            g.addColorStop(0, '#ffe2a6');
            g.addColorStop(1, '#d9a458');
          } else {
            g.addColorStop(0, new THREE.Color(kind === 0 ? '#6f96b4' : '#4f6474').multiplyScalar(k).getStyle());
            g.addColorStop(0.5, new THREE.Color(kind === 0 ? '#9cc0d8' : '#6b8294').multiplyScalar(k).getStyle());
            g.addColorStop(1, new THREE.Color('#2c3d4a').multiplyScalar(k).getStyle());
          }
          c.fillStyle = g;
          c.fillRect(X + pad[0], Y + pad[1], pad[2], pad[3]);
          if (r.chance(0.35)) {
            // A blind pulled part way
            c.fillStyle = 'rgba(232,226,210,0.55)';
            c.fillRect(X + pad[0], Y + pad[1], pad[2], pad[3] * r.range(0.2, 0.6));
          }
          c.fillStyle = 'rgba(0,0,0,0.28)';
          c.fillRect(X + pad[0], Y + pad[1], pad[2], 3);
          if (kind > 0) {
            c.fillStyle = 'rgba(255,255,255,0.22)';
            c.fillRect(X + pad[0] - 3, Y + pad[1] + pad[3], pad[2] + 6, 4);
            c.fillStyle = 'rgba(20,24,28,0.7)';
            c.fillRect(X + pad[0] + pad[2] / 2 - 1.5, Y + pad[1], 3, pad[3]);
          }
        }
    },
    kind + 3,
  );
}

/** Long swells, as a bump map for open water. */
export const swells = () =>
  painted(256, 256, (x, r) => {
    x.fillStyle = '#808080';
    x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 420; i++) {
      const X = r.next() * 256;
      const Y = r.next() * 256;
      x.strokeStyle = r.chance(0.5) ? `rgba(255,255,255,${r.range(0.04, 0.2)})` : `rgba(0,0,0,${r.range(0.04, 0.2)})`;
      x.lineWidth = r.range(1, 3);
      for (const [a, b] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256]]) {
        x.beginPath();
        x.ellipse(X + a, Y + b, r.range(8, 26), 3, 0.25, Math.PI, Math.PI * 2);
        x.stroke();
      }
    }
  }, 4);

/** Collects geometry per material, then merges each into one mesh. */
export class Kit {
  parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  /** `plain` drops rounded corners, for low quality. */
  constructor(private plain = false) {}
  put(mat: THREE.Material, g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    const geo = g.index ? g.toNonIndexed() : g;
    geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    const list = this.parts.get(mat);
    if (list) list.push(geo);
    else this.parts.set(mat, [geo]);
  }
  box(mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, round = 0, rx = 0, ry = 0, rz = 0) {
    this.put(mat, round && !this.plain ? new RoundedBoxGeometry(w, h, d, 3, round) : new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
  }
  meshes(shadow: boolean): THREE.Mesh[] {
    return [...this.parts].map(([mat, list]) => {
      const m = new THREE.Mesh(mergeGeometries(list), mat);
      m.castShadow = shadow;
      m.receiveShadow = shadow;
      return m;
    });
  }
}

/** Soft studio reflections for polished wood and brass. */
export function studioLight(gl: THREE.WebGLRenderer, keep: <T extends { dispose: () => void }>(t: T) => T): THREE.Texture {
  const pm = new THREE.PMREMGenerator(gl);
  const target = keep(pm.fromScene(new RoomEnvironment(), 0.04));
  pm.dispose();
  return target.texture;
}

export interface Office {
  room: THREE.Group;
  city: THREE.Mesh[];
  sky: THREE.Mesh;
  /** Cheap handles the scene tints through the day. */
  cityMats: THREE.MeshBasicMaterial[];
  skyMat: THREE.ShaderMaterial;
  lampMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function buildOffice(gl: THREE.WebGLRenderer, fancy: boolean): Office {
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(t: T) => (trash.push(t), t);
  const env = fancy ? studioLight(gl, keep) : null;
  const mat = (color: string, rough: number, metal = 0, o: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    keep(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMap: env, envMapIntensity: 0.55, fog: false, ...o }));
  const woodTex = keep(walnut());
  const carpetTex = keep(carpet());
  carpetTex.repeat.set(1.2, 1.2);
  const wood = mat('#c9b7a8', 0.42, 0, { map: woodTex });
  const panel = mat('#8a7766', 0.6, 0, { map: woodTex });
  const black = mat('#17191b', 0.45, 0.2);
  const gloss = mat('#0c0d0e', 0.12, 0.1);
  const steel = mat('#8d9297', 0.28, 0.9);
  const brass = mat('#c79a45', 0.25, 0.95);
  const wall = mat('#4a5256', 0.95);
  const white = mat('#a8a397', 0.6);
  const paper = mat('#aaa598', 0.95);
  const leather = mat('#4b2a1c', 0.5);
  const leaf = mat('#3f6b3a', 0.7);
  const cream = mat('#a39b8a', 0.45);
  const red = mat('#8f2f26', 0.5);
  const floor = mat('#b9bdc0', 1, 0, { map: carpetTex });
  const lampMat = mat('#fff1d0', 0.6, 0, { emissive: new THREE.Color('#ffce85'), emissiveIntensity: 1.6 });
  const led = keep(new THREE.MeshBasicMaterial({ color: '#eaa53a', fog: false }));

  const k = new Kit();
  // Desk: a thick walnut slab on steel legs, leather mat
  k.box(wood, 0, TOP - 0.045, 0.3, 6.2, 0.09, 1.9, 0.03);
  for (const x of [-2.8, 2.8]) k.box(black, x, 0.36, 0.3, 0.08, 0.72, 1.5);
  k.box(panel, 0, 0.42, -0.45, 5.5, 0.5, 0.05);
  k.box(leather, 0, TOP + 0.006, 0.72, 1.5, 0.012, 0.62, 0.005);
  // Middle monitor
  k.box(black, SCREEN.x, SCREEN.y, SCREEN.z - 0.045, SCREEN.w + 0.07, SCREEN.h + 0.08, 0.07, 0.025);
  k.box(steel, 0, 1.15, SCREEN.z - 0.16, 0.16, 0.8, 0.06, 0.02);
  k.box(steel, 0, TOP + 0.012, SCREEN.z - 0.08, 0.95, 0.024, 0.42, 0.01);
  k.box(led, SCREEN.w / 2 - 0.05, SCREEN.y - SCREEN.h / 2 - 0.022, SCREEN.z - 0.008, 0.03, 0.008, 0.004);
  for (const s of SIDES) {
    const back = 0.045;
    k.box(black, s.x - Math.sin(s.ry) * back, s.y, s.z - Math.cos(s.ry) * back, SIDE.w + 0.06, SIDE.h + 0.07, 0.06, 0.02, 0, s.ry);
    k.box(steel, s.x - Math.sin(s.ry) * 0.12, 1.02, s.z - Math.cos(s.ry) * 0.12, 0.1, 0.5, 0.05, 0.015, 0, s.ry);
    k.box(steel, s.x - Math.sin(s.ry) * 0.06, TOP + 0.01, s.z - Math.cos(s.ry) * 0.06, 0.55, 0.02, 0.3, 0.008, 0, s.ry);
  }
  // Keyboard with every key, mouse
  k.box(black, -0.08, TOP + 0.022, 0.68, 0.92, 0.022, 0.32, 0.008, 0.04);
  const key = new RoundedBoxGeometry(0.047, 0.014, 0.047, 1, 0.005);
  for (let row = 0; row < 5; row++)
    for (let col = 0; col < 16; col++) {
      if (row === 4 && col > 3 && col < 10) continue;
      k.put(row === 0 && col === 0 ? led : col > 12 ? cream : gloss, key.clone(), -0.49 + col * 0.0548, TOP + 0.042 - row * 0.002, 0.57 + row * 0.055, 0.04);
    }
  k.box(gloss, -0.08, TOP + 0.034, 0.79, 0.3, 0.014, 0.047, 0.005, 0.04);
  key.dispose();
  k.box(gloss, 0.58, TOP + 0.03, 0.72, 0.11, 0.045, 0.18, 0.022);
  // Dealer phone: two handsets and a grid of lines, a few of them lit
  k.box(black, -1.5, TOP + 0.05, 0.75, 0.6, 0.07, 0.42, 0.02, 0.16, 0.22);
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 6; x++) {
      const dx = -0.06 + x * 0.056;
      const dz = -0.13 + y * 0.075;
      const c = Math.cos(0.22);
      const s = Math.sin(0.22);
      k.box((x * 3 + y * 5) % 7 === 0 ? led : (x + y * 2) % 5 === 0 ? red : cream, -1.5 + dx * c + dz * s, TOP + 0.094 - dz * 0.16, 0.75 - dx * s + dz * c, 0.044, 0.014, 0.05, 0.004, 0.16, 0.22);
    }
  k.box(gloss, -1.71, TOP + 0.12, 0.79, 0.075, 0.055, 0.4, 0.025, 0.16, 0.22);
  // Coffee, notebook, pen, papers
  k.put(white, new THREE.CylinderGeometry(0.075, 0.062, 0.17, 28, 1, true), 1.12, TOP + 0.09, 0.62);
  k.put(white, new THREE.CircleGeometry(0.063, 24), 1.12, TOP + 0.012, 0.62, -Math.PI / 2);
  k.put(leather, new THREE.CircleGeometry(0.071, 24), 1.12, TOP + 0.145, 0.62, -Math.PI / 2);
  k.put(white, new THREE.TorusGeometry(0.047, 0.013, 8, 20), 1.2, TOP + 0.09, 0.62);
  k.box(paper, 1.62, TOP + 0.02, 0.8, 0.44, 0.035, 0.58, 0.006, 0, -0.2);
  k.box(leather, 1.62, TOP + 0.042, 0.8, 0.46, 0.012, 0.6, 0.005, 0, -0.2);
  k.put(brass, new THREE.CylinderGeometry(0.009, 0.009, 0.3, 10), 1.66, TOP + 0.06, 0.82, 0, 0.9, Math.PI / 2);
  for (let i = 0; i < 6; i++) k.box(paper, 2.35 + (i % 2) * 0.02, TOP + 0.006 + i * 0.006, 0.86, 0.46, 0.005, 0.6, 0, 0, -0.35 + i * 0.03);
  // A small brass bell, for opening days
  k.put(brass, new THREE.SphereGeometry(0.085, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), -0.98, TOP + 0.03, 0.52);
  k.put(brass, new THREE.CylinderGeometry(0.105, 0.11, 0.022, 28), -0.98, TOP + 0.02, 0.52);
  k.put(brass, new THREE.SphereGeometry(0.018, 12, 8), -0.98, TOP + 0.128, 0.52);
  // Desk lamp at the left
  k.put(black, new THREE.CylinderGeometry(0.13, 0.14, 0.025, 28), -2.65, TOP + 0.014, 0.72);
  k.put(steel, new THREE.CylinderGeometry(0.011, 0.011, 0.66, 10), -2.72, TOP + 0.33, 0.66, 0.12, 0, 0.2);
  k.put(steel, new THREE.CylinderGeometry(0.011, 0.011, 0.5, 10), -2.6, TOP + 0.72, 0.7, 0, 0, -1.05);
  k.put(black, new THREE.CylinderGeometry(0.05, 0.14, 0.15, 28, 1, true), -2.36, TOP + 0.79, 0.7, 0, 0, 0.12);
  k.put(lampMat, new THREE.SphereGeometry(0.05, 16, 10), -2.36, TOP + 0.76, 0.7);
  // Plant on the right
  k.put(cream, new THREE.CylinderGeometry(0.15, 0.11, 0.24, 24), 2.82, TOP + 0.12, 0.42);
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4;
    const g = new THREE.SphereGeometry(1, 8, 6);
    g.scale(0.05, 0.22, 0.012);
    g.translate(0, 0.2, 0);
    k.put(leaf, g, 2.82 + Math.cos(a) * 0.05, TOP + 0.22, 0.42 + Math.sin(a) * 0.05, Math.sin(a) * (0.35 + (i % 4) * 0.14), a, Math.cos(a) * -(0.35 + (i % 3) * 0.16));
  }

  // The room: carpet, ceiling, a walnut wall on the left, glass ahead and to the right
  k.box(floor, 0, -0.03, 0.5, 13, 0.06, 9);
  k.box(wall, 0, 3.75, 0.5, 13, 0.1, 9);
  for (const x of [-2.6, 0, 2.6]) k.box(lampMat, x, 3.69, -1.6, 1.5, 0.02, 0.1);
  k.box(wall, 0, 1.8, 4.9, 13, 3.8, 0.1);
  for (let i = 0; i < 9; i++) k.box(panel, -5.6, 1.85, -3.3 + i * 1, 0.08, 3.7, 0.97);
  for (let y = 0; y < 3; y++) {
    k.box(wood, -5.35, 0.95 + y * 0.75, -1, 0.42, 0.05, 2.6);
    for (let i = 0; i < 17; i++) {
      if ((i + y * 3) % 8 === 7) continue;
      const h = 0.34 + ((i * 7 + y * 5) % 5) * 0.045;
      k.box([leather, paper, red, wall, cream][(i * 3 + y) % 5], -5.33, 0.98 + y * 0.75 + h / 2, -2.18 + i * 0.145, 0.28, h, 0.075 + ((i * 5) % 3) * 0.018);
    }
  }
  const Z = -3.2;
  k.box(wall, 0, 0.2, Z, 11.4, 0.5, 0.16);
  k.box(wood, 0, 0.47, Z + 0.2, 11.2, 0.05, 0.6, 0.015);
  k.box(black, 0, 3.58, Z, 11.4, 0.3, 0.14);
  for (let x = -5.4; x <= 5.5; x += 1.8) k.box(black, x, 2, Z, 0.07, 3.2, 0.12);
  k.box(black, 0, 2.85, Z, 11.2, 0.045, 0.1);
  for (let z = Z; z < 5; z += 1.8) k.box(black, 5.6, 2, z, 0.12, 3.4, 0.07);
  k.box(wall, 5.6, 0.2, 0.8, 0.16, 0.5, 8);
  // Deal trophies on the sill: clear blocks with brass plates
  for (const [x, h] of [[-3.9, 0.22], [-3.5, 0.3], [-3.1, 0.18], [3.6, 0.26], [4, 0.2]]) {
    k.box(white, x, 0.5 + h / 2, Z + 0.24, 0.2, h, 0.07, 0.015);
    k.box(brass, x, 0.5 + h * 0.45, Z + 0.28, 0.13, h * 0.4, 0.006);
  }
  const room = new THREE.Group();
  for (const m of k.meshes(fancy)) {
    trash.push(m.geometry);
    room.add(m);
  }
  if (fancy) {
    const glass = keep(new THREE.MeshStandardMaterial({ color: '#bcd2dd', transparent: true, opacity: 0.07, roughness: 0.04, metalness: 0.3, envMap: env, envMapIntensity: 0.7, depthWrite: false, fog: false }));
    const a = new THREE.Mesh(keep(new THREE.PlaneGeometry(11.2, 3.2)), glass);
    a.position.set(0, 2, Z + 0.02);
    room.add(a);
  }

  /* The city from the fortieth floor */
  const r = makeRng(41);
  const cityMats = [0, 1, 2].map((i) => keep(new THREE.MeshBasicMaterial({ map: keep(facade(i)), vertexColors: true, fog: false })));
  const blocks: THREE.BufferGeometry[][] = [[], [], []];
  const roofs: THREE.BufferGeometry[] = [];
  const haze = new THREE.Color('#c3d0da');
  const GROUND = -135;
  const shade = (g: THREE.BufferGeometry, far: number, tint: number) => {
    const n = g.getAttribute('normal');
    const p = g.getAttribute('position');
    const col = new Float32Array(n.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < n.count; i++) {
      // Sun from the right; the streets between stand in haze and shadow
      const side = n.getY(i) > 0.5 ? 1.05 : n.getX(i) > 0.5 ? 1.12 : n.getX(i) < -0.5 ? 0.55 : 0.8;
      const deep = THREE.MathUtils.clamp((p.getY(i) - GROUND) / 110, 0.45, 1);
      c.setScalar(side * deep * tint).lerp(haze, far);
      c.toArray(col, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  };
  const tower = (x: number, z: number, w: number, d: number, top: number, kind: number, from = GROUND) => {
    const h = top - from;
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    g.translate(x, from + h / 2, z);
    const uv = g.getAttribute('uv');
    const n = g.getAttribute('normal');
    const roof = Math.abs(n.getY(0)) > 0.5;
    if (!roof)
      for (let i = 0; i < uv.count; i++) {
        const across = Math.abs(n.getX(i)) > 0.5 ? d : w;
        if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, 0.003, 0.003);
        else uv.setXY(i, (uv.getX(i) * Math.round(across / 1.7)) / 8, (uv.getY(i) * Math.round(h / 2.5)) / 8);
      }
    const dist = Math.hypot(x, z);
    blocks[kind].push(shade(g, THREE.MathUtils.clamp((dist - 60) / 620, 0, 0.72), r.range(0.85, 1.1)));
  };
  for (let ring = 0; ring < 7; ring++) {
    const R = 75 + ring * 62;
    const count = 15 + ring * 5;
    for (let i = 0; i < count; i++) {
      const a = -Math.PI * 0.62 + ((i + r.range(-0.2, 0.2)) / count) * Math.PI * 1.2;
      const x = Math.sin(a + 0.35) * R;
      const z = -Math.cos(a + 0.35) * R;
      if (z > 30) continue;
      const w = r.range(18, 30);
      const d = r.range(18, 30);
      // Mostly below eye level close by, so the far skyline shows over the top
      const top = ring < 2 ? r.range(-95, -22) : r.range(-85, 8) + (r.chance(0.28) ? r.range(15, 75) : 0);
      const kind = r.pick([0, 0, 1, 2]);
      if (top > -15) {
        const mid = top - r.range(14, 30);
        tower(x, z, w, d, mid, kind);
        tower(x, z, w * 0.72, d * 0.72, top, kind, mid);
        if (top > 25) {
          tower(x, z, w * 0.4, d * 0.4, top + 10, kind, top);
          const sp = new THREE.CylinderGeometry(0.2, 0.9, 26, 6).toNonIndexed();
          sp.translate(x, top + 23, z);
          roofs.push(shade(sp, THREE.MathUtils.clamp((R - 60) / 620, 0, 0.7), 0.6));
        }
      } else tower(x, z, w, d, top, kind);
      if (r.chance(0.6)) {
        const b = new THREE.BoxGeometry(w * 0.25, 4, d * 0.25).toNonIndexed();
        b.translate(x + w * 0.2, top + 2, z);
        if (top <= -15) roofs.push(shade(b, THREE.MathUtils.clamp((R - 60) / 620, 0, 0.7), 0.55));
      }
    }
  }
  const plain = keep(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
  cityMats.push(plain as THREE.MeshBasicMaterial);
  const ground = new THREE.PlaneGeometry(1600, 1600).toNonIndexed();
  ground.rotateX(-Math.PI / 2);
  ground.translate(0, GROUND, 0);
  roofs.push(shade(ground, 0.35, 0.5));
  const city = [...blocks.map((list, i) => new THREE.Mesh(keep(mergeGeometries(list)), cityMats[i])), new THREE.Mesh(keep(mergeGeometries(roofs)), plain)];

  const skyMat = keep(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { top: { value: new THREE.Color('#6f9cc8') }, low: { value: new THREE.Color('#f0c9a0') }, t: { value: 0 } },
      vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 p; uniform vec3 top; uniform vec3 low; uniform float t;
        float h(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 q){ vec2 i = floor(q), f = fract(q); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){
          float y = clamp(p.y * 2.2 + 0.08, 0.0, 1.0);
          vec3 c = mix(low, top, pow(y, 0.65));
          vec2 q = p.xz / max(0.08, p.y + 0.12) * 1.6 + vec2(t * 0.02, 0.0);
          float cl = n(q) * 0.5 + n(q * 2.3) * 0.3 + n(q * 5.1) * 0.2;
          c = mix(c, mix(low, vec3(1.0), 0.65), smoothstep(0.5, 0.82, cl) * smoothstep(0.02, 0.25, p.y) * 0.75);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  const sky = new THREE.Mesh(keep(new THREE.SphereGeometry(900, 32, 16)), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -2;
  return { room, city, sky, cityMats, skyMat, lampMat, dispose: () => trash.forEach((t) => t.dispose()) };
}

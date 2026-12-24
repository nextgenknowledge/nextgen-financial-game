'use client';
import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { rt } from './runtime';
import { getWorld } from '@/store/game';
import { useSettings } from '@/store/settings';
import { worldUniforms } from './atlas';
import { moodOf } from './mood';

/** Hour of day (0..24) for month progress t. Daytime gets 65% of the cycle so kids mostly play in daylight. */
export function hourOf(t: number): number {
  return t < 0.65 ? 6 + (t / 0.65) * 12 : (18 + ((t - 0.65) / 0.35) * 12) % 24;
}

interface SkyKey {
  h: number;
  top: string;
  hor: string;
  sun: string;
  sunI: number;
  hemi: number;
}

const KEYS: SkyKey[] = [
  { h: 0, top: '#0b1130', hor: '#1f2750', sun: '#8fa6ff', sunI: 0.22, hemi: 0.32 },
  { h: 5, top: '#121a40', hor: '#333a6a', sun: '#8fa6ff', sunI: 0.22, hemi: 0.34 },
  // Blue hour, then a warm, low sunrise
  { h: 5.9, top: '#2c3c78', hor: '#c98a8a', sun: '#ff9a6a', sunI: 0.8, hemi: 0.5 },
  { h: 6.8, top: '#6a94c9', hor: '#f6c08c', sun: '#ffbb7a', sunI: 2.2, hemi: 0.58 },
  { h: 9, top: '#4f86cc', hor: '#cfdeec', sun: '#ffe3bd', sunI: 3.3, hemi: 0.64 },
  { h: 15, top: '#4f86cc', hor: '#d4e1ed', sun: '#ffe3bd', sunI: 3.3, hemi: 0.64 },
  // Golden hour: long amber light
  { h: 16.8, top: '#5f86c0', hor: '#f0cf9c', sun: '#ffc27a', sunI: 3.0, hemi: 0.68 },
  { h: 17.8, top: '#4f62a0', hor: '#f59e6a', sun: '#ff9550', sunI: 2.4, hemi: 0.6 },
  // Blue hour after sunset
  { h: 18.7, top: '#24306a', hor: '#7a5a8a', sun: '#c08aa0', sunI: 0.6, hemi: 0.48 },
  { h: 19.6, top: '#141c48', hor: '#34306a', sun: '#8fa6ff', sunI: 0.28, hemi: 0.38 },
  { h: 24, top: '#0b1130', hor: '#1f2750', sun: '#8fa6ff', sunI: 0.22, hemi: 0.32 },
];

/** How much each weather greys the sky and dims the sun, its fog colour and how close the fog comes. */
const WEATHER_LOOK: Record<string, { over: number; fog: string; near: number; far: number }> = {
  clear: { over: 0, fog: '', near: 1, far: 1 },
  cloudy: { over: 0.45, fog: '#b9c1ca', near: 0.9, far: 0.9 },
  rain: { over: 0.8, fog: '#8f99a5', near: 0.35, far: 0.55 },
  snow: { over: 0.7, fog: '#c9d0d8', near: 0.3, far: 0.5 },
  fog: { over: 0.75, fog: '#c4cbd1', near: 0.04, far: 0.26 },
  haze: { over: 0.25, fog: '#d8cbb0', near: 0.5, far: 0.72 },
};
const GREY = new THREE.Color('#9aa3ad');
const fogTint = new THREE.Color();

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const cA = new THREE.Color();
const cB = new THREE.Color();

function sample(h: number) {
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const f = (h - a.h) / (b.h - a.h || 1);
  const mix = (x: string, y: string, out: THREE.Color) => out.set(x).lerp(cB.set(y), f);
  return {
    top: mix(a.top, b.top, new THREE.Color()),
    hor: mix(a.hor, b.hor, new THREE.Color()),
    sun: mix(a.sun, b.sun, new THREE.Color()),
    sunI: a.sunI + (b.sunI - a.sunI) * f,
    hemi: a.hemi + (b.hemi - a.hemi) * f,
  };
}

const skyVert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
  gl_Position.z = gl_Position.w; // always at the far plane
}`;
const skyFrag = /* glsl */ `
uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol; uniform float night;
uniform float cover; uniform float time;
varying vec3 vDir;
float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p){
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * vnoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return v;
}
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -0.2, 1.0);
  vec3 col = mix(hor, top, smoothstep(-0.05, 0.55, h));
  float s = max(dot(d, normalize(sunDir)), 0.0);
  col += sunCol * (pow(s, 600.0) * 1.6 + pow(s, 12.0) * 0.18);
  // Stars at night
  if (night > 0.01 && h > 0.05) {
    vec3 cell = floor(d * 160.0);
    float st = step(0.9965, hash(cell));
    col += vec3(st) * night * 0.9 * smoothstep(0.05, 0.3, h) * (1.0 - cover);
  }
  // Clouds: a drifting layer projected onto a flat ceiling, thicker in bad weather
  if (h > 0.0) {
    vec2 uv = d.xz / (d.y + 0.12) * 1.6 + vec2(time * 0.006, time * 0.002);
    float n = fbm(uv);
    float thr = mix(0.62, 0.3, cover);
    float c = smoothstep(thr, thr + 0.2, n) * smoothstep(0.0, 0.18, h);
    float body = smoothstep(thr, thr + 0.45, n + (vnoise(uv * 3.0 + 4.0) - 0.5) * 0.12);
    // At night clouds only catch a little city glow from below
    vec3 lit = mix(vec3(1.0), sunCol, 0.35) * mix(1.0, 0.06, night) + vec3(0.045, 0.045, 0.06) * night;
    vec3 shade = mix(hor, top, 0.4) * mix(0.82, 0.5, cover);
    vec3 cc = mix(lit, shade, body * 0.7);
    cc += sunCol * pow(s, 6.0) * 0.35 * (1.0 - night);
    col = mix(col, cc, c * mix(0.85, 0.97, cover));
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export function SkyAndLights({ interior = false, backdrop = '#f3e8d6' }: { interior?: boolean; backdrop?: string }) {
  const { scene } = useThree();
  const quality = useSettings((s) => s.quality);
  const sunRef = useRef<THREE.DirectionalLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const uniforms = useMemo(
    () => ({
      top: { value: new THREE.Color() },
      hor: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(0, 1, 0) },
      sunCol: { value: new THREE.Color() },
      night: { value: 0 },
      cover: { value: 0.2 },
      time: { value: 0 },
    }),
    [],
  );
  const fog = useMemo(() => new THREE.Fog('#cfe6ff', 60, 260), []);
  const sunTarget = useMemo(() => new THREE.Object3D(), []);

  useFrame(() => {
    const w = getWorld();
    const t = rt.sky?.t ?? w?.time.t ?? 0.3;
    rt.timeOfDay = t;
    const h = hourOf(t);
    const s = sample(h);
    const dayAngle = ((h - 6) / 12) * Math.PI; // 0 at sunrise, π at sunset
    const isDay = h >= 6 && h <= 18;
    const elev = isDay ? Math.sin(dayAngle) : Math.sin(((h + (h < 6 ? 24 : 0) - 18) / 12) * Math.PI) * 0.7;
    const az = isDay ? dayAngle : ((h + (h < 6 ? 24 : 0) - 18) / 12) * Math.PI;
    const dir = new THREE.Vector3(Math.cos(az) * 0.8, Math.max(0.15, elev), 0.45).normalize();
    const nightAmt = isDay ? Math.max(0, 1 - elev * 5) * 0.4 : Math.min(1, 0.4 + elev * 2);
    rt.dayLight = 1 - Math.min(1, nightAmt * 1.25);

    // Each place has its own light and air, strongest in full daylight; dawn and dusk stay shared
    const mood = moodOf(rt.sceneKey);
    const noon = interior || !isDay ? 0 : smooth(0.12, 0.6, elev);
    if (!interior) {
      s.top.lerp(cA.set(mood.top), noon * 0.9);
      s.hor.lerp(cA.set(mood.hor), noon * 0.9);
      s.sun.lerp(cA.set(mood.sun), noon * 0.8);
      s.hor.lerp(cA.set(mood.glow), nightAmt * 0.42);
      s.sunI *= 1 + (mood.sunI - 1) * noon;
    }

    // Weather: overcast skies flatten the light and pull the fog in
    const wl = rt.sky ? WEATHER_LOOK.rain : (WEATHER_LOOK[rt.weather] ?? WEATHER_LOOK.clear);
    const wet = rt.sky ? rt.sky.storm : rt.weatherAmt;
    const wa = interior ? 0 : wl.over * wet;
    const grey = GREY.clone().multiplyScalar(0.25 + 0.75 * rt.dayLight);
    s.top.lerp(grey, wa * 0.85);
    s.hor.lerp(grey, wa * 0.7);
    s.sunI *= 1 - wa * 0.75;
    s.hemi *= 1 + wa * 0.15;
    worldUniforms.uSkyRefl.value.copy(s.hor).lerp(s.top, 0.35);
    worldUniforms.uSkyTop.value.copy(s.top);
    worldUniforms.uSkyHor.value.copy(s.hor);
    worldUniforms.uSunDir.value.copy(dir);
    // Glints only while the sun is up, dimmed by cloud
    worldUniforms.uSunCol.value.copy(s.sun).multiplyScalar(interior || !isDay ? 0 : (s.sunI / 3.3) * Math.min(1, Math.max(0, elev * 4)));
    uniforms.top.value.copy(s.top);
    uniforms.hor.value.copy(s.hor);
    uniforms.sunDir.value.copy(dir);
    rt.sunDir.copy(dir);
    // Shadows soften toward sunrise and sunset and wash out under cloud
    rt.sunShadow = interior || !isDay ? 0 : Math.min(1, Math.max(0, (elev - 0.03) / 0.15)) * (1 - wa * 0.85);
    rt.sunColor.copy(s.sun);
    uniforms.sunCol.value.copy(s.sun);
    uniforms.night.value = nightAmt;
    uniforms.cover.value = mood.cover + wa * (1.08 - mood.cover);
    uniforms.time.value = performance.now() / 1000;

    if (interior) {
      fog.color.set('#f3e8d6');
      fog.near = 40;
      fog.far = 120;
    } else {
      // Distance fades into a hazy sky blue rather than the near-white horizon, so the far skyline keeps some depth
      fog.color.copy(s.hor).lerp(s.top, 0.22);
      const far = (quality === 'low' ? 260 : 330) * mood.view;
      const a = wet;
      if (wl.fog) fog.color.lerp(fogTint.set(wl.fog).multiplyScalar(0.2 + 0.8 * rt.dayLight), Math.min(1, a));
      fog.near = far * 0.34 * (1 + (wl.near - 1) * a);
      fog.far = far * (1 + (wl.far - 1) * a);
      // In fair weather the far skyline keeps a faint outline; real fog and rain swallow it
      worldUniforms.uFogCap.value = 0.7 + 0.3 * a * (wl.far < 0.8 ? 1 : 0);
      worldUniforms.uMist.value = mood.mist * (0.35 + 0.65 * rt.dayLight);
    }
    scene.fog = fog;

    if (sunRef.current) {
      const p = rt.player;
      // Snap the shadow camera to texel-sized steps so shadows don't shimmer as you walk
      const step = (shadowR * 2) / shadowMap;
      const sx = Math.round(p.x / step) * step;
      const sz = Math.round(p.z / step) * step;
      sunRef.current.position.set(sx + dir.x * 80, p.y + dir.y * 80, sz + dir.z * 80);
      sunTarget.position.set(sx, p.y, sz);
      sunRef.current.color.copy(s.sun);
      sunRef.current.intensity = interior ? 1.2 : s.sunI;
    }
    if (hemiRef.current) {
      // Outdoors the fill comes from the blue sky, so shadowed sides read cool against warm sunlight
      if (interior) hemiRef.current.color.set('#fff4e0').lerp(cB.set('#ffffff'), 0.5);
      else hemiRef.current.color.copy(s.top).lerp(cB.set('#ffffff'), 0.2).lerp(cA.set(mood.fill), noon * 0.85);
      hemiRef.current.groundColor.set(interior ? '#c9b48a' : mood.bounce).lerp(cB.set('#2a2f4a'), 1 - rt.dayLight);
      // Enough sky light that a wall in shade still shows its bricks and windows
      hemiRef.current.intensity = interior ? 1.5 : s.hemi * (1 + 1.15 * mood.fillI * noon + 0.9 * (1 - rt.dayLight));
    }
  });

  const shadows = quality !== 'low' && !interior;
  const shadowMap = quality === 'high' ? 4096 : 1024;
  const shadowR = quality === 'high' ? 72 : 34;
  return (
    <>
      {!interior && (
        <mesh scale={900} renderOrder={-1} frustumCulled={false}>
          <sphereGeometry args={[1, 24, 12]} />
          <shaderMaterial vertexShader={skyVert} fragmentShader={skyFrag} uniforms={uniforms} side={THREE.BackSide} depthWrite={false} fog={false} />
        </mesh>
      )}
      {interior && <color attach="background" args={[backdrop]} />}
      <hemisphereLight ref={hemiRef} args={['#ffffff', '#6b8f4e', 1]} />
      <primitive object={sunTarget} />
      <directionalLight
        ref={sunRef}
        target={sunTarget}
        castShadow={shadows}
        shadow-mapSize-width={shadowMap}
        shadow-mapSize-height={shadowMap}
        shadow-camera-left={-shadowR}
        shadow-camera-right={shadowR}
        shadow-camera-top={shadowR}
        shadow-camera-bottom={-shadowR}
        shadow-camera-far={230}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />
      <ambientLight intensity={interior ? 0.15 : 0.2} />
    </>
  );
}

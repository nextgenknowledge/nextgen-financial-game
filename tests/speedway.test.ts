import { describe, expect, it } from 'vitest';
import { ACCESS, BARRIER, CHECKPOINTS, CHECK_R, LAP_LENGTH, PATH, TRACK, curvature, inStadium, lapClock, onTrack, stepLap, type Lap } from '@/game/speedway';
import { inAirport } from '@/game/airport';
import { createWorld } from '@/game/world';
import { setRented } from '@/game/finance/purchases';
import type { Fx } from '@/game/effects';

const drive = (lap: Lap, pts: [number, number, number][]) => {
  const evs: string[] = [];
  for (const [x, z, t] of pts) {
    const r = stepLap(lap, x, z, t);
    lap = r.lap;
    if (r.ev) evs.push(r.ev.type === 'lap' ? `lap:${r.ev.time}` : r.ev.type === 'check' ? `check:${r.ev.index}` : r.ev.type);
  }
  return { lap, evs };
};
const at = (i: number, t: number): [number, number, number] => [CHECKPOINTS[i].x, CHECKPOINTS[i].z, t];

describe('Fin City Grand Prix Circuit', () => {
  it('is a big closed road course with real corners', () => {
    expect(LAP_LENGTH).toBeGreaterThan(1300);
    const first = PATH[0];
    const last = PATH[PATH.length - 1];
    expect(Math.hypot(first.x - last.x, first.z - last.z)).toBeLessThan(4);
    // Somewhere it bends as tight as a hairpin
    let tight = 0;
    for (let s = 0; s < LAP_LENGTH; s += 2) tight = Math.max(tight, curvature(s));
    expect(1 / tight).toBeLessThan(25);
  });

  it('never runs back over itself', () => {
    for (let i = 0; i < PATH.length; i += 3)
      for (let j = 0; j < PATH.length; j += 3) {
        const gap = Math.min(Math.abs(i - j), PATH.length - Math.abs(i - j));
        if (gap < 40) continue;
        expect(Math.hypot(PATH[i].x - PATH[j].x, PATH[i].z - PATH[j].z)).toBeGreaterThan(2 * BARRIER + 4);
      }
  });

  it('knows where the tarmac is', () => {
    expect(onTrack(0, TRACK.mainZ)).toBe(true);
    for (const c of CHECKPOINTS) expect(onTrack(c.x, c.z)).toBe(true);
    expect(onTrack(0, -60)).toBe(false);
    expect(onTrack(-40, TRACK.mainZ - 40)).toBe(false);
  });

  it('stays clear of the airport and the park, and the road in meets the main straight', () => {
    for (const p of PATH) {
      expect(inAirport(p.x, p.z, BARRIER)).toBe(false);
      expect(p.z).toBeLessThan(-125 - BARRIER - 20);
    }
    expect(onTrack(ACCESS.x, ACCESS.toZ, 0.5)).toBe(true);
    expect(inStadium(0, -300)).toBe(true);
  });

  it('times a lap through every arch in order', () => {
    const pts: [number, number, number][] = [at(0, 10)];
    for (let i = 1; i < CHECKPOINTS.length; i++) pts.push(at(i, 10 + i * 6));
    pts.push(at(0, 51.5));
    const { evs } = drive(null, pts);
    expect(evs).toEqual(['start', ...CHECKPOINTS.slice(1).map((_, i) => `check:${i + 1}`), 'lap:41.5']);
  });

  it('does not count a lap that skips an arch', () => {
    const { evs } = drive(null, [at(0, 0), at(1, 5), at(3, 10), at(4, 20), at(0, 30)]);
    expect(evs).toEqual(['start', 'check:1']);
  });

  it('puts the arches round the lap in driving order', () => {
    const from = (s: number) => (s - CHECKPOINTS[0].s + LAP_LENGTH) % LAP_LENGTH;
    for (let i = 2; i < CHECKPOINTS.length; i++) expect(from(CHECKPOINTS[i].s)).toBeGreaterThan(from(CHECKPOINTS[i - 1].s));
  });

  it('keeps every arch well apart', () => {
    for (let i = 0; i < CHECKPOINTS.length; i++)
      for (let j = i + 1; j < CHECKPOINTS.length; j++) expect(Math.hypot(CHECKPOINTS[i].x - CHECKPOINTS[j].x, CHECKPOINTS[i].z - CHECKPOINTS[j].z)).toBeGreaterThan(CHECK_R * 3);
  });

  it('formats lap times', () => {
    expect(lapClock(41.27)).toBe('0:41.3');
    expect(lapClock(75)).toBe('1:15.0');
  });
});

describe('renting out a home', () => {
  it('can be stopped again', () => {
    const w = createWorld({ name: 'Rent', nickname: 'Fin', difficulty: 'entry', seed: 2 });
    w.assets.properties.push({ uid: 'c1', itemId: 'london-flat', value: 1, price: 1, level: 1, rented: true, boughtMonth: 0 });
    const fx: Fx = [];
    setRented(w, fx, 'c1', false);
    expect(w.assets.properties[0].rented).toBe(false);
  });
});

import { engineRpm } from '@/engine/audio';
describe('track-car engine', () => {
  it('idles, climbs through each gear and drops back after every shift', () => {
    expect(engineRpm(0)).toBe(1100);
    const first = engineRpm(0.16);
    const shift = engineRpm(1 / 6 + 0.001);
    expect(first).toBeGreaterThan(7500);
    expect(shift).toBeLessThan(first);
    expect(engineRpm(0.99)).toBeGreaterThan(8500);
    expect(engineRpm(1)).toBeLessThanOrEqual(9000);
  });
});

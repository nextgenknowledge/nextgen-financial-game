import { describe, expect, it } from 'vitest';
import { driftStep, MAX_SLIP } from '@/game/sim/drift';
import { VEHICLES } from '@/game/sim/vehicleCatalog';

const base = { speed: 25, steer: 1, throttle: 1, handbrake: true, topSpeed: 34, turn: 2.3 };
const run = (slip: number, d: typeof base, secs: number) => {
  let s = slip;
  let out = driftStep(s, d, 1 / 60);
  for (let t = 0; t < secs * 60; t++) {
    out = driftStep(s, d, 1 / 60);
    s = out.slip;
  }
  return out;
};

describe('drifting', () => {
  it('only the five most expensive cars drift', () => {
    const cars = VEHICLES.filter((v) => v.type === 'car').sort((a, b) => b.price - a.price);
    expect(VEHICLES.filter((v) => v.drift).map((v) => v.id).sort()).toEqual(cars.slice(0, 5).map((v) => v.id).sort());
  });
  it('handbrake and steer at speed builds a slide toward the steer side', () => {
    const out = run(0, base, 0.6);
    expect(out.slip).toBeGreaterThan(0.3);
    expect(out.drifting).toBe(true);
    expect(run(0, { ...base, steer: -1 }, 0.6).slip).toBeLessThan(-0.3);
  });
  it('the slip never passes the limit', () => {
    expect(Math.abs(run(0, base, 5).slip)).toBeLessThanOrEqual(MAX_SLIP);
  });
  it('too slow, the handbrake does not slide', () => {
    expect(run(0, { ...base, speed: 5 }, 1).slip).toBe(0);
  });
  it('gas and steering into it holds a slide; letting go regains grip', () => {
    const held = run(0.6, { ...base, handbrake: false }, 1).slip;
    const freed = run(0.6, { ...base, handbrake: false, throttle: 0, steer: 0 }, 1).slip;
    expect(held).toBeGreaterThan(0.25);
    expect(freed).toBeLessThan(0.05);
  });
  it('a slide scrubs speed', () => {
    expect(driftStep(0.6, { ...base, handbrake: false }, 1 / 60).scrub).toBeGreaterThan(0);
    expect(driftStep(0, { ...base, handbrake: false, steer: 0 }, 1 / 60).scrub).toBe(0);
  });
});

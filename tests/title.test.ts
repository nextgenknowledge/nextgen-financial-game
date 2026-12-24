import { describe, expect, it } from 'vitest';
import { createWorld, migrateWorld } from '@/game/world';
import { ALL_JOBS, career, servedKey } from '@/game/cityJobs';
import { TITLES, careerPoints, opensAt, titleNeeded, titleOf } from '@/game/progress/title';
import { buyVehicle } from '@/game/finance/purchases';
import { VEHICLES, vehicleDef } from '@/game/sim/vehicleCatalog';
import property from '@/data/shop/property.json';
import type { WorldState } from '@/game/types';

const world = () => createWorld({ name: 'T', nickname: 'Fin', difficulty: 'entry', seed: 3 });
const master = (w: WorldState, id: string, stars = 3) => {
  w.progress.activities[id] = { plays: 1, stars, best: 1 } as WorldState['progress']['activities'][string];
  w.progress.stats[servedKey(id)] = career(id, 0).ranks.at(-1)!.at;
};

describe('career titles', () => {
  it('a new player is an Intern with no points', () => {
    expect(titleOf(world())).toMatchObject({ points: 0, name: 'Intern' });
  });
  it('the ladder climbs, and mastering every sim reaches the top', () => {
    for (let i = 1; i < TITLES.length; i++) expect(TITLES[i].at).toBeGreaterThan(TITLES[i - 1].at);
    const w = world();
    let last = 0;
    for (const j of ALL_JOBS) {
      master(w, j.id);
      expect(careerPoints(w)).toBe((last += 6));
    }
    expect(titleOf(w).name).toBe('Fin City Tycoon');
    expect(titleOf(w).next).toBeUndefined();
  });
  it('the first promotion is close: the park alone is enough', () => {
    const w = world();
    for (const j of ALL_JOBS.filter((x) => x.city === 'park')) w.progress.activities[j.id] = { plays: 1, stars: 2, best: 1 } as WorldState['progress']['activities'][string];
    expect(titleOf(w).index).toBeGreaterThanOrEqual(1);
  });
  it('every title below the top opens something, and first rides and homes are open from the start', () => {
    for (let i = 1; i < TITLES.length - 1; i++) expect(opensAt(i).length, TITLES[i].name).toBeGreaterThan(0);
    for (const x of [...VEHICLES, ...property.houses, ...property.condos] as { unlockTitle?: number }[]) expect(x.unlockTitle ?? 0).toBeLessThan(TITLES.length);
    for (const id of ['bike', 'scooter', 'used-hatch']) expect(titleNeeded(world(), vehicleDef(id)!)).toBeNull();
    expect(titleNeeded(world(), property.houses[0])).toBeNull();
  });
  it('a locked ride cannot be bought until the title is earned', () => {
    const w = world();
    w.finance.checking = 500000;
    expect(titleNeeded(w, vehicleDef('ev')!)).toBe(TITLES[2].name);
    expect(buyVehicle(w, [], 'ev', 'cash')).toBe(false);
    for (const j of ALL_JOBS.slice(0, 2)) master(w, j.id);
    buyVehicle(w, [], 'ev', 'cash');
    expect(w.assets.vehicles.some((v) => v.itemId === 'ev')).toBe(true);
  });
  it('a save from before titles keeps what its level had opened', () => {
    const old = JSON.parse(JSON.stringify(world())) as WorldState;
    old.version = 4;
    old.progress.level = 8;
    const w = migrateWorld(old);
    expect(titleNeeded(w, vehicleDef('ev')!)).toBeNull();
    expect(titleNeeded(w, vehicleDef('speedboat')!)).toBeNull();
    expect(titleNeeded(w, vehicleDef('heli')!)).toBe(TITLES[5].name);
  });
});

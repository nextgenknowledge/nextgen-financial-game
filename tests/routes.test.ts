/**
 * Sea and air routes between the cities (src/game/routes.ts): every city with a harbour has a way
 * out to sea, gates face the right way on the globe, and every route point lies on water you can
 * reach (for boats) or inside the city limits (for aircraft).
 */
import { describe, expect, it } from 'vitest';
import { CITIES } from '@/world/cities';
import type { LocationId } from '@/game/types';
import { airArrive, airGates, airLeave, bestGate, cityBounds, distanceKm, heading, seaGates, voyageLength, voyagePoints, waterPath } from '@/game/routes';

const ALL = Object.keys(CITIES) as LocationId[];

const inWater = (id: LocationId, x: number, z: number, m = 3) =>
  CITIES[id].water.some((w) => x > w.x - w.w / 2 + m && x < w.x + w.w / 2 - m && z > w.z - w.d / 2 + m && z < w.z + w.d / 2 - m);

describe('routes', () => {
  it('measures real distances', () => {
    expect(distanceKm('new-york', 'london')).toBeGreaterThan(5400);
    expect(distanceKm('new-york', 'london')).toBeLessThan(5700);
    expect(distanceKm('hong-kong', 'singapore')).toBeGreaterThan(2400);
    expect(distanceKm('hong-kong', 'singapore')).toBeLessThan(2700);
  });

  it('heads the short way round the globe', () => {
    // San Francisco to Hong Kong crosses the Pacific westward
    expect(heading('san-francisco', 'hong-kong').x).toBeLessThan(0);
    // New York to London heads east (and a little north)
    const h = heading('new-york', 'london');
    expect(h.x).toBeGreaterThan(0);
    expect(h.z).toBeLessThan(0);
  });

  it('keeps crossings a playable length', () => {
    for (const a of ALL)
      for (const b of ALL) {
        if (a === b) continue;
        const L = voyageLength(distanceKm(a, b));
        expect(L).toBeGreaterThanOrEqual(900);
        expect(L).toBeLessThanOrEqual(2000);
      }
  });

  it('gives every city a harbour mouth on its water', () => {
    for (const id of ALL) {
      const gates = seaGates(CITIES[id]);
      expect(gates.length, id).toBeGreaterThan(0);
      const b = cityBounds(CITIES[id]);
      for (const g of gates) {
        expect(inWater(id, g.x, g.z), `${id} ${g.side}`).toBe(true);
        expect(g.x).toBeGreaterThan(b.minX);
        expect(g.x).toBeLessThan(b.maxX);
        expect(g.z).toBeGreaterThan(b.minZ);
        expect(g.z).toBeLessThan(b.maxZ);
      }
    }
  });

  it('lays buoys only on water, from the dock out to the gate', () => {
    for (const id of ALL) {
      const def = CITIES[id];
      const start = def.water[0];
      const from: [number, number] = [start.x, start.z];
      for (const g of seaGates(def)) {
        const pts = waterPath(def, from, [g.x, g.z]);
        expect(pts.at(-1)?.slice(0, 2)).toEqual([g.x, g.z]);
        for (const p of pts) expect(inWater(id, p[0], p[1], 1), `${id} → ${g.side} at ${p[0].toFixed(0)},${p[1].toFixed(0)}`).toBe(true);
      }
    }
  });

  it('routes the park lake out through its channel', () => {
    const def = CITIES.park;
    const [g] = seaGates(def);
    expect(g.side).toBe('south');
    const pts = waterPath(def, [-100, 90], [g.x, g.z]);
    for (const p of pts) expect(inWater('park', p[0], p[1], 1)).toBe(true);
  });

  it('flies aircraft in over the city, never over the airfield', () => {
    for (const id of ALL) {
      const def = CITIES[id];
      for (const from of ALL) {
        if (from === id) continue;
        const g = bestGate(airGates(def), heading(id, from), 'west');
        expect(g?.side).not.toBe('west');
        const pts = airArrive(g!, false);
        // Ends on the runway, on the ground
        expect(pts.at(-1)![2]).toBe(0);
        // High over the city until the approach
        for (const p of pts.slice(0, -4)) expect(p[2]).toBeGreaterThan(40);
      }
      for (const g of airGates(def)) expect(airLeave([0, 0], g).at(-1)!.slice(0, 2)).toEqual([g.x, g.z]);
    }
  });

  it('weaves the open stretch from the start to the far end', () => {
    const pts = voyagePoints(1200, 42, 'sea');
    expect(pts.at(-1)![1]).toBeCloseTo(-1200);
    for (let i = 1; i < pts.length; i++) expect(pts[i][1]).toBeLessThan(pts[i - 1][1]);
    for (const p of voyagePoints(1200, 42, 'air')) expect(p[2]).toBeGreaterThan(30);
  });
});

import { RETIRED } from '@/game/rework';
/**
 * Content validation: every data reference (activities → kinds/buildings/sets,
 * stations → activities/services, quests → targets) must resolve.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ACTIVITIES, ACTIVITY_BY_ID } from '@/game/activities';
import { CITIES, isOpen } from '@/world/cities';
import { jobsIn } from '@/game/cityJobs';
import { EDGES } from '@/game/careers';
import quests from '@/data/quests.json';
import { buildTeacherReport, topicBand } from '@/game/progress/report';
import { createWorld } from '@/game/world';
import { TOPIC_INFO } from '@/game/topics';

const root = join(import.meta.dirname, '..');
const src = (p: string) => readFileSync(join(root, p), 'utf8');

/** Keys of the KINDS map, read from source so the test doesn't load React components. */
const KIND_IDS = new Set([...src('src/activities/registry.tsx').matchAll(/^\s+([A-Za-z0-9]+):\s/gm)].map((m) => m[1]));
const SERVICE_IDS = new Set([...src('src/ui/services/ServicePanel.tsx').matchAll(/^\s+'?([a-z-]+)'?:\s'/gm)].map((m) => m[1]).concat(['library', 'map', 'learn']));
const SHOP_IDS = new Set([...src('src/ui/services/ShopPanel.tsx').matchAll(/base === '([a-z]+)'/g)].map((m) => m[1]));

const cityIds = Object.keys(CITIES);
/** Activities launched from outdoor triggers (e.g. the park's job board) rather than a building station. */
const OUTDOOR = new Set([...src('src/world/builders/sceneBuilder.ts').matchAll(/activity: '([a-z0-9-]+)'/g)].map((m) => m[1]));
const buildingIds = new Set(Object.values(CITIES).flatMap((c) => c.buildings.map((b) => b.id)));

describe('content references', () => {
  it('every activity topic has a name to show', () => {
    expect(ACTIVITIES.flatMap((a) => a.topics.filter((k) => !TOPIC_INFO[k]).map((k) => `${a.id}: ${k}`))).toEqual([]);
  });
  it('activity ids are unique', () => {
    expect(new Set(ACTIVITIES.map((a) => a.id)).size).toBe(ACTIVITIES.length);
  });

  it('every activity uses a registered kind, an existing building and city', () => {
    for (const a of ACTIVITIES) {
      expect(KIND_IDS.has(a.kind), `${a.id}: kind ${a.kind}`).toBe(true);
      expect(cityIds, `${a.id}: city`).toContain(a.city);
      if (!OUTDOOR.has(a.id) && !RETIRED.has(a.id)) expect(CITIES[a.city].buildings.some((b) => b.id === a.building), `${a.id}: building ${a.building} in ${a.city}`).toBe(true);
      expect(a.entry || a.advanced, `${a.id}: needs at least one difficulty`).toBeTruthy();
    }
  });

  it('every station points at a real activity or service', () => {
    for (const c of Object.values(CITIES))
      for (const b of c.buildings)
        for (const s of [...b.stations, ...(b.entryStations ?? [])] as { activity?: string; service?: string; label: string }[]) {
          if (s.activity) expect(ACTIVITY_BY_ID.has(s.activity), `${c.id}/${b.id}: activity ${s.activity}`).toBe(true);
          else if (s.service?.startsWith('shop:')) expect(SHOP_IDS.has(s.service.slice(5)), `${c.id}/${b.id}: ${s.service}`).toBe(true);
          else expect(SERVICE_IDS.has(s.service ?? ''), `${c.id}/${b.id}: service ${s.service}`).toBe(true);
        }
  });

  it('every activity is reachable from some station', () => {
    const used = new Set([...OUTDOOR, ...Object.values(CITIES).flatMap((c) => c.buildings.flatMap((b) => [...b.stations, ...(b.entryStations ?? [])].map((s) => s.activity)))]);
    for (const a of ACTIVITIES) if (!RETIRED.has(a.id)) expect(used.has(a.id), `${a.id} has no station`).toBe(true);
  });

  it('every world city follows one plan: a sim ahead and behind the square, its edge games left and right', () => {
    for (const c of Object.values(CITIES).filter((x) => x.id !== 'park')) {
      const at = (x: number, z: number) => c.buildings.find((b) => b.pos[0] === x && b.pos[1] === z)?.stations.map((s) => s.activity) ?? [];
      const [main, second] = jobsIn(c.id);
      expect(at(0, -44), c.id).toEqual([main.id]);
      expect(at(0, 44), c.id).toEqual([second.id]);
      const sides = [...at(-44, 0), ...at(44, 0)].filter(Boolean).sort();
      expect(sides, c.id).toEqual(EDGES.filter((e) => e.sim === main.id && !jobsIn(c.id).some((j) => j.id === e.from)).map((e) => e.from).sort());
      expect(main.building).toBe(c.buildings.find((b) => b.pos[0] === 0 && b.pos[1] === -44)!.id);
      // Nothing closed, no two in one place
      expect(c.buildings.every(isOpen), c.id).toBe(true);
      expect(new Set(c.buildings.map((b) => b.pos.join())).size).toBe(c.buildings.length);
    }
  });

  it('Advanced replacements stand in for real activities and are reachable in Advanced', () => {
    const advanced = new Set(Object.values(CITIES).flatMap((c) => c.buildings.flatMap((b) => b.stations.map((s) => s.activity))));
    for (const a of ACTIVITIES.filter((x) => x.replaces && !RETIRED.has(x.id))) {
      expect(ACTIVITY_BY_ID.has(a.replaces!), `${a.id} replaces ${a.replaces}`).toBe(true);
      expect(advanced.has(a.id), `${a.id} is not on an Advanced station`).toBe(true);
      expect(advanced.has(a.replaces), `${a.replaces} should only be in Entry once ${a.id} replaces it`).toBe(false);
    }
  });

  it('quest goals target real buildings, cities and activities', () => {
    for (const q of quests.quests)
      for (const s of q.steps) {
        const g = s.goal as { type: string; target?: string };
        if (g.type === 'enter') expect(buildingIds.has(g.target!), `${q.id}/${s.id}: building ${g.target}`).toBe(true);
        if (g.type === 'travel') expect(cityIds, `${q.id}/${s.id}: city ${g.target}`).toContain(g.target);
        if (g.type === 'activity' && g.target && g.target !== '*') expect(ACTIVITY_BY_ID.has(g.target), `${q.id}/${s.id}: activity ${g.target}`).toBe(true);
      }
  });

});

describe('teacher report', () => {
  it('builds valid HTML without the nickname by default', () => {
    const w = createWorld({ name: 'Test', nickname: 'Zed', difficulty: 'advanced', seed: 1 });
    w.progress.topics.interest = { correct: 18, total: 20 };
    w.progress.topics.credit = { correct: 2, total: 6 };
    const { html, data } = buildTeacherReport(w);
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).not.toContain('Zed');
    expect(html).not.toMatch(/<script|https?:\/\//);
    expect(data.strengths[0].topic).toBe('interest');
    expect(data.practice[0].topic).toBe('credit');
    expect(buildTeacherReport(w, { includeNickname: true }).html).toContain('Zed');
  });

  it('bands topics sensibly', () => {
    expect(topicBand(0, 0)).toBe('Not yet practiced');
    expect(topicBand(17, 20)).toBe('Mastered');
    expect(topicBand(8, 10)).toBe('Proficient');
    expect(topicBand(1, 10)).toBe('Getting started');
  });
});

import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SIM_TUTORIALS } from '@/activities/world/simTutorials';
import { JOB_BY_ID } from '@/game/cityJobs';

// Every class a sim's screens can show, so a renamed control fails here instead of quietly losing its step
const dir = 'src/activities/world';
const source = readdirSync(dir)
  .filter((f) => f.endsWith('.tsx'))
  .map((f) => readFileSync(`${dir}/${f}`, 'utf8'))
  .join('\n');
const classes = new Set(
  [...source.matchAll(/className=(?:"([^"]+)"|\{([^}]*)\})/g)].flatMap((m) => (m[1] ?? [...m[2].matchAll(/'([^']+)'/g)].map((q) => q[1]).join(' ')).split(/\s+/)),
);

const used = (sel: string) => [...sel.matchAll(/\.([a-z][\w-]*)/g)].map((m) => m[1]);

describe('city sim tutorials', () => {
  it('every city sim has one, and nothing else does', () => {
    expect(Object.keys(SIM_TUTORIALS).sort()).toEqual([...JOB_BY_ID.keys()].sort());
  });
  for (const [id, stages] of Object.entries(SIM_TUTORIALS)) {
    it(`${id}: points only at controls that exist`, () => {
      expect(stages.length).toBeGreaterThan(0);
      expect(new Set(stages.map((s) => s.id)).size).toBe(stages.length);
      for (const s of stages) {
        expect(s.steps.length).toBeGreaterThan(0);
        for (const sel of [s.ready, ...s.steps.flatMap((k) => [k.at, k.open])].filter(Boolean) as string[])
          for (const c of used(sel)) expect(classes.has(c), `${id}/${s.id}: .${c}`).toBe(true);
      }
    });
    it(`${id}: plain game text`, () => {
      for (const k of stages.flatMap((s) => s.steps)) {
        const t = `${k.title} ${k.text} ${k.keys ?? ''}`;
        expect(t).not.toMatch(/[—–]/);
        expect(t).not.toMatch(/\p{Extended_Pictographic}/u);
        expect(k.text.length).toBeLessThan(330);
      }
    });
  }
});

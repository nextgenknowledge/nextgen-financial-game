import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { HOW_TO } from '@/game/howto';
import { ACTIVITIES } from '@/game/activities';

it('every activity has a How to play guide', () => {
  const kinds = new Set(ACTIVITIES.flatMap((a) => [a.kind, (a.entry?.kind as string) ?? a.kind, (a.advanced?.kind as string) ?? a.kind]));
  // Every kind wired up in the registry too
  const reg = readFileSync('src/activities/registry.tsx', 'utf8');
  for (const m of reg.matchAll(/^\s+(\w+): L\(/gm)) kinds.add(m[1]);
  const missing = [...kinds].filter((k) => !HOW_TO[k]);
  expect(missing).toEqual([]);
});

it('guides follow the game text rules', () => {
  for (const [k, h] of Object.entries(HOW_TO)) {
    const text = [h.goal, ...h.steps, ...h.controls.flatMap((c) => [c.label, c.does, c.key ?? ''])].join(' ');
    expect(text, k).not.toMatch(/—/);
    expect(text, k).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(h.steps.length, k).toBeGreaterThan(0);
    expect(h.controls.length, k).toBeGreaterThan(0);
  }
});

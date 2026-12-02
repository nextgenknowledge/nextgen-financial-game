import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

/** Every emoji the new building games show must be drawn by the pixel icon font (no real emoji in the UI). */
describe('building game icons', () => {
  const font = readFileSync(join(__dirname, '../../tools/icons/build_icon_font.py'), 'utf8');
  const known = new Set([...font.matchAll(/'([^'\w\s]{1,3})':\s*'\w+'/g)].map((m) => m[1].replace(/️/g, '')));
  const files = [
    ...readdirSync(join(__dirname, '../../src/game/sims')).map((f) => join(__dirname, '../../src/game/sims', f)),
    ...readdirSync(join(__dirname, '../../src/activities/kinds/games')).map((f) => join(__dirname, '../../src/activities/kinds/games', f)),
  ];
  it('are all in the icon font', () => {
    const missing = new Set<string>();
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/\p{Extended_Pictographic}/gu)) if (!known.has(m[0])) missing.add(`${m[0]} in ${f.split('/').pop()}`);
    }
    expect([...missing]).toEqual([]);
  });
});

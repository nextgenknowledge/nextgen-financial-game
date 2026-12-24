import { describe, expect, it } from 'vitest';
import { makeRng, type Rng } from '@/game/rng';
import { BEAT, BREAK, FLOW, WAIT, bandFrom, bandScore, blowing, careful, flown, latest, nextYear, recentre, setPath, steady, steadyYears, stepBand, takeOff, year, attacked, type Band, type Level, type Path } from '@/game/sims/policyBand';

type Bot = { every?: number; act: (d: Band, r: Rng) => void };
const BOTS: Record<string, Bot> = {
  careful: { act: careful },
  // A person: slow to read, sometimes misreads, holds the button in lumps
  student: {
    every: 0.35,
    act: (d) => {
      const n = latest(d);
      if (n && d.t > n.from + 2.2 && n.kind === 'last' && d.path !== d.need) setPath(d, d.need);
      steady(d, attacked(d) ? 0.45 : 0.6);
    },
  },
  onlyReserves: { every: 0.2, act: (d) => steady(d, 0.6) },
  nothing: { act: () => {} },
  // Changes the path for every headline, and uses no reserves
  onlyPath: { every: 0.5, act: (d) => void blowing(d).forEach((n) => setPath(d, Math.max(0, Math.min(2, 1 + n.way)) as Path)) },
  // Treats every headline as lasting
  jumpy: {
    every: 0.35,
    act: (d) => {
      const n = latest(d);
      if (n && d.t > n.from + 1 && d.t < n.from + 1.5) setPath(d, Math.max(0, Math.min(2, d.path + n.way)) as Path);
      steady(d, 0.6);
    },
  },
  hoarder: { act: (d) => void (d.push = d.x > -0.7 ? -1 : 0) },
  random: { every: 1, act: (d, r) => { d.push = r.pick([-1, 0, 1] as const); if (r.chance(0.2)) setPath(d, r.pick<Path>([0, 1, 2])); } },
};
function play(bot: Bot, rank: number, seed: number, level: Level) {
  const d = bandFrom(rank, seed, level);
  const r = makeRng(seed + 777);
  let wait = 0;
  for (let i = 0; d.phase !== 'over' && i < 5000; i++) {
    if (d.phase === 'ready') takeOff(d);
    if (d.phase === 'done') nextYear(d);
    wait -= 0.05;
    if (wait <= 0) {
      bot.act(d, r);
      wait = bot.every ?? 0.05;
    }
    stepBand(d, 0.05);
  }
  expect(d.phase).toBe('over');
  return d;
}
const N = 80;
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const LEVELS: [Level, number][] = [['entry', 0], ['advanced', 0], ['advanced', 1], ['advanced', 2], ['advanced', 3]];

describe('Policy Band', () => {
  const t: Record<string, number[]> = {};
  for (const [name, bot] of Object.entries(BOTS)) {
    const runs = LEVELS.map(([l, rank]) => Array.from({ length: N }, (_, s) => play(bot, rank, s + 1, l)));
    t[name] = runs.map((x) => Math.round(mean(x.map(bandScore))));
    if (process.env.SHOW) {
      const m = (f: (o: NonNullable<ReturnType<typeof flown>[number]['out']>) => number, k = 1) => runs.map((x) => mean(x.flatMap((d) => flown(d).map((y) => f(y.out!)))).toFixed(k)).join(' ');
      console.log(name.padEnd(12), t[name].join('\t'), '| steady', runs.map((x) => mean(x.map(steadyYears)).toFixed(1)).join(' '), '| breaks', m((o) => o.breaks), '| gap', m((o) => o.gap, 2), '| res', m((o) => o.to - o.from, 0), '| beaten', m((o) => o.beaten));
    }
  }
  it('reserves for gusts and the path for lasting news beats every habit', () => {
    t.student.forEach((s, i) => {
      expect(s, `student ${i}`).toBeGreaterThan(80);
      for (const k of ['nothing', 'onlyPath', 'hoarder', 'random']) expect(s - t[k][i], `${k} ${i}`).toBeGreaterThan(30);
      for (const k of ['onlyReserves', 'jumpy']) expect(s - t[k][i], `${k} ${i}`).toBeGreaterThan(15);
    });
  });
  it('buying your dollar spends reserves and lifts it, selling does the reverse', () => {
    for (const way of [1, -1] as const) {
      const a = bandFrom(0, 3, 'entry');
      takeOff(a);
      a.push = way;
      for (let i = 0; i < 20; i++) stepBand(a, 0.05);
      expect(Math.sign(a.x)).toBe(way);
      expect(a.startRes - a.reserves).toBeCloseTo(way * FLOW, 5);
    }
  });
  it('a path that is too flat lets prices climb', () => {
    const at = (p: Path) => {
      const d = bandFrom(0, 9, 'entry');
      takeOff(d);
      d.years[0].news = [];
      d.need = 1;
      setPath(d, p);
      while (d.phase === 'fly') stepBand(d, 0.05);
      return d.price;
    };
    expect(at(0)).toBeGreaterThan(3);
    expect(at(1)).toBeCloseTo(2, 1);
    expect(at(2)).toBeLessThan(1);
  });
  it('breaking the band costs reserves, and beating an attack earns some', () => {
    const d = bandFrom(0, 4, 'advanced');
    takeOff(d);
    d.x = 0.995;
    d.v = 0.5;
    const before = d.reserves;
    const hit = stepBand(d, 0.05).find((e) => e.kind === 'break');
    expect(hit).toBeTruthy();
    expect(before - d.reserves).toBeCloseTo(BREAK, 5);
    const won = LEVELS.map(([l, k]) => play(BOTS.careful, k, 2, l)).reduce((a, q) => a + flown(q).reduce((s, y) => s + y.out!.beaten, 0), 0);
    expect(won * BEAT).toBeGreaterThan(0);
  });
  it('the path cannot be flicked back and forth, and the band moves once a year on Advanced only', () => {
    const d = bandFrom(0, 4, 'advanced');
    takeOff(d);
    expect(setPath(d, 2)).toBe(true);
    expect(setPath(d, 1)).toBe(false);
    for (let i = 0; i < WAIT * 20 + 2; i++) stepBand(d, 0.05);
    d.x = 0.7;
    expect(setPath(d, 1)).toBe(true);
    expect(recentre(d)).toBe(true);
    expect(Math.abs(d.x)).toBeLessThan(0.1);
    d.x = 0.7;
    expect(recentre(d)).toBe(false);
    const e = bandFrom(0, 4, 'entry');
    takeOff(e);
    e.x = 0.7;
    expect(recentre(e)).toBe(false);
  });
  it('lasting news never asks for a path that does not exist, and headlines do not repeat in a year', () => {
    for (const [l, k] of LEVELS)
      for (let s = 1; s < 60; s++) {
        const d = bandFrom(k, s, l);
        for (const y of d.years) {
          let need = y.need as number;
          for (const n of y.news) {
            if (n.kind === 'last') need += n.way;
            expect(need >= 0 && need <= 2).toBe(true);
            expect(n.to).toBeLessThanOrEqual(d.rank.time + 0.01);
          }
          const all = y.news.filter((n) => n.kind !== 'attack').map((n) => n.text);
          expect(new Set(all).size).toBe(all.length);
          expect(year({ ...d, i: 0 })).toBe(d.years[0]);
        }
      }
  });
});

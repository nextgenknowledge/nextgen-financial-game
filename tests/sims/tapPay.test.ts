import { describe, expect, it } from 'vitest';
import { makeRng, type Rng } from '@/game/rng';
import { GATES, ROOM, careful, gangAbout, nextShift, openGates, plan, setMode, sharpShifts, stepTap, suspicion, tapFrom, tapScore, worked, type Level, type Mode, type Tap } from '@/game/sims/tapPay';

type Bot = { every?: number; act: (d: Tap, r: Rng) => void };
const fixed = (f: (d: Tap, g: number) => Mode): Bot => ({ act: (d) => d.gates.forEach((_, g) => setMode(d, g, f(d, g))) });
const BOTS: Record<string, Bot> = {
  careful: { act: careful },
  // What a person can manage: one gate at a time, about every second
  student: {
    every: 0.9,
    act: (d) => {
      const strict: Mode = 2;
      const want = d.gates.map((g): Mode => {
        const risky = g.queue.slice(0, 2).some((p) => p.flag);
        if (g.id === 'train') return 0;
        if (g.id === 'phone') return risky || !d.entry ? strict : 0;
        if (g.id === 'shop') return (risky || gangAbout(d)) && g.queue.length < ROOM ? strict : 1;
        if (g.queue.length >= ROOM - 1) return 0;
        return risky ? strict : 0;
      });
      // The gate with the most to lose first
      const g = d.gates.map((_, i) => i).filter((i) => d.gates[i].mode !== want[i]).sort((a, b) => GATES[d.gates[b].id].loss - GATES[d.gates[a].id].loss)[0];
      if (g !== undefined) setMode(d, g, want[g]);
    },
  },
  // Picks a rule for each gate by what a thief could take, and leaves it
  setAndSit: fixed((d, g) => (d.entry ? (d.gates[g].id === 'phone' ? 2 : 0) : ({ train: 0, food: 0, shop: 1, phone: 2 } as const)[d.gates[g].id])),
  allTap: fixed(() => 0),
  allPin: fixed((d) => (d.entry ? 0 : 1)),
  allCheck: fixed(() => 2),
  backwards: fixed((d, g) => (d.gates[g].id === 'train' ? 2 : 0)),
  random: { every: 1, act: (d, r) => void setMode(d, r.int(0, d.gates.length - 1), r.pick<Mode>([0, 1, 2])) },
};
function play(bot: Bot, rank: number, seed: number, level: Level) {
  const d = tapFrom(rank, seed, level);
  const r = makeRng(seed + 777);
  let wait = 0;
  for (let i = 0; d.phase !== 'over' && i < 5000; i++) {
    if (d.phase === 'ready') openGates(d);
    if (d.phase === 'done') nextShift(d);
    wait -= 0.1;
    if (wait <= 0) {
      bot.act(d, r);
      wait = bot.every ?? 0.1;
    }
    stepTap(d, 0.1);
  }
  expect(d.phase).toBe('over');
  return d;
}
const N = 60;
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const LEVELS: [Level, number][] = [['entry', 0], ['advanced', 0], ['advanced', 1], ['advanced', 2], ['advanced', 3]];

describe('Tap & Pay', () => {
  const t: Record<string, number[]> = {};
  for (const [name, bot] of Object.entries(BOTS)) {
    const runs = LEVELS.map(([l, rank]) => Array.from({ length: N }, (_, s) => play(bot, rank, s + 1, l)));
    t[name] = runs.map((x) => Math.round(mean(x.map(tapScore))));
    if (process.env.SHOW) {
      const m = (f: (o: NonNullable<ReturnType<typeof worked>[number]['out']>) => number) => runs.map((x) => Math.round(mean(x.flatMap((d) => worked(d).map((s) => f(s.out!)))))).join(' ');
      console.log(name.padEnd(9), t[name].join('\t'), '| sharp', runs.map((x) => mean(x.map((d) => sharpShifts(d) / 3)).toFixed(2)).join(' '), '| profit', m((o) => o.profit), '| stolen', m((o) => o.stolen), '| missed', m((o) => o.missed), '| fakes', m((o) => o.fakes));
    }
  }
  it('watching the gates beats every fixed habit', () => {
    t.student.forEach((s, i) => {
      expect(s).toBeGreaterThan(70);
      for (const k of ['allTap', 'allPin', 'allCheck', 'backwards', 'random']) expect(s - t[k][i], `${k} ${i}`).toBeGreaterThan(30);
    });
  });
  it('strict where the loss is large is worth stars on its own', () => t.setAndSit.forEach((s, i) => expect(s - Math.max(t.allTap[i], t.allCheck[i], t.allPin[i])).toBeGreaterThan(10)));
  it('the gang goes where you are weakest', () => {
    const d = tapFrom(0, 5, 'advanced');
    d.gates.forEach((g, i) => setMode(d, i, g.id === 'food' ? 0 : 2));
    openGates(d);
    let gang = 0;
    while (d.phase === 'open') {
      stepTap(d, 0.1);
      if (gangAbout(d)) gang = Math.max(gang, d.gates.find((g) => g.id === 'food')!.queue.filter((p) => p.fake).length);
    }
    expect(gang).toBeGreaterThan(0);
  });
  it('on Advanced most alarms are honest people', () => {
    let flags = 0;
    let fake = 0;
    for (let s = 1; s < 60; s++) for (const k of tapFrom(0, s, 'advanced').shifts) for (const a of k.arrivals) if (a.flag) { flags++; if (a.fake) fake++; }
    expect(fake / flags).toBeLessThan(0.5);
    expect(fake / flags).toBeGreaterThan(0.15);
  });
  it('Entry shows every thief, and never offers a PIN', () => {
    const d = tapFrom(0, 2, 'entry');
    for (const k of d.shifts) for (const a of k.arrivals) expect(a.flag).toBe(a.fake);
    expect(setMode(d, 0, 1)).toBe(false);
    expect(suspicion(d, { id: 0, gate: 0, fake: true, flag: true, state: 'queue', at: 0, look: 0 })).toBe(1);
  });
  it('money adds up and queues never overflow', () => {
    for (let s = 1; s < 25; s++) {
      const d = tapFrom(s % 4, s, 'advanced');
      openGates(d);
      let sum = 0;
      while (d.phase === 'open') {
        for (const e of stepTap(d, 0.05)) sum += e.kind === 'paid' ? e.fee : e.kind === 'robbed' ? -e.loss : 0;
        for (const g of d.gates) expect(g.queue.length).toBeLessThanOrEqual(ROOM);
      }
      expect(sum).toBe(d.profit);
      expect(plan(d).par).toBeGreaterThan(plan(d).lazy);
    }
  });
});

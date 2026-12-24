import { describe, expect, it } from 'vitest';
import { makeRng, type Rng } from '@/game/rng';
import { DUR, GILT_RANKS, LIMIT, LOT, TERMS_, after, allServed, bestHedge, client, giltScore, hedge, lean, levelMeetings, meeting, momentOf, nextMeeting, nextUp, openGilt, ready, riskOf, serve, stepGilt, swingOf, total, worth, type Gilt, type Level } from '@/game/sims/giltDesk';

type Bot = { take: (d: Gilt, r: Rng) => boolean; hedge?: 'end' | 'always' | 'before'; side?: 1 | -1 };
const levelUp = (d: Gilt) => {
  for (let i = 0; i < 30; i++) {
    const h = bestHedge(d);
    if (!h) return;
    hedge(d, h.term, h.side);
  }
};
const BOTS: Record<string, Bot> = {
  // Takes what is worth it, makes room when a trade would tip the beam, and levels at the end
  student: { take: (d) => worth(d, client(d)!) > 0, hedge: 'end' },
  hedgeAll: { take: (d) => client(d)!.earn > 0, hedge: 'always' },
  half: { take: (d) => client(d)!.earn > 0, hedge: 'before' },
  yes: { take: () => true },
  no: { take: () => false },
  onlyBuy: { take: (d) => client(d)!.side > 0 },
  random: { take: (_, r) => r.chance(0.5) },
};
function play(bot: Bot, rank: number, seed: number, level: Level) {
  const d = openGilt(rank, makeRng(seed), level);
  const r = makeRng(seed + 555);
  for (let i = 0; d.phase !== 'over' && i < 30000; i++) {
    const c = client(d);
    if (c) {
      const yes = bot.take(d, r);
      if (yes && bot.hedge && Math.abs(after(d, c)) > LIMIT) levelUp(d);
      serve(d, yes && (!bot.hedge || Math.abs(after(d, c)) <= LIMIT));
      if (bot.hedge === 'always') levelUp(d);
    }
    if (d.phase === 'desk' && allServed(d)) {
      if (bot.hedge === 'end') levelUp(d);
      if (bot.hedge === 'before') { const h = bestHedge(d); if (h && Math.abs(lean(d)) > 80) hedge(d, h.term, h.side); }
      ready(d);
    }
    if (d.phase === 'done') nextMeeting(d);
    else stepGilt(d, 0.1);
  }
  expect(d.phase).toBe('over');
  return d;
}
const N = 200;
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const LEVELS: [Level, number][] = [['entry', 0], ['advanced', 0], ['advanced', 1], ['advanced', 2], ['advanced', 3]];

describe('Gilt Desk', () => {
  const t: Record<string, number[]> = {};
  for (const [name, bot] of Object.entries(BOTS)) {
    const runs = LEVELS.map(([l, rank]) => Array.from({ length: N }, (_, s) => play(bot, rank, s + 1, l)));
    t[name] = runs.map((x) => Math.round(mean(x.map(giltScore))));
    if (process.env.SHOW) console.log(name.padEnd(9), t[name].join('\t'), '| level', runs.map((x) => mean(x.map((d) => levelMeetings(d) / d.meetings.length)).toFixed(2)).join(' '), '| profit £k', runs.map((x) => Math.round(mean(x.map((d) => d.profit)))).join(' '), '| worst', runs.map((x) => Math.round(Math.min(...x.map((d) => d.profit)))).join(' '), '| tripped', runs.map((x) => mean(x.map((d) => d.meetings.filter((k) => k.out!.tripped).length)).toFixed(1)).join(' '));
  }
  it('dealing and levelling beats every habit', () => {
    t.student.forEach((s, i) => {
      expect(s).toBeGreaterThan(82);
      for (const k of ['yes', 'no', 'onlyBuy', 'random']) expect(s - t[k][i], `${k} ${i}`).toBeGreaterThan(25);
    });
  });
  it('a rough balance is worth stars', () => t.half.forEach((s) => expect(s).toBeGreaterThan(28)));
  it('a level beam makes no difference whichever way rates go', () => {
    for (let s = 1; s < 60; s++) {
      const d = openGilt(0, makeRng(s), 'advanced');
      d.held = { 2: 40, 10: 0, 30: -5 };
      expect(lean(d)).toBe(0);
      expect(Math.abs(TERMS_.reduce((x, k) => x + swingOf(d, k), 0))).toBeLessThan(1e-9);
      d.held = { 2: 0, 10: 10, 30: 0 };
      // Owning bonds loses when rates rise
      expect(Math.sign(swingOf(d, 10))).toBe(-Math.sign(meeting(d).move));
    }
  });
  it('when long and short rates part ways, like with like is safer', () => {
    expect(riskOf({ 2: 40, 10: 0, 30: -5 }, true)).toBeGreaterThan(riskOf({ 2: 0, 10: 0, 30: 0 }, true));
    expect(riskOf({ 2: 40, 10: 0, 30: -5 }, false)).toBe(0);
  });
  it('Entry can always be levelled exactly with 10-year bonds', () => {
    for (let s = 1; s < 100; s++)
      for (const k of openGilt(0, makeRng(s), 'entry').meetings)
        for (const c of k.clients) expect(Math.abs(momentOf(c)) % (LOT[10] * DUR[10])).toBe(0);
  });
  it('nobody is asked for the impossible: clients come one at a time and all fit before the clock', () => {
    GILT_RANKS.forEach((_, rank) => {
      for (let s = 1; s < 40; s++) {
        const d = openGilt(rank, makeRng(s), 'advanced');
        let seen = 0;
        for (let i = 0; d.phase === 'desk' && i < 2000; i++) {
          seen += stepGilt(d, 0.05).filter((e) => e.kind === 'client').length;
          if (client(d) && nextUp(d)) expect(client(d)!.id).toBeLessThan(nextUp(d)!.id);
          if (client(d) && i % 40 === 0) serve(d, false);
        }
        expect(seen).toBe(d.rank.clients);
        for (const k of d.meetings) expect(k.par).toBeGreaterThan(0);
      }
    });
  });
  it('leaning too far closes you out', () => {
    const d = openGilt(0, makeRng(3), 'advanced');
    for (let i = 0; i < 5; i++) hedge(d, 30, 1);
    expect(total(d.held)).toBeGreaterThan(LIMIT);
    for (let i = 0; i < 80 && !d.tripped; i++) stepGilt(d, 0.05);
    expect(d.tripped).toBe(true);
    expect(lean(d)).toBe(0);
  });
});

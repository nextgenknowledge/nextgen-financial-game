/** Sims whose results depend on luck: careful players must not go home with nothing, run by run and not only on average. */
import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import * as E from '@/game/sims/earningsDesk';
import * as S from '@/game/sims/stormDesk';
import * as V from '@/game/sims/ventureFund';

type Level = 'entry' | 'advanced';
type How = 'careful' | 'guess';
const share = (scores: number[], star: number) => scores.filter((s) => s >= star).length / scores.length;

function storm(seed: number, lv: Level, how: How) {
  const d = S.startStorm(0, makeRng(seed), [], lv);
  const r = makeRng(seed + 5);
  while (d.phase !== 'over') {
    for (const k of d.risks) {
      const pays = k.market / k.expected;
      if (how === 'careful' ? pays > 1.1 : r.chance(0.6)) S.quote(d, k.port.id, how === 'careful' ? (pays > 1.4 ? 'match' : 'ask') : r.pick(['match', 'ask']));
    }
    if (lv === 'advanced')
      for (const l of S.LAYERS) {
        S.setLayer(d, l);
        if (S.bookOf(d).bad <= d.capital * 0.45) break;
      }
    while (!S.bookOf(d).allowed) {
      const k = d.risks.filter((x) => x.quote).sort((a, b) => S.priceRatio(a) - S.priceRatio(b))[0];
      S.quote(d, k.port.id, k.quote);
    }
    S.bind(d);
    while (d.phase === 'sea') S.stepStorm(d, 1);
    S.nextSeason(d);
  }
  return S.stormScore(d);
}
function desk(seed: number, lv: Level, how: How) {
  const s = E.startDesk(0, makeRng(seed), [], lv);
  const r = makeRng(seed + 5);
  while (s.phase !== 'over') {
    E.setLeg(s, 'shares', (how === 'careful' ? E.leanDir(E.company(s)) : r.pick([-1, 1])) * 0.2 * E.BOOK);
    E.releaseReport(s);
    E.ringBell(s);
    E.skipToClose(s);
    E.nextDay(s);
  }
  return E.deskScore(s);
}
function street(seed: number, lv: Level, how: How) {
  const s = V.startFund(0, makeRng(seed), [], lv);
  const r = makeRng(seed + 5);
  while (s.phase !== 'over') {
    for (const f of V.pitching(s)) {
      if (how === 'careful') for (const a of ['unit', 'stay'] as const) V.question(s, f.id, a);
      if (how === 'careful' ? V.pitchLight(f) === 'green' || (V.pitchLight(f) === 'yellow' && V.ltvCac(f) > 2.4) : r.chance(0.5)) V.fund(s, f.id, 1);
    }
    V.closeYear(s);
    while (s.queue.length) {
      const d = s.queue[0];
      const f = s.firms[d.id];
      V.decide(s, how === 'guess' ? r.chance(0.5) : d.kind === 'raise' ? f.grew > 0.6 && !d.down : f.grew < 0.4);
    }
    V.nextYear(s);
  }
  return V.fundScore(s);
}

describe('scores follow choices, not luck', () => {
  for (const [name, play, runs] of [['Storm Desk', storm, 24], ['Earnings Desk', desk, 24], ['Seed Street', street, 150]] as const)
    for (const lv of ['entry', 'advanced'] as const)
      it(`${name}, ${lv}`, () => {
        const of = (how: How) => Array.from({ length: runs }, (_, i) => play(i + 1, lv, how));
        const careful = of('careful');
        const guess = of('guess');
        expect(share(careful, 40)).toBeGreaterThan(0.88);
        expect(share(careful, 65)).toBeGreaterThan(0.75);
        expect(share(guess, 65)).toBeLessThan(0.42);
      });
}, 60000);

/** A great result earns a star even when it was luck, as in real life, but only one, and guessing must not become a plan. */
import { describe, expect, it } from 'vitest';
import { easeScore, withLuck } from '@/activities/world/feedback';
import { makeRng, type Rng } from '@/game/rng';
import * as C from '@/game/sims/cafeCash';
import * as D from '@/game/sims/tradeDocks';
import * as G from '@/game/sims/giltDesk';
import * as L from '@/game/sims/loanDesk';
import * as O from '@/game/sims/startupOffer';

type Level = 'entry' | 'advanced';
type Result = { great: boolean; score: number };
const STEPS = 30000;
/** Players who guess at everything. */
const GUESS: Record<string, (seed: number, lv: Level, r: Rng) => Result> = {
  'Loan Desk': (seed, lv, r) => {
    const d = L.openDesk(0, makeRng(seed), [], lv);
    while (d.phase !== 'years') {
      if (lv === 'advanced') d.sheet.rate = r.range(0.06, 0.18);
      L.rule(d, r.chance(0.6));
      L.nextPerson(d);
    }
    d.phase = 'over';
    return { great: L.greatRun(d), score: L.deskScore(d) };
  },
  'Corner Café': (seed, lv, r) => {
    const d = C.openCafe(0, makeRng(seed), lv);
    for (let i = 0; d.phase === 'open' && i < STEPS; i++) {
      const o = C.openOffer(d);
      if (o) C.answer(d, r.pick(C.choicesOf(d, o)));
      C.stepCafe(d, 0.1);
    }
    return { great: C.greatRun(d), score: C.cafeScore(d) };
  },
  'Startup Offer': (seed, lv, r) => {
    const d = O.openCareer(0, makeRng(seed), lv);
    for (let i = 0; d.phase !== 'over' && i < STEPS; i++) {
      if (d.phase === 'choose') O.accept(d, r.int(0, 2));
      else if (d.phase === 'ask') O.answer(d, r.chance(0.5));
      else if (d.phase === 'buy') O.buyShares(d, r.chance(0.5));
      else if (d.phase === 'done') O.nextChapter(d);
      else O.stepCareer(d, 0.1);
    }
    return { great: O.greatRun(d), score: O.offerScore(d) };
  },
  'Gilt Desk': (seed, lv, r) => {
    const d = G.openGilt(0, makeRng(seed), lv);
    for (let i = 0; d.phase !== 'over' && i < STEPS; i++) {
      if (G.client(d)) G.serve(d, r.chance(0.5));
      if (d.phase === 'desk' && G.allServed(d)) G.ready(d);
      if (d.phase === 'done') G.nextMeeting(d);
      else G.stepGilt(d, 0.1);
    }
    return { great: G.greatRun(d), score: G.giltScore(d) };
  },
  'Trade Finance Docks': (seed, lv, r) => {
    const d = D.openDock(0, makeRng(seed), [], lv);
    let think = 0;
    for (let i = 0; d.phase === 'open' && i < STEPS; i++) {
      D.stepDock(d, 0.1);
      think -= 0.1;
      const s = D.docked(d)[0];
      if (!s || think > 0) continue;
      think = 4;
      const m = r.pick<D.Method | null>(['lc', 'invoice', 'loan', null]);
      if (m) D.finance(d, s.id, m, 'normal', r.chance(0.5));
      else D.decline(d, s.id);
    }
    return { great: D.greatRun(d), score: D.dockScore(d) };
  },
};

describe('a great result always earns a star', () => {
  it('lifts a lucky run to the first star and no further', () => {
    expect(withLuck(0, true, 40, 0.1)).toEqual({ score: 40, lucky: true });
    expect(withLuck(12, false, 40, 0.1)).toEqual({ score: 12, lucky: false });
    expect(withLuck(90, true, 40, 0.9)).toEqual({ score: 90, lucky: false });
    // Already worth stars, but the choices were weak: the results still say so
    expect(withLuck(50, true, 40, 0.3)).toEqual({ score: 50, lucky: true });
  });
  for (const [name, play] of Object.entries(GUESS))
    for (const lv of ['entry', 'advanced'] as const)
      it(`${name}, ${lv}: guessing rarely gets there`, () => {
        const runs = Array.from({ length: 80 }, (_, i) => play(i + 1, lv, makeRng(i + 700)));
        const rescued = runs.filter((x) => withLuck(easeScore(x.score, lv === 'entry'), x.great, 40).score > easeScore(x.score, lv === 'entry')).length;
        if (process.env.SHOW) console.log(name, lv, 'great', runs.filter((x) => x.great).length, 'rescued', rescued, 'of 80');
        expect(rescued / 80).toBeLessThan(0.3);
      });
}, 60000);

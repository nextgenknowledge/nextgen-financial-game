/** Entry and Advanced versions of San Francisco's building games: careful play has to pay on both, and Entry has to be the kinder one. */
import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import type { Difficulty } from '@/game/types';
import { easeScore } from '@/activities/world/feedback';
import * as Shift from '@/game/sims/shiftGames';
import * as Ship from '@/game/sims/shipIt';
import * as Free from '@/game/sims/freelance';
import * as Belt from '@/game/sims/conveyorChaos';
import * as Tax from '@/game/sims/taxDayRush';
import * as Scam from '@/game/sims/scamDefender';

const N = 60;
const avg = (f: (seed: number) => number) => Array.from({ length: N }, (_, i) => f(i + 1)).reduce((a, b) => a + b, 0) / N;

const shiftRun = (seed: number, level: Difficulty, careful: boolean, plan = 0.05) => {
  const rng = makeRng(seed);
  const s = Shift.newShifts(level);
  Shift.choosePlan(s, careful ? plan : 0);
  let wait = 1;
  while (!Shift.finished(s)) {
    if (s.phase === 'board') Shift.startShift(s, careful ? (Shift.isTestDay(s) ? Shift.testJob(s) : s.promoted ?? 'coder') : rng.pick(Shift.JOBS).id, rng);
    if (s.phase === 'double-offer') Shift.decideDouble(s, careful, rng);
    if (s.phase === 'payday') Shift.knock(s);
    Shift.tick(s, 0.1, rng);
    if (s.phase === 'shift' && s.task && (wait -= 0.1) <= 0) {
      Shift.answer(s, rng.chance(careful ? 0.9 : 0.45) ? s.task.answer : (s.task.answer + 1) % 3, rng);
      wait = level === 'entry' ? 1.8 : 1.3;
    }
  }
  return s;
};
const shift = (seed: number, level: Difficulty, careful: boolean) => Shift.shiftScore(shiftRun(seed, level, careful));

const shipRun = (seed: number, level: Difficulty, careful: boolean, ads: 'good' | 'none' | 'early' = 'good') => {
  const rng = makeRng(seed);
  const s = Ship.newShip({ level });
  while (!Ship.finished(s)) {
    if (s.pending === 'bug') Ship.decideBug(s, !careful);
    if (s.pending === 'angel') Ship.decideFunding(s, careful ? Ship.ANGEL : null);
    if (s.pending === 'series') Ship.decideFunding(s, careful || level === 'entry' ? Ship.cleanOffer(s) : Ship.TOUGH);
    if (careful && s.month >= 2 && s.engineers < 4 && Ship.runway(s) > 4) Ship.hire(s);
    if (!careful && s.engineers < 6) Ship.hire(s);
    if (s.launched && careful && !s.shipped.includes('chat')) Ship.setFocus(s, 'chat');
    if (s.launched && !careful) Ship.setFocus(s, level === 'entry' ? 'dark' : 'video');
    if (ads !== 'none' && careful && (ads === 'early' ? !s.shipped.includes('chat') : s.shipped.includes('pay')) && s.adCost < 200 && Ship.runway(s) > (ads === 'early' ? 2.5 : 5)) Ship.advertise(s);
    Ship.tick(s, 0.1, rng);
    for (const b of [...s.bugs]) if (careful ? b.age > 1.2 && rng.chance(0.2) : rng.chance(0.01)) Ship.squash(s, b.id);
  }
  return s;
};
const ship = (seed: number, level: Difficulty, careful: boolean) => Ship.shipScore(shipRun(seed, level, careful));

const freeRun = (seed: number, level: Difficulty, careful: boolean, o: { deposit?: boolean; retainer?: boolean; bust?: boolean } = {}) => {
  const rng = makeRng(seed);
  const s = Free.newFreelance({ level, bust: o.bust });
  let work = 0;
  while (!Free.finished(s)) {
    if (s.phase === 'monday') {
      if (s.retainerAsk) Free.decideRetainer(s, careful && o.retainer !== false);
      Free.setRate(s, careful ? Free.fairRate(s) * (s.retainer ? 1.15 : 1.05) : 25);
      Free.setPot(s, careful ? 0.25 : 0);
      Free.setDeposit(s, !!o.deposit);
      Free.startWeek(s);
    }
    Free.tick(s, 0.1, rng);
    for (const x of [...s.offers]) {
      if (x.age < 1) continue;
      if (Free.strain(x) + s.booked <= (careful ? Free.CAPACITY + 4 : 999) && !(careful && x.rush)) Free.accept(s, x.id, rng);
      else Free.decline(s, x.id);
    }
    if ((work -= 0.1) <= 0 && s.todo.length) (Free.tap(s, s.todo[0].next), (work = 0.5));
  }
  return s;
};
const free = (seed: number, level: Difficulty, careful: boolean) => Free.freelanceScore(freeRun(seed, level, careful));

/** Careful: takes about a second an item, and now and then gets one wrong. */
const belt = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = Belt.newConveyor(rng, level);
  let wait = 0;
  while (!Belt.finished(s)) {
    Belt.tick(s, 0.1, rng);
    wait -= 0.1;
    const front = [...s.belt].sort((a, b) => b.pos - a.pos)[0];
    if (wait > 0 || !front) continue;
    Belt.sort(s, careful && rng.chance(0.88) ? Belt.rightBin(s, front) : rng.pick(['need', 'want', 'save'] as const));
    wait = 1.4;
  }
  return Belt.conveyorScore(s);
};

const taxRun = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = Tax.newTax(rng, level);
  const per = careful ? 3 : 3.4;
  let wait = per;
  while (!Tax.finished(s)) {
    Tax.tick(s, 0.1);
    if (s.pending === 'missing') Tax.decideMissing(s, careful);
    if (s.pending === 'loan') Tax.decideLoan(s, !careful);
    const p = Tax.paper(s);
    if (!p || (wait -= 0.1) > 0) continue;
    wait = per;
    Tax.drop(s, rng.chance(careful ? 0.92 : 0.45) ? p.box : rng.pick(Tax.boxesFor(level)).id);
  }
  return s;
};
const tax = (seed: number, level: Difficulty, careful: boolean) => Tax.taxScore(taxRun(seed, level, careful));

const scamRun = (seed: number, level: Difficulty, careful: boolean, reports = careful) => {
  const rng = makeRng(seed);
  const s = Scam.newDefender(level);
  let react = 0;
  if (!careful) [0, 1, 2].forEach((l) => Scam.place(s, l, Scam.kindsFor(s, l)[0]));
  while (!Scam.finished(s)) {
    Scam.tick(s, 0.1, rng);
    if (reports && s.claim && s.claim.left < 4) Scam.report(s);
    if (!careful || (react -= 0.1) > 0) continue;
    // One lane at a time, as a person would: the most urgent wrong defence first
    const next = s.scams.filter((c) => c.pos < Scam.LINE && c.pos > 0.12).sort((a, b) => b.pos - a.pos);
    const fix = next.find((c) => s.lanes[c.lane].tower !== c.kind && !next.some((o) => o.lane === c.lane && o.pos > c.pos));
    if (fix) (Scam.place(s, fix.lane, rng.chance(0.92) ? fix.kind : rng.pick(Scam.kindsFor(s, fix.lane))), (react = 0.8));
  }
  return s;
};
const scam = (seed: number, level: Difficulty, careful: boolean) => Scam.defenderScore(scamRun(seed, level, careful));

describe('San Francisco games on Entry and Advanced', () => {
  for (const [name, play] of Object.entries({ shift, ship, free, belt, tax, scam }))
    it(`${name}: careful play pays on both levels, and Entry is kinder`, () => {
      const at = (l: Difficulty, c: boolean) => avg((s) => easeScore(play(s, l, c), l === 'entry'));
      const t = { entryCareful: at('entry', true), entryCareless: at('entry', false), advancedCareful: at('advanced', true), advancedCareless: at('advanced', false) };
      if (process.env.SHOW) console.log(name, JSON.stringify(Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Math.round(v)]))));
      expect(t.entryCareful).toBeGreaterThan(65);
      expect(t.entryCareful).toBeGreaterThan(t.entryCareless + 8);
      expect(t.advancedCareful).toBeGreaterThan(t.advancedCareless + 8);
      expect(t.entryCareful).toBeGreaterThanOrEqual(t.advancedCareful);
      expect(t.advancedCareful).toBeGreaterThan(45);
    });

  it('taking the whole 401(k) match beats skipping it, and saving too much leaves bills unpaid', () => {
    const v = (plan: number) => avg((s) => Shift.packageValue(shiftRun(s, 'advanced', true, plan)));
    const short = (plan: number) => avg((s) => (Shift.shortFee(shiftRun(s, 'advanced', true, plan)) ? 1 : 0));
    if (process.env.SHOW) console.log('plans', Shift.PLANS.map((p) => [p, Math.round(v(p)), short(p).toFixed(2)].join(':')).join(' '), 'net', Math.round(avg((s) => Shift.netPay(shiftRun(s, 'advanced', true, 0.05)))));
    expect(v(0.05)).toBeGreaterThan(v(0) + 30);
    expect(short(0.1)).toBeGreaterThan(short(0.05));
    expect(Shift.saved401k(shiftRun(1, 'entry', true))).toBe(0);
  });

  it('adverts pay best once users stay and pay', () => {
    const v = (a: 'good' | 'none' | 'early') => avg((s) => Ship.yourStake(shipRun(s, 'advanced', true, a)));
    if (process.env.SHOW) console.log('ads', Math.round(v('good')), Math.round(v('none')), Math.round(v('early')));
    expect(v('good')).toBeGreaterThan(v('none'));
    expect(v('good')).toBeGreaterThan(v('early') * 1.03);
  });

  it('a retainer steadies the work, and a deposit limits a bad debt', () => {
    const v = (o: { deposit?: boolean; retainer?: boolean; bust?: boolean }) => avg((s) => Free.net(freeRun(s, 'advanced', true, o)));
    const lost = (deposit: boolean) => avg((s) => freeRun(s, 'advanced', true, { bust: true, deposit }).badDebt);
    if (process.env.SHOW) console.log('retainer', Math.round(v({})), Math.round(v({ retainer: false })), 'deposit', Math.round(v({ deposit: true })), 'with bust', Math.round(v({ bust: true })), Math.round(v({ bust: true, deposit: true })), 'lost', Math.round(lost(false)), Math.round(lost(true)));
    expect(v({})).toBeGreaterThan(v({ retainer: false }));
    expect(v({ bust: true, deposit: true })).toBeGreaterThan(v({ bust: true }));
    expect(lost(true)).toBeLessThan(lost(false) * 0.7);
  });

  it('Entry keeps the Seed Street unlocks', () => {
    expect(Ship.cleanOffer(Ship.newShip({ winter: true, level: 'entry' }))).toBe(Ship.WINTER);
    expect(freeRun(3, 'entry', true, { bust: true }).badDebt).toBeGreaterThan(0);
    expect(freeRun(3, 'entry', true).lateClient).toBeNull();
  });

  it('every tax paper has a box on its level, and only interest comes off for student loans', () => {
    for (const level of ['entry', 'advanced'] as const) {
      const ids = Tax.boxesFor(level).map((b) => b.id);
      for (let seed = 1; seed < 60; seed++) for (const c of Tax.makeCustomers(makeRng(seed), level)) for (const p of c.papers) expect(ids).toContain(p.box);
    }
    const base = { wages: 30_000, withheld: 0, side: 0, interest: 0, expense: 0 };
    expect(Tax.refund({ ...base, student: 1000 }) - Tax.refund(base)).toBe(120);
    expect(Tax.refund({ ...base, student: 9000 })).toBe(Tax.refund({ ...base, student: Tax.STUDENT_CAP }));
  });

  it('a fast report wins back card losses but never wires or gift cards', () => {
    const got = avg((s) => scamRun(s, 'advanced', true).recovered);
    expect(got).toBeGreaterThan(0);
    const s = Scam.newDefender('advanced');
    s.claim = { kind: 'impostor', amount: 100, from: 'x', left: 3 };
    expect(Scam.report(s)).toBe(0);
    s.claim = { kind: 'login', amount: 100, from: 'x', left: 3 };
    expect(Scam.report(s)).toBe(80);
    expect(Scam.report(s)).toBeNull();
  });

  it('Entry runs are shorter than the originals', () => {
    const mins = (l: Difficulty) => Math.round(avg((s) => scamRun(s, l, true).t));
    const taxes = (l: Difficulty) => Math.round(avg((s) => taxRun(s, l, true).t));
    if (process.env.SHOW) console.log('seconds', 'scam', mins('entry'), mins('advanced'), 'tax', taxes('entry'), taxes('advanced'));
    expect(mins('entry')).toBeLessThan(120);
    expect(mins('advanced')).toBeLessThan(170);
  });
});

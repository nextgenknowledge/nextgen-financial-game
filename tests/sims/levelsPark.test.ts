/** Entry and Advanced versions of the Park's building games: careful play has to pay on both, and Entry has to be the kinder one. */
import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import type { Difficulty } from '@/game/types';
import { easeScore } from '@/activities/world/feedback';
import * as Bank from '@/game/sims/bank';
import * as Credit from '@/game/sims/credit';
import * as Life from '@/game/sims/lifeIn60';
import * as Land from '@/game/sims/landlord';
import * as Pets from '@/game/sims/petHotel';
import * as Flip from '@/game/sims/flipRoom';
import * as Drop from '@/game/sims/dropDay';
import * as City from '@/game/sims/mayor';
import * as Rooms from '@/game/sims/mysteryRooms';
import * as Trip from '@/game/sims/backpacker';
import * as Arcade from '@/game/sims/arcade';

const N = 80;
const avg = (f: (seed: number) => number, n = N) => Array.from({ length: n }, (_, i) => f(i + 1)).reduce((a, b) => a + b, 0) / n;
const both = (name: string, play: (seed: number, level: Difficulty, careful: boolean) => number) => {
  const t = Object.fromEntries((['entry', 'advanced'] as Difficulty[]).flatMap((l) => [true, false].map((c) => [`${l}${c ? 'Careful' : 'Careless'}`, avg((s) => easeScore(play(s, l, c), l === 'entry'))]))) as Record<'entryCareful' | 'entryCareless' | 'advancedCareful' | 'advancedCareless', number>;
  if (process.env.SHOW) console.log(name, JSON.stringify(Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Math.round(v)]))));
  return t;
};

const bank = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = Bank.newBank({ easy: level === 'entry', hikes: level === 'advanced' });
  let id = 0;
  while (!s.lost && s.week < Bank.MONTHS) {
    for (let i = 0; i < Bank.APPS_PER_MONTH; i++) {
      const a = Bank.applicant(rng, id++);
      if (!careful || (Bank.riskLight(s, a) === 'good' && (s.vault - a.amount) / s.deposits > 0.15)) Bank.approve(s, a);
    }
    const r = Bank.endMonth(s, rng);
    if (careful && r.hike) [s.saveRate, s.loanRate] = [s.rival.save, s.rival.loan];
    const sit = Bank.situationFor(s);
    if (sit) Bank.resolveSituation(s, sit.id, careful ? sit.id !== 'sell-loans' && sit.id !== 'big-deposit' : false);
  }
  return Bank.bankScore(s);
};
const credit = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = Credit.newCredit({ easy: level === 'entry', penalty: level === 'advanced' });
  while (!s.lost && s.month < s.months) {
    for (let i = 0; i < 2; i++) {
      const p = Credit.purchase(rng, i);
      const how = careful ? (!p.need ? 'skip' : (s.balance + p.amount) / s.limit < 0.25 ? 'card' : 'debit') : 'card';
      if (!Credit.buy(s, p, how)) Credit.buy(s, p, how === 'card' ? 'debit' : 'card');
    }
    Credit.payStatement(s, careful ? 'full' : rng.next() < 0.2 ? 'late' : 'min');
  }
  return Credit.climbScore(s);
};
const land = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const easy = level === 'entry';
  const s = Land.newLandlord(easy);
  const homes = Land.listings(rng, easy);
  const leaves = (h: Land.Listing, d: number) => h.rent - Land.monthlyPayment(h.price * (1 - d)) - Land.running(h, h.price * (1 - d));
  const h = careful ? homes.reduce((a, b) => (leaves(b, 0.2) > leaves(a, 0.2) ? b : a)) : homes[0];
  if (!Land.buyHome(s, h, careful ? 0.2 : 0.1, !careful && !easy)) Land.buyHome(s, h, 0.1);
  let id = 0;
  while (!s.lost && s.month < s.months) {
    for (let i = 0; i < 2 && !s.tenant; i++) {
      const a = Land.applicant(rng, h.rent, id++);
      if (!careful || Land.tenantLight(a) === 'good' || s.vacantMonths > 3) Land.accept(s, a);
    }
    if (careful) Land.fixRepair(s);
    Land.endMonth(s, rng);
  }
  return Land.landlordScore(s);
};
const pets = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = Pets.newHotel(rng, careful, level);
  const quick = level === 'entry' ? 1.2 : 0.75;
  let id = 0;
  while (!s.lost && s.night < s.nights) {
    Pets.startNight(s, careful ? 45 : 90);
    let [arrive, act] = [0.4, 0];
    while (s.t < Pets.NIGHT_SECONDS) {
      Pets.tickGuests(s, 0.1);
      if ((arrive -= 0.1) <= 0) (Pets.arrive(s, rng, id++), (arrive = (1.6 + rng.next() * 1.2) * (level === 'entry' ? 1.5 : 1)));
      if ((act -= 0.1) <= 0) {
        const k = s.kennels.map((g, i) => ({ g, i })).filter((x) => x.g).sort((a, b) => a.g!.patience - b.g!.patience)[0];
        if (k) Pets.serve(s, k.i);
        act = careful ? quick : quick * 2.4;
      }
      if (!s.vet && s.night === s.vetNight && s.t > 12) Pets.vetEmergency(s, rng);
    }
    Pets.endNight(s);
  }
  return Pets.hotelScore(s);
};
const flip = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = Flip.newFlip(rng, level);
  let id = 0;
  while (!s.lost && s.client < s.clients.length) {
    const c = s.clients[s.client];
    for (let i = 0; i < (level === 'entry' ? 10 : 12); i++) {
      const o = Flip.nextOffer(s, rng, id++);
      if (level === 'advanced' && i === 7 && s.client > 0) s.budgetCut = true;
      const rest = 4 - Object.keys(s.room).length;
      if (careful ? !s.room[o.slot] && s.spent + o.price + rest * 90 <= Flip.budget(s) * (level === 'advanced' && !s.budgetCut ? 0.85 : 1) && (o.style === c.style || Flip.priceLight(o) === 'good' || i > 6) : !s.room[o.slot]) Flip.buy(s, o);
    }
    Flip.handOver(s);
  }
  return Flip.flipScore(s);
};
const drop = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = Drop.newStudio(level);
  while (!s.lost && s.drop < s.drops) {
    const plan: Drop.DropPlan = careful ? { fabric: 'basic', units: 0, price: 28 } : { fabric: 'premium', units: 0, price: 75 };
    plan.units = Math.min(careful ? Drop.likelySales(plan) : 90, Math.floor(s.cash / Drop.unitCost(plan.fabric)));
    Drop.launch(s, plan);
    while (s.t < Drop.DROP_SECONDS) {
      Drop.tick(s, 0.1, rng);
      const left = plan.units * (1 - s.t / Drop.DROP_SECONDS);
      if (careful && Math.abs((s.t % 5) - 2.5) < 0.05) Drop.setPrice(s, s.stock < left * 0.7 ? s.plan!.price * 1.12 : s.stock > left * 1.25 ? s.plan!.price * 0.9 : s.plan!.price);
    }
    Drop.closeDrop(s);
  }
  return Drop.dropScore(s);
};
const mayor = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = City.newCity(rng, level);
  while (!s.lost && s.month < s.months) {
    for (let e = 0; e < 2; e++) {
      const ev = City.rollEvent(s, rng);
      if (ev?.kind === 'grant') s.treasury += ev.amount;
      if (ev?.kind === 'storm') City.payStorm(s, ev, careful && s.treasury > ev.cost ? 'cash' : 'bond');
      const kinds: City.Service[] = careful ? ['bus', 'park', 'school'] : ['school'];
      const kind = kinds[s.servicesBuilt % kinds.length];
      const free = s.tiles.map((t, i) => ({ t, i, h: City.tileHappiness(s, i) })).filter((x) => !x.t.service);
      const at = careful ? free.sort((a, b) => a.h - b.h || b.t.pop - a.t.pop)[0] : free[0];
      const after = City.monthlyRevenue(s) - City.monthlyUpkeep(s) - City.SERVICES[kind].upkeep;
      if (at && (!careful || (after > 0 && s.treasury - City.SERVICES[kind].build > 40_000))) City.build(s, at.i, kind);
    }
    City.endMonth(s);
  }
  return City.mayorScore(s);
};
const rooms = (seed: number, level: Difficulty, careful: boolean) => {
  const s = Rooms.newMystery(makeRng(seed), level);
  while (!s.lost && s.room < s.level.rooms) {
    const room = s.rooms[s.room];
    for (const l of room.lines) {
      s.timeLeft -= level === 'entry' ? 5 : 3.5;
      if (l.issue || (!careful && !Rooms.roomSolved(s))) Rooms.tap(s, l);
    }
    if (s.timeLeft <= 0) Rooms.timeUp(s);
    else Rooms.nextRoom(s);
  }
  return Rooms.mysteryScore(s);
};
const backpack = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = Trip.newDash(level);
  let [legs, id] = [Trip.routes(s, rng), 0];
  while (!s.done && !s.lost) {
    if (!s.moving && !s.way) Trip.chooseMoney(s, careful ? 'atm' : 'kiosk');
    if (!s.moving && s.stay % 4 === 1) {
      const o = Trip.offer(s, rng, id++);
      if (!careful || Trip.costUsd(o.local, Trip.city(s.at), s.way, false, s.drift) / o.memories < 11) Trip.buy(s, o, !careful);
    }
    if (!s.moving && s.stay >= Trip.MIN_STAY) {
      const r = careful ? legs.filter((l) => l.mode === 'train').sort((a, b) => a.usd - b.usd)[0] : legs[Math.floor(rng.next() * legs.length)];
      Trip.depart(s, r, rng);
    }
    if (Trip.advance(s, 1) === 'arrived') legs = Trip.routes(s, rng);
  }
  return Trip.dashScore(s);
};
const life = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = Life.newLife(level);
  const worth = (c: Life.Choice) => {
    const run = (c.fx.set ?? []).reduce((t, f) => t + ({ job: 240, tutor: 160, phonePlan: -45, stream: -12, gym: -25, bus: -40, car: -160, laptopPlan: -48, hysa: 5, autosave: 5, invested: 5 }[f] ?? 0), 0);
    return (c.fx.cash ?? 0) + (c.fx.savings ?? 0) + run * 4 + (c.fx.happy ?? 0) * (s.happy < 45 ? 14 : 3) - (c.fx.stress ?? 0) * (s.stress > 55 ? 14 : 3);
  };
  while (!s.lost && s.month < Life.MONTHS) {
    for (let i = 0; i < Life.cardsIn(s) && !s.lost; i++) {
      const c = Life.nextCard(s, rng);
      if (c) Life.choose(s, c, careful ? (worth(c.right) > worth(c.left) ? 'right' : 'left') : rng.next() < 0.5 ? 'left' : 'right');
    }
    if (!s.lost) Life.endMonth(s, rng);
  }
  return Life.lifeScore(s);
};
const runner = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = Arcade.newRunner(level);
  let id = 0;
  while (s.t < Arcade.CABINET_SECONDS) {
    const near = s.things.filter((t) => t.y > 0.55 && t.y < 0.95).sort((a, b) => b.y - a.y);
    if (careful && near[0]) s.lane = near[0].kind === 'coin' ? near[0].lane : near.find((t) => t.kind === 'coin')?.lane ?? (near[0].lane + 1) % 3;
    Arcade.stepRunner(s, 0.05, rng, () => id++);
  }
  return Arcade.runnerScore(s);
};

describe('park games on Entry and Advanced', () => {
  const games = { bank, credit, life, land, pets, flip, drop, mayor, rooms, backpack, runner };
  for (const [name, play] of Object.entries(games))
    it(`${name}: careful play pays on both levels, and Entry is kinder`, () => {
      const t = both(name, play);
      expect(t.entryCareful).toBeGreaterThan(65);
      expect(t.entryCareful).toBeGreaterThan(t.entryCareless + 8);
      expect(t.advancedCareful).toBeGreaterThan(t.advancedCareless + 8);
      expect(t.entryCareful).toBeGreaterThanOrEqual(t.advancedCareful);
      expect(t.advancedCareful).toBeGreaterThan(35);
    });

  it('the claw machine always keeps more than it gives, on both levels', () => {
    expect(Arcade.clawEV()).toBeLessThan(0);
    expect(Arcade.prizesEV()).toBeLessThan(0);
    const s = avg((seed) => {
      const rng = makeRng(seed);
      const c = Arcade.newClaw();
      while (c.tokens > 0 && c.grabs < 60) Arcade.grabPrize(c, 0.6, rng);
      return c.tokens;
    });
    expect(s).toBeLessThan(Arcade.CLAW.tokens);
  });
  it('every scam has a reason, and Advanced ones are harder to spot', () => {
    const rng = makeRng(3);
    const seen = new Map<string, Set<string>>();
    for (const l of ['entry', 'advanced'] as Difficulty[])
      for (let i = 0; i < 300; i++) {
        const m = Arcade.spawnMsg(rng, i, 0, 0, l);
        if (m.scam) expect(Arcade.giveaway(m.text).length).toBeGreaterThan(10);
        (seen.get(l) ?? seen.set(l, new Set()).get(l)!).add(m.text);
      }
    expect(seen.get('advanced')!.size).toBeGreaterThan(seen.get('entry')!.size);
  });
});

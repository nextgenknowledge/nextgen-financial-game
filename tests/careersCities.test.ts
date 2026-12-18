/** City careers outside New York: each edge changes its sim, and each unlock changes its building game. */
import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { EDGES, UNLOCKS } from '@/game/careers';
import { CITY_JOBS } from '@/game/cityJobs';
import { askThem, expected, fundingOf, openDesk, questionsOf, now } from '@/game/sims/loanDesk';
import { leased, loanRate, startCrane, type Crane } from '@/game/sims/harbourTower';
import { pitching, startFund } from '@/game/sims/ventureFund';
import { bookOf, expensesOf, markupOf, startStorm } from '@/game/sims/stormDesk';
import { CHECK_COST, check, myIrr, startRoom } from '@/game/sims/auctionRoom';
import { PENALTY_APR, buy, newCredit, payStatement } from '@/game/sims/credit';
import { HIKE, HIKE_MONTH, RIVAL, endMonth, newBank } from '@/game/sims/bank';
import { SIGN_OFF, newDetective } from '@/game/sims/ledgerDetective';
import { PAY_LAG, newGarage, resolve, runQuarter } from '@/game/sims/garageGlobal';
import { CLEAN, WINTER, cleanOffer, newShip } from '@/game/sims/shipIt';
import { BUST_WEEK, newFreelance, tick as flTick, startWeek } from '@/game/sims/freelance';
import { RERATE, newDisaster, premium, roll, setPick, startSeason } from '@/game/sims/disasterYear';
import { INDEX_FEE, decide, newFuture, tick as fyTick, WORK_AGE } from '@/game/sims/futureYou';
import { INFLATION_DAY, costOf, newShop, product, refPrice } from '@/game/sims/shopkeeper';
import { WAR_AT, accepts, newRush } from '@/game/sims/exchangeRush';

describe('every city is a career', () => {
  it('each city sim has two edges and two unlocks, from different building games', () => {
    for (const job of CITY_JOBS) {
      const edges = EDGES.filter((e) => e.sim === job.id);
      const unlocks = UNLOCKS.filter((u) => u.sim === job.id);
      expect(edges, job.id).toHaveLength(2);
      expect(unlocks.map((u) => u.rank).sort(), job.id).toEqual([1, 2]);
      expect(new Set(edges.map((e) => e.from)).size).toBe(2);
      expect(new Set(unlocks.map((u) => u.activity))).toEqual(new Set(edges.map((e) => e.from)));
    }
  });
});

describe('edges change the sims', () => {
  it('Loan Desk: Bureau access adds a question, Cheap deposits lowers funding', () => {
    const d = openDesk(0, makeRng(3), ['bureau-access', 'cheap-deposits']);
    expect(questionsOf(d)).toBe(d.rank.questions + 1);
    expect(['work', 'debt', 'plan'].map((q) => askThem(d, q as 'work')).filter(Boolean)).toHaveLength(3);
    expect(fundingOf(d)).toBe(0.025);
    const b = now(d);
    expect(expected(b, 0.1, 0.05, fundingOf(d))).toBeGreaterThan(expected(b, 0.1, 0.05));
    expect(questionsOf(openDesk(0, makeRng(3)))).toBe(d.rank.questions);
  });

  it('Harbor Tower: Audited books cuts the loan rate, Tenant list fills offices in a quarter', () => {
    const plain = startCrane(0, makeRng(4));
    const edged = startCrane(0, makeRng(4), ['audited-books', 'tenant-list']);
    expect(loanRate(plain) - loanRate(edged)).toBeCloseTo(0.008, 6);
    const office = { use: 'offices', built: 0 } as Crane['floors'][number];
    expect(leased({ ...edged, season: 1 }, office)).toBe(1);
    expect(leased({ ...plain, season: 1 }, office)).toBeLessThan(1);
  });

  it('Seed Street: Product eye and Cash sense open papers without spending hours', () => {
    const s = startFund(0, makeRng(5), ['product-eye', 'cash-sense']);
    for (const f of pitching(s)) expect([...f.asked].sort()).toEqual(['burn', 'stay']);
    expect(s.hours).toBe(s.rank.hours);
    for (const f of pitching(startFund(0, makeRng(5)))) expect(f.asked).toEqual([]);
  });

  it('Storm Desk: Claims know-how trims costs, Pension money makes reinsurance cheaper', () => {
    const plain = startStorm(0, makeRng(6));
    const edged = startStorm(0, makeRng(6), ['claims-knowhow', 'pension-money']);
    expect(expensesOf(edged)).toBeLessThan(expensesOf(plain));
    expect(markupOf(edged)).toBeLessThan(markupOf(plain));
    for (const d of [plain, edged]) for (const k of d.risks) k.quote = 'match';
    const a = bookOf(plain).prices;
    const b = bookOf(edged).prices;
    expect(b[1]).toBeLessThan(a[1]);
    expect(b[0]).toBe(0);
  });

  it('Auction Room: Shop floor makes the first check free, FX desk lifts the return at a price', () => {
    const s = startRoom(0, makeRng(7), ['shop-floor', 'fx-desk']);
    const cash = s.cash;
    expect(check(s, 'earnings')).toBeTruthy();
    expect(s.cash).toBe(cash);
    expect(check(s, 'customers')).toBeTruthy();
    expect(s.cash).toBeCloseTo(cash - CHECK_COST, 9);
    expect(s.looked).toBe(2);
    // With a loan to pay, the cheaper rate lifts the return; with none, it changes nothing
    const a = startRoom(1, makeRng(7), ['fx-desk']);
    const b = startRoom(1, makeRng(7));
    a.view = { ...a.view, turns: 2 };
    b.view = { ...b.view, turns: 2 };
    expect(myIrr(a, 20)).toBeGreaterThan(myIrr(b, 20));
    expect(myIrr(startRoom(1, makeRng(7), ['fx-desk']), 20)).toBeCloseTo(myIrr(startRoom(1, makeRng(7)), 20), 9);
  });
});

describe('unlocks change the building games', () => {
  it('Score Climber: one missed payment moves the card to the penalty rate', () => {
    const s = newCredit({ penalty: true });
    buy(s, { id: 1, label: 'Shoes', icon: '', amount: 200, need: false }, 'card');
    payStatement(s, 'late');
    expect(s.apr).toBe(PENALTY_APR);
    const p = newCredit();
    buy(p, { id: 1, label: 'Shoes', icon: '', amount: 200, need: false }, 'card');
    payStatement(p, 'late');
    expect(p.apr).toBeLessThan(PENALTY_APR);
  });

  it('Run the Bank: rates rise in month 10, once', () => {
    const s = newBank({ hikes: true });
    const rng = makeRng(8);
    let hikes = 0;
    for (let m = 0; m < 14 && !s.lost; m++) if (endMonth(s, rng).hike) hikes++;
    expect(hikes).toBe(s.week >= HIKE_MONTH ? 1 : 0);
    if (s.week >= HIKE_MONTH) expect(s.rival.save).toBeCloseTo(RIVAL.save + HIKE, 9);
    const p = newBank();
    for (let m = 0; m < 14; m++) endMonth(p, makeRng(m));
    expect(p.rival).toEqual(RIVAL);
  });

  it('Ledger Detective: busy season forges from case 1 and splits thefts under sign-off', () => {
    const s = newDetective(makeRng(9), { busy: true });
    const thefts = s.c.lines.filter((l) => l.theft);
    expect(thefts).toHaveLength(3);
    for (const l of thefts) expect(l.amount).toBeLessThan(SIGN_OFF);
    expect(s.c.receipts.some((r) => r.forged)).toBe(true);
    expect(newDetective(makeRng(9)).c.receipts.some((r) => r.forged)).toBe(false);
  });

  it('Garage to Global: slow payers pay for the big order later', () => {
    const run = (slowPay: boolean) => {
      const s = newGarage({ slowPay });
      const rng = makeRng(10);
      s.structure = 'llc';
      s.staff = 6;
      while (s.q < 9) runQuarter(s, rng);
      resolve(s, { id: 'order', jobs: 600 }, true);
      const before = s.cash;
      runQuarter(s, rng);
      return { s, gain: s.cash - before };
    };
    const slow = run(true);
    const fast = run(false);
    expect(slow.s.owed?.due).toBe(9 + PAY_LAG);
    expect(slow.gain).toBeLessThan(fast.gain);
  });

  it('Ship It: a funding winter halves the clean offer', () => {
    expect(cleanOffer(newShip({ winter: true }))).toBe(WINTER);
    expect(cleanOffer(newShip())).toBe(CLEAN);
    expect(WINTER.cash / WINTER.pct).toBeLessThan((CLEAN.cash / CLEAN.pct) / 2);
  });

  it('Freelance Puzzles: the slow client goes bust and never pays', () => {
    const s = newFreelance({ bust: true });
    s.invoices.push({ client: 'Slowpoke Ltd', amount: 300, due: 6, late: true });
    s.lateClient = 'Slowpoke Ltd';
    s.week = BUST_WEEK;
    startWeek(s);
    const ev = flTick(s, 999, makeRng(11));
    expect(ev.some((e) => e.kind === 'bust')).toBe(true);
    expect(s.badDebt).toBe(300);
    expect(s.invoices.some((i) => i.late)).toBe(false);
  });

  it('Disaster Year: a claim pushes that cover up', () => {
    const s = newDisaster(makeRng(12), { rerate: true });
    setPick(s, 'health', 2);
    s.board[0][0] = { kind: 'risk', line: 'health', label: 'Broken leg', icon: '', cost: 15000 };
    const before = premium(s);
    startSeason(s);
    roll(s);
    expect(s.load.health).toBeCloseTo(1 + RERATE, 9);
    expect(premium(s)).toBeGreaterThan(before);
  });

  it('Future You: you pick the fund at 22, and the fee is charged', () => {
    const s = newFuture(makeRng(13), { fees: true });
    let asked = false;
    for (let i = 0; i < 400 && !s.done; i++) {
      if (s.pending) {
        if (s.pending.kind === 'fund') asked = true;
        decide(s, s.pending.kind === 'fund' ? true : true);
      }
      fyTick(s, 10);
    }
    expect(asked).toBe(true);
    expect(s.fee).toBe(INDEX_FEE);
    expect(s.feesPaid).toBeGreaterThan(0);
    expect(WORK_AGE).toBe(22);
  });

  it('Shopkeeper: from day 3 costs rise more than shoppers accept', () => {
    const s = newShop({ inflation: true });
    const milk = product('milk');
    expect(costOf(s, milk)).toBe(milk.cost);
    s.day = INFLATION_DAY;
    expect(costOf(s, milk) / milk.cost).toBeGreaterThan(refPrice(s, milk) / milk.ref);
    expect(costOf({ ...newShop(), day: INFLATION_DAY }, milk)).toBe(milk.cost);
  });

  it('Exchange Booth Rush: savvy travellers expect a lower margin after the price war', () => {
    const s = newRush(makeRng(14), { priceWar: true });
    const savvy = (id: number) => ({ id, name: 'A', kind: 'savvy' as const, side: 'buy' as const, amount: 100 });
    expect(accepts(s, savvy(WAR_AT))).toBeLessThan(accepts(s, savvy(WAR_AT - 1)));
    expect(accepts(newRush(makeRng(14)), savvy(WAR_AT))).toBe(accepts(s, savvy(WAR_AT - 1)));
  });
});

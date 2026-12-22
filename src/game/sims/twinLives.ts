/**
 * Twin Lives (Rent vs Buy Office): twins with the same job and savings. One rents and invests the
 * difference; the other buys a flat with a mortgage. Fifteen years run side by side, and life
 * throws choices at each twin: a house-price slump, a rent rise, a broken boiler, a fix-or-float
 * mortgage rate, a stock-market crash and plenty of chances to spend. The score is how well you
 * played both lives against the wise choice on the same market. Pure model
 * (tests/sims/twinLives.test.ts); the screen is src/activities/kinds/games/TwinLives.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const YEARS = 15;
export const YEAR_SECONDS = 5.5;
export const CARD_SECONDS = 7;
export const PRICE = 250_000;
export const SAVINGS = 35_000;
export const DEPOSIT = 25_000;
export const BUY_FEES = 5_000;
export const RENT0 = 1_050 * 12;
export const RATE0 = 0.045;
export const TERM = 25;
export const CARD_APR = 0.24;
export const CASH_RATE = 0.03;
/** Entry: only the six biggest choices. */
const EASY_CARDS = ['trip2', 'slump', 'boiler', 'rentjump', 'crash', 'car'];
/** Advanced: what a managed fund charges each year on top of an index fund. */
export const FUND_FEE = 0.014;

export interface Market {
  stocks: number[];
  house: number[];
  rateJump: boolean;
}

export interface Twin {
  /** Investments (renter) or emergency savings (buyer, in cash until they sell up). */
  pot: number;
  inStocks: boolean;
  /** Years left out of the market after panic-selling. */
  outYears: number;
  debt: number;
  /** Yearly fund fee on investments (Advanced). */
  fee: number;
  /** Pays only the interest, so the mortgage never shrinks (Advanced). */
  interestOnly: boolean;
  // Buyer only
  owns: boolean;
  value: number;
  balance: number;
  rate: number;
  fixed: boolean;
  payment: number;
  // Renter (and a buyer who sold)
  rent: number;
  spentThisYear: number;
  log: string[];
}

export interface Choice {
  label: string;
  wise: boolean;
}
export interface Card {
  year: number;
  who: 'renter' | 'buyer';
  id: string;
  text: string;
  choices: [Choice, Choice];
}

export interface TwinState {
  level?: Difficulty;
  year: number;
  market: Market;
  renter: Twin;
  buyer: Twin;
  /** Housing budget both twins can afford each year (what the buyer pays at the start). */
  budget: number;
  answered: Record<string, number>;
  wise: number;
  unwise: number;
}

export function annuity(balance: number, rate: number, years: number) {
  if (years <= 0) return balance;
  return (balance * rate) / (1 - Math.pow(1 + rate, -years));
}

export function makeMarket(rng: Rng): Market {
  const stocks: number[] = [];
  const house: number[] = [];
  for (let y = 1; y <= YEARS; y++) {
    // The crash lands at the end of year 8 (the card comes at the start of year 9), then the rebound
    stocks.push(y === 8 ? -0.25 : y === 9 ? 0.22 : y === 10 ? 0.14 : 0.065 + rng.normal() * 0.1);
    // The slump lands at the end of year 3, before the year-4 card
    house.push(y === 3 ? -0.15 : y === 4 ? -0.02 : 0.035 + rng.normal() * 0.03);
  }
  return { stocks, house, rateJump: rng.chance(0.6) };
}

function twin(owns: boolean): Twin {
  const balance = PRICE - DEPOSIT;
  return {
    pot: owns ? SAVINGS - DEPOSIT - BUY_FEES : SAVINGS,
    inStocks: !owns,
    outYears: 0,
    debt: 0,
    fee: 0,
    interestOnly: false,
    owns,
    value: owns ? PRICE : 0,
    balance: owns ? balance : 0,
    rate: RATE0,
    fixed: false,
    payment: owns ? annuity(balance, RATE0, TERM) : 0,
    rent: RENT0,
    spentThisYear: 0,
    log: [],
  };
}

export function newTwins(market: Market, level?: Difficulty): TwinState {
  const buyer = twin(true);
  return { level, year: 1, market, renter: twin(false), buyer, budget: buyer.payment + PRICE * 0.01, answered: {}, wise: 0, unwise: 0 };
}

/** The year's decision cards. */
export function cardsFor(s: TwinState): Card[] {
  const y = s.year;
  const out: Card[] = [];
  const r = s.renter, b = s.buyer;
  const add = (who: Card['who'], id: string, text: string, a: Choice, z: Choice) => out.push({ year: y, who, id, text, choices: [a, z] });
  if (y === 2 || y === 8 || y === 12)
    add('renter', `trip${y}`, `Friends are off on a £3,000 holiday. Use this year's investing money to go?`, { label: 'Go on the trip', wise: false }, { label: 'Keep investing', wise: true });
  if (y === 3)
    add('renter', 'phone', 'The newest phone is out: £1,200. Pay for it from this year\'s investing money?', { label: 'Buy it', wise: false }, { label: 'Keep my phone', wise: true });
  if (y === 11 && b.owns)
    add('buyer', 'cruise', 'A £4,000 cruise, paid from your savings?', { label: 'Book it', wise: false }, { label: 'Stay home', wise: true });
  if (y === 14)
    add('renter', 'car', 'A nicer car: take £8,000 out of your investments?', { label: 'Buy the car', wise: false }, { label: 'Keep the old one', wise: true });
  if (y === 4 && b.owns)
    add('buyer', 'slump', 'House prices just fell 15%. Neighbours are panic-selling. Sell up and rent instead?', { label: 'Sell now', wise: false }, { label: 'Stay put', wise: true });
  if (y === 5 && b.owns)
    add('buyer', 'fix', `Your mortgage deal ends. Fix at 5.2% for the rest, or float at 4.6% (economists warn rates may rise)?`, { label: 'Fix at 5.2%', wise: s.market.rateJump }, { label: 'Float at 4.6%', wise: !s.market.rateJump });
  if (y === 6 && b.owns)
    add('buyer', 'boiler', `The boiler breaks: £3,500 to replace.${b.pot < 3500 ? ' Your savings won\'t cover it all.' : ''} Pay from savings or put it on a credit card at 24%?`, { label: 'Credit card', wise: false }, { label: 'Pay from savings', wise: true });
  if (y === 7)
    add('renter', 'rentjump', 'Your landlord puts the rent up 12%. Move to a cheaper flat (£1,500 to move, rent 10% lower) or stay?', { label: 'Move', wise: true }, { label: 'Stay and pay', wise: false });
  if (y === 9)
    add('renter', 'crash', 'The stock market crashes 25%. Your investments have dropped. Sell everything before it gets worse?', { label: 'Sell', wise: false }, { label: 'Hold on', wise: true });
  if (y === 10 && b.owns)
    add('buyer', 'kitchen', 'A shiny £20,000 kitchen, borrowed on a loan at 9%. It adds about £10,000 to the flat\'s value.', { label: 'Do it', wise: false }, { label: 'Not now', wise: true });
  if (y === 13 && b.owns)
    add('buyer', 'roof', `The roof leaks: £6,000.${b.pot < 6000 ? ' Savings are short.' : ''} Pay from savings or a credit card?`, { label: 'Credit card', wise: false }, { label: 'Pay from savings', wise: true });
  if (s.level === 'advanced') {
    if (y === 4)
      add('renter', 'fund', `An adviser offers a managed fund that "beats the market". It charges ${((FUND_FEE + 0.001) * 100).toFixed(1)}% a year; the index fund charges 0.1%.`, { label: 'Take the managed fund', wise: false }, { label: 'Stay in the index fund', wise: true });
    if (y === 12 && b.owns)
      add('buyer', 'interestonly', `The lender offers interest-only payments: £${Math.round((b.payment - b.balance * b.rate) / 12).toLocaleString('en-GB')} less a month, but the loan stops shrinking.`, { label: 'Go interest-only', wise: false }, { label: 'Keep repaying', wise: true });
  }
  void r;
  return s.level === 'entry' ? out.filter((c) => EASY_CARDS.includes(c.id)) : out;
}

/** Apply an answer (0 or 1, or null when time ran out: counts as the second option). */
export function answer(s: TwinState, c: Card, pick: 0 | 1 | null) {
  const k = pick ?? 1;
  s.answered[c.id] = k;
  if (c.choices[k].wise) s.wise++;
  else s.unwise++;
  const r = s.renter, b = s.buyer;
  const pay = (t: Twin, cost: number, card: boolean) => {
    if (card) t.debt += cost;
    else {
      const fromPot = Math.min(t.pot, cost);
      t.pot -= fromPot;
      t.debt += cost - fromPot;
    }
  };
  switch (c.id) {
    case 'trip2':
    case 'trip8':
    case 'trip12':
      if (k === 0) r.spentThisYear += 3000;
      break;
    case 'phone':
      if (k === 0) r.spentThisYear += 1200;
      break;
    case 'cruise':
      if (k === 0) pay(b, 4000, false);
      break;
    case 'car':
      if (k === 0) r.pot -= 8000;
      break;
    case 'slump':
      if (k === 0) sellUp(b, s);
      break;
    case 'fix':
      b.fixed = k === 0;
      b.rate = k === 0 ? 0.052 : 0.046;
      b.payment = annuity(b.balance, b.rate, TERM - (s.year - 1));
      break;
    case 'boiler':
      pay(b, 3500, k === 0);
      break;
    case 'rentjump':
      if (k === 0) (r.pot -= 1500), (r.rent *= 1.12 * 0.9);
      else r.rent *= 1.12;
      break;
    case 'crash':
      if (k === 0) (r.inStocks = false), (r.outYears = 3);
      break;
    case 'kitchen':
      if (k === 0) (b.debt += 20_000 * 1.25), (b.value += 10_000);
      break;
    case 'fund':
      if (k === 0) r.fee = FUND_FEE;
      break;
    case 'interestonly':
      if (k === 0) (b.interestOnly = true), (b.payment = b.balance * b.rate);
      break;
    case 'roof':
      pay(b, 6000, k === 0);
      break;
  }
}

function sellUp(b: Twin, s: TwinState) {
  b.pot += b.value * 0.96 - b.balance;
  b.owns = false;
  b.value = 0;
  b.balance = 0;
  b.payment = 0;
  b.inStocks = true;
  b.rent = s.renter.rent;
}

/** One year passes for both twins. */
export function advanceYear(s: TwinState) {
  const y = s.year;
  const m = s.market;
  // The rate shock: floating mortgages reprice in year 7
  if (y === 7 && s.buyer.owns && !s.buyer.fixed && s.buyer.rate !== RATE0 && m.rateJump) {
    s.buyer.rate = 0.072;
    s.buyer.payment = annuity(s.buyer.balance, s.buyer.rate, TERM - (y - 1));
  }
  for (const t of [s.renter, s.buyer]) {
    // Market moves on what you hold
    const ret = t.inStocks && t.outYears === 0 ? m.stocks[y - 1] - t.fee : CASH_RATE;
    t.pot *= 1 + ret;
    if (t.outYears > 0 && --t.outYears === 0) t.inStocks = true;
    let housing: number;
    if (t.owns) {
      t.value *= 1 + m.house[y - 1];
      const interest = t.balance * t.rate;
      t.balance = Math.max(0, t.balance - (t.payment - interest));
      housing = t.payment + t.value * 0.01;
    } else {
      housing = t.rent;
      if (!(y === 7 && t === s.renter)) t.rent *= 1.03;
    }
    // Debt grows at its rate, then spare money pays it down before anything is invested
    t.debt *= 1 + CARD_APR;
    let spare = s.budget * Math.pow(1.03, y - 1) - housing - t.spentThisYear;
    if (spare > 0 && t.debt > 0) {
      // Card and loan repayments: about a third of what's owed each year
      const paid = Math.min(t.debt, spare, Math.max(1500, t.debt * 0.33));
      t.debt -= paid;
      spare -= paid;
    }
    t.pot += spare;
    t.spentThisYear = 0;
  }
  s.year++;
}

export const netWorth = (t: Twin) => t.pot + (t.owns ? t.value - t.balance : 0) - t.debt;
export const finished = (s: TwinState) => s.year > YEARS;

/** The same fifteen years, every card answered wisely. */
export function wisePlay(market: Market, level?: Difficulty): TwinState {
  return playOut(newTwins(market, level));
}
/** From here to year 15, every remaining card answered wisely. */
function playOut(s: TwinState): TwinState {
  while (!finished(s)) {
    for (const c of cardsFor(s)) if (s.answered[c.id] === undefined) answer(s, c, c.choices[0].wise ? 0 : 1);
    advanceYear(s);
  }
  return s;
}
/** What an answer is worth by year 15, in pounds, against the other answer on the same market. */
export function effect(s: TwinState, c: Card, pick: 0 | 1): number {
  const end = (k: 0 | 1) => {
    const t = structuredClone(s);
    answer(t, c, k);
    playOut(t);
    return netWorth(t.renter) + netWorth(t.buyer);
  };
  return end(pick) - end(pick ? 0 : 1);
}
/** Each card's two answers, as they read on the end card. */
export const CALLS: Record<string, [string, string]> = {
  trip2: ['First holiday', 'Investing early'],
  trip8: ['Second holiday', 'Skipping a holiday'],
  trip12: ['Third holiday', 'Skipping a holiday'],
  phone: ['The new phone', 'Keeping the old phone'],
  cruise: ['The cruise', 'Skipping the cruise'],
  car: ['The nicer car', 'Keeping the old car'],
  slump: ['Selling the flat in a slump', 'Keeping the flat in a slump'],
  fix: ['Fixing the mortgage', 'Floating the mortgage'],
  boiler: ['Boiler on a credit card', 'Boiler from savings'],
  roof: ['Roof on a credit card', 'Roof from savings'],
  rentjump: ['Moving somewhere cheaper', 'Staying after the rent rise'],
  crash: ['Selling in the crash', 'Holding on in the crash'],
  kitchen: ['Borrowing for a kitchen', 'Skipping the kitchen loan'],
  fund: ['The managed fund', 'Staying in the index fund'],
  interestonly: ['Going interest-only', 'Repaying the mortgage'],
};
/** One line on why each choice matters. */
export const WHY: Record<string, string> = {
  trip2: 'Money invested early has the longest time to grow, so spending it early costs the most.',
  trip8: 'A £3,000 trip also costs whatever that £3,000 would have grown into.',
  trip12: 'A £3,000 trip also costs whatever that £3,000 would have grown into.',
  phone: 'Renting only keeps up with buying if the spare money really gets invested.',
  cruise: 'Those savings are what pays for the next broken boiler.',
  car: 'A car loses value every year. Investments usually gain it.',
  slump: 'Selling after a fall locks it in, and selling costs 4% on top. You only lose the drop if you sell.',
  fix: 'Fixing buys certainty. Floating is cheaper unless rates rise.',
  boiler: 'At 24% interest, a card balance doubles in just over three years. This is what savings are for.',
  roof: 'At 24% interest, a card balance doubles in just over three years. This is what savings are for.',
  rentjump: 'The move costs £1,500 once. The lower rent saves money every month after that.',
  crash: 'The market had already fallen. Sellers keep the loss and usually miss the rebound.',
  kitchen: 'It costs £20,000 plus interest and adds about £10,000 to the value.',
  fund: 'A 1.4% fee sounds small, but it comes out every year, whether or not the fund does well.',
  interestonly: 'The payment falls because you stop buying the flat. The whole loan is still owed at the end.',
};

export function twinScore(s: TwinState): number {
  const w = wisePlay(s.market, s.level);
  const mine = netWorth(s.renter) + netWorth(s.buyer);
  const best = netWorth(w.renter) + netWorth(w.buyer);
  // One point per £1,000 left behind against the wise path
  return Math.round(Math.max(0, Math.min(100, 100 - (best - mine) / 1000)));
}

const gbp = (v: number) => `${v < 0 ? '-' : ''}£${Math.round(Math.abs(v)).toLocaleString('en-GB')}`;

export function lossCause(s: TwinState): string | undefined {
  if (twinScore(s) >= 45) return undefined;
  const a = s.answered;
  if (a.slump === 0) return `Selling in the slump locked in a 15% loss plus selling costs. House prices recovered, but the buyer twin was no longer in the market.`;
  if (a.crash === 0) return `Selling in the crash meant missing the rebound: the market fell 25%, then rose 22% and 14% while the renter twin's money sat in cash.`;
  if (a.kitchen === 0 || a.boiler === 0 || a.roof === 0) return `Borrowing at high interest for repairs and a kitchen ate the buyer twin's spare money for years. Debt at 24% grows faster than almost any investment.`;
  return `Spending the money meant for investing left the renter twin well behind. Renting only keeps up if the difference really gets invested.`;
}

export function takeaway(s: TwinState): string {
  const r = netWorth(s.renter), b = netWorth(s.buyer);
  const winner = r > b ? 'renter' : 'buyer';
  return `After ${YEARS} years the renting twin had ${gbp(r)} and the buying twin ${gbp(b)}. Neither path always wins: the ${winner} came out ahead this time, but either twin falls behind if they panic-sell, borrow at high interest or spend the money meant for saving.`;
}

/**
 * Real Cost Road Trip (Auto Dealer): pick a car and a way to pay, then drive a year on the park's
 * ring road while fuel, insurance, repairs, payments and depreciation add up. A ghost runs the
 * choice you didn't make over the same miles. Pure model (tests/sims/roadTrip.test.ts); the
 * driving is run by src/activities/world/roadTripRunner.tsx.
 */

export type CarId = 'used' | 'new';
export type PayId = 'cash' | 'loan' | 'lease';

export interface CarSpec {
  id: CarId;
  /** Vehicle model used for the test drive (src/data/shop/vehicles.json). */
  model: string;
  name: string;
  icon: string;
  price: number;
  /** Litres per real km (the loop is scaled: 1 game metre = 10 real km of a year's driving). */
  fuelPerKm: number;
  /** Range on a full tank, in real km: about most of one lap of the loop, so you plan a stop each lap. */
  tankKm: number;
  insuranceYear: number;
  /** Value lost in the first year, as a share of the price. */
  depreciation: number;
  /** Chance per month of a breakdown, and what one costs. */
  repairChance: number;
  repairCost: [number, number];
  blurb: string;
}

export const CARS: Record<CarId, CarSpec> = {
  used: { id: 'used', model: 'used-hatch', name: '8-year-old hatchback', icon: '🚗', price: 7000, fuelPerKm: 0.075, tankKm: 4200, insuranceYear: 1100, depreciation: 0.1, repairChance: 0.22, repairCost: [250, 650], blurb: 'Cheap to buy, slow to lose value, but things break.' },
  new: { id: 'new', model: 'compact', name: 'Brand-new compact', icon: '🚙', price: 24000, fuelPerKm: 0.055, tankKm: 5000, insuranceYear: 1700, depreciation: 0.2, repairChance: 0.04, repairCost: [100, 250], blurb: 'Reliable and efficient, but it loses a fifth of its value in year one.' },
};

export interface PaySpec {
  id: PayId;
  name: string;
  icon: string;
  blurb: string;
}

export const PAYS: Record<PayId, PaySpec> = {
  cash: { id: 'cash', name: 'Pay cash', icon: '💵', blurb: 'No interest, but a big chunk of savings is gone on day one.' },
  loan: { id: 'loan', name: '5-year loan at 7.9%', icon: '🏦', blurb: '10% down, then monthly payments with interest. You own the car.' },
  lease: { id: 'lease', name: '3-year lease', icon: '📄', blurb: 'Low payments and no resale worries, but you own nothing and miles are capped.' },
};

/** Money you start the year with, and what you earn each month. */
export const START_SAVINGS = 12000;
export const MONTHLY_INCOME = 1500;
/** Everything else you spend in a month (food, phone, fun) before the car. */
export const LIVING = 1050;
export const LOAN_APR = 0.079;
export const LOAN_MONTHS = 60;
export const LEASE_MONTHS = 36;
/** A lease allows this many km a year; every km over costs extra. */
export const LEASE_KM_YEAR = 12000;
export const LEASE_OVER_PER_KM = 0.15;
/** Advanced: petrol jumps this much from this month on. */
export const FUEL_SPIKE = { month: 6, times: 1.45 } as const;
/** Entry earns a little more a month, so one repair doesn't end the year. */
export const EASY_EXTRA = 150;
/** Real kilometres per game metre driven (the park loop stands in for a year of trips). */
export const KM_PER_METRE = 10;
export const MONTHS = 12;
export const MONTH_SECONDS = 10;

export function monthlyPayment(principal: number, apr = LOAN_APR, months = LOAN_MONTHS): number {
  const r = apr / 12;
  return (principal * r) / (1 - Math.pow(1 + r, -months));
}

/** Monthly lease payment: the depreciation over the term plus a money factor. */
export function leasePayment(car: CarSpec): number {
  const residual = car.price * (1 - car.depreciation * 2.1);
  return (car.price - residual) / LEASE_MONTHS + (car.price + residual) * (LOAN_APR / 24);
}

export interface Ledger {
  upfront: number;
  payments: number;
  interest: number;
  fuel: number;
  insurance: number;
  repairs: number;
  fees: number;
}

export interface TripState {
  car: CarSpec;
  pay: PayId;
  month: number;
  /** Money in the bank. */
  cash: number;
  loanBalance: number;
  /** Real km driven this year. */
  km: number;
  /** Fuel in the tank, as km of range left. */
  fuelKm: number;
  ledger: Ledger;
  /** Set when the money ran out. */
  broke: null | { month: number; cause: string };
  /** A flat tyre waiting to be fixed (you crawl until you reach the repair shop). */
  flat: boolean;
  insuranceBump: number;
}

export function newTrip(carId: CarId, pay: PayId): TripState {
  const car = CARS[carId];
  const s: TripState = {
    car,
    pay,
    month: 0,
    cash: START_SAVINGS,
    loanBalance: 0,
    km: 0,
    fuelKm: car.tankKm,
    ledger: { upfront: 0, payments: 0, interest: 0, fuel: 0, insurance: 0, repairs: 0, fees: 0 },
    broke: null,
    flat: false,
    insuranceBump: 0,
  };
  if (pay === 'cash') s.ledger.upfront = car.price;
  else if (pay === 'loan') {
    s.ledger.upfront = car.price * 0.1;
    s.loanBalance = car.price * 0.9;
  } else s.ledger.upfront = 1000; // lease drive-off fee
  // Sales tax and registration on a purchase; a lease rolls them into the payment
  if (pay !== 'lease') s.ledger.fees += Math.round(car.price * 0.06);
  s.cash -= s.ledger.upfront + s.ledger.fees;
  return s;
}

/** Drive `metres` of game road: fuel burns and the odometer climbs. */
export function drive(s: TripState, metres: number) {
  const km = metres * KM_PER_METRE;
  s.km += km;
  s.fuelKm = Math.max(0, s.fuelKm - km);
}

/** Fill the tank at `pricePerLitre`. Returns what it cost. */
export function refuel(s: TripState, pricePerLitre: number): number {
  const litres = ((s.car.tankKm - s.fuelKm) * s.car.fuelPerKm);
  const cost = Math.round(litres * pricePerLitre * 100) / 100;
  s.fuelKm = s.car.tankKm;
  s.cash -= cost;
  s.ledger.fuel += cost;
  checkBroke(s, 'fuel');
  return cost;
}

/** Fix a breakdown at the repair shop. */
export function repair(s: TripState, cost: number) {
  s.flat = false;
  s.cash -= cost;
  s.ledger.repairs += cost;
  checkBroke(s, 'repairs');
}

export type MonthEvent = { kind: 'breakdown'; cost: number } | { kind: 'insurance'; bump: number } | { kind: 'toll'; cost: number } | null;

/**
 * A month ends: pay, payments, insurance, living costs. `roll` is 0..1 from the run's rng and
 * decides this month's surprise (a breakdown, an insurance renewal, a toll).
 */
export function endMonth(s: TripState, roll: number, roll2: number): MonthEvent {
  s.cash += MONTHLY_INCOME - LIVING;
  // Car payment
  if (s.pay === 'loan') {
    const pmt = monthlyPayment(s.car.price * 0.9);
    const interest = s.loanBalance * (LOAN_APR / 12);
    s.loanBalance = Math.max(0, s.loanBalance - (pmt - interest));
    s.cash -= pmt;
    s.ledger.payments += pmt;
    s.ledger.interest += interest;
  } else if (s.pay === 'lease') {
    const pmt = leasePayment(s.car);
    s.cash -= pmt;
    s.ledger.payments += pmt;
  }
  const ins = s.car.insuranceYear / 12 + s.insuranceBump;
  s.cash -= ins;
  s.ledger.insurance += ins;
  s.month++;
  let ev: MonthEvent = null;
  if (roll < s.car.repairChance) {
    const [lo, hi] = s.car.repairCost;
    ev = { kind: 'breakdown', cost: Math.round(lo + (hi - lo) * roll2) };
    s.flat = true;
  } else if (s.month === 6) {
    // Renewal: insurance goes up for everyone at six months, more for a pricier car
    const bump = Math.round((s.car.insuranceYear * (0.08 + 0.1 * roll2)) / 12);
    s.insuranceBump += bump;
    ev = { kind: 'insurance', bump };
  } else if (roll > 0.85) {
    ev = { kind: 'toll', cost: 25 };
    s.cash -= 25;
    s.ledger.fees += 25;
  }
  checkBroke(s, 'month');
  return ev;
}

function checkBroke(s: TripState, why: 'fuel' | 'repairs' | 'month') {
  if (s.broke || s.cash >= 0) return;
  const biggest = s.pay === 'cash' ? 'paying cash for the car up front left no cushion' : s.pay === 'loan' ? 'the down payment plus monthly loan payments' : 'lease payments';
  s.broke = { month: s.month, cause: `Out of money in month ${s.month + 1}: ${why === 'repairs' ? 'a repair bill landed when your savings were already spent on ' : 'costs piled up on top of '}${biggest}.` };
}

/** What the car is worth at the end of the year (0 on a lease: it goes back). */
export function resaleValue(s: TripState): number {
  if (s.pay === 'lease') return 0;
  return s.car.price * (1 - s.car.depreciation) * Math.max(0.9, 1 - Math.max(0, s.km - 15000) / 200000);
}

/** End of the year: lease mileage charges, and where you stand. */
export function closeYear(s: TripState) {
  // The fuel burnt since the last fill still has to be paid for
  const owed = (s.car.tankKm - s.fuelKm) * s.car.fuelPerKm * ((FUEL_PRICE.near + FUEL_PRICE.far) / 2);
  s.cash -= owed;
  s.ledger.fuel += owed;
  s.fuelKm = s.car.tankKm;
  if (s.pay === 'lease') {
    const over = Math.max(0, s.km - LEASE_KM_YEAR);
    const fee = Math.round(over * LEASE_OVER_PER_KM);
    s.cash -= fee;
    s.ledger.fees += fee;
  }
  checkBroke(s, 'month');
}

/** Money plus what you own minus what you owe: the number to beat. */
export function netPosition(s: TripState): number {
  return s.cash + resaleValue(s) - s.loanBalance;
}

/** The real cost of the car for the year: everything paid plus the value it lost. */
export function yearCost(s: TripState): number {
  const start = START_SAVINGS + MONTHLY_INCOME * s.month - LIVING * s.month;
  return Math.round(start - netPosition(s));
}

/** The ghost: the same miles and surprises, with the other choice. */
export function ghostChoice(car: CarId, pay: PayId): { car: CarId; pay: PayId } {
  // Same car, other way to pay is the clearest comparison; leasing races the loan, the loan races cash
  if (pay === 'lease') return { car, pay: 'loan' };
  if (pay === 'loan') return { car, pay: 'cash' };
  return { car: car === 'used' ? 'new' : 'used', pay: 'cash' };
}

/** A year of errands: drive less than this and the run counts for less, so parking all year can't win. */
export const MIN_KM = 5000;

/** 0..100: how well you came out of the year compared with the best sensible choice. */
export function tripScore(s: TripState, ghost: TripState): number {
  if (s.broke) return 15;
  const mine = yearCost(s);
  const theirs = yearCost(ghost);
  // Beat the ghost and keep the year's car cost low
  const vsGhost = theirs > 0 ? Math.max(0, Math.min(1, (theirs - mine) / theirs + 0.5)) : 0.5;
  const cheap = Math.max(0, Math.min(1, 1 - (mine - 3000) / 9000));
  return Math.round(Math.max(0, Math.min(100, vsGhost * 55 + cheap * 45)) * Math.min(1, s.km / MIN_KM));
}

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;

export function takeaway(s: TripState, extra = 0): string {
  const L = s.ledger;
  const lost = s.pay === 'lease' ? 0 : s.car.price - resaleValue(s);
  const parts = [
    L.payments > 0 && `payments ${usd(L.payments)}${L.interest > 0 ? ` (${usd(L.interest)} of it interest)` : ''}`,
    `fuel ${usd(L.fuel)}`,
    `insurance ${usd(L.insurance)}`,
    L.repairs > 0 && `repairs ${usd(L.repairs)}`,
    lost > 0 && `value lost ${usd(lost)}`,
  ].filter(Boolean);
  return `Your ${s.car.name} really cost ${usd(yearCost(s) + extra)} this year: ${parts.join(', ')}. The sticker price is only the start.`;
}

/** Average pump price per litre; the two stations on the loop sit either side of it. */
export const FUEL_PRICE = { near: 1.65, far: 1.25 } as const;

/**
 * Move the ghost through a month: the same kilometres as you, fuel bought at the average price,
 * and the same month's surprises (with its own car's repair odds).
 */
export function stepGhost(g: TripState, km: number, roll: number, roll2: number) {
  g.km += km;
  const fuel = km * g.car.fuelPerKm * ((FUEL_PRICE.near + FUEL_PRICE.far) / 2);
  g.cash -= fuel;
  g.ledger.fuel += fuel;
  const ev = endMonth(g, roll, roll2);
  if (ev?.kind === 'breakdown') repair(g, ev.cost);
  return ev;
}

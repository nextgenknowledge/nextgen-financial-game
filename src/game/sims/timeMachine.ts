/**
 * Market Time Machine (Market History Tower): ride the elevator from 1928 to 2024, one floor per
 * decade, with $1,000 and a mix of stocks, bonds and cash. The tower shakes through real history:
 * 1929, 1937, the 1970s inflation, Black Monday, the dot-com bust, 2008, 2020 and 2022. At each
 * panic, hold or sell. Pure model (tests/sims/timeMachine.test.ts); the screen is
 * src/activities/kinds/games/TimeMachine.tsx.
 *
 * Yearly US large-company stock total returns (dividends included) follow the widely used
 * S&P 500 series; bond and cash returns and inflation are decade averages, rounded. Close enough
 * to feel every real crash and recovery, not for research.
 */
export const START_YEAR = 1928;
export const END_YEAR = 2024;
export const YEAR_SECONDS = 1;
export const START_MONEY = 1000;
/** Entry rides from 1970, so there are half as many years and fewer panics. */
export const EASY_START = 1970;
/** Advanced: selling at a profit is taxed. */
export const GAINS_TAX = 0.15;

/** Stock total return by year, percent. */
const STOCKS: number[] = [
  43.8, -8.3, -25.1, -43.8, -8.6, 50.0, -1.2, 46.7, 31.9, -35.3, 29.3, -1.1, // 1928-1939
  -10.7, -12.8, 19.2, 25.1, 19.0, 35.8, -8.4, 5.2, 5.7, 18.3, // 1940s
  30.8, 23.7, 18.2, -1.2, 52.6, 32.6, 7.4, -10.5, 43.7, 12.1, // 1950s
  0.3, 26.6, -8.8, 22.6, 16.4, 12.4, -10.0, 23.8, 10.8, -8.2, // 1960s
  3.6, 14.2, 18.8, -14.3, -25.9, 37.0, 23.8, -7.0, 6.5, 18.5, // 1970s
  31.7, -4.7, 20.4, 22.3, 6.2, 31.2, 18.5, 5.8, 16.5, 31.5, // 1980s
  -3.1, 30.2, 7.5, 10.0, 1.3, 37.2, 22.7, 33.1, 28.3, 20.9, // 1990s
  -9.0, -11.9, -22.0, 28.4, 10.7, 4.8, 15.6, 5.5, -36.6, 25.9, // 2000s
  14.8, 2.1, 15.9, 32.1, 13.5, 1.4, 11.8, 21.6, -4.2, 31.2, // 2010s
  18.0, 28.5, -18.0, 26.1, 24.9, // 2020-2024
];

/** Decade averages (percent a year): [bonds, cash, inflation]. 2022 bonds handled below. */
const DECADE: Record<number, [number, number, number]> = {
  1920: [3.5, 3.2, -0.5],
  1930: [4.7, 0.6, -2.0],
  1940: [2.6, 0.4, 5.6],
  1950: [0.7, 1.9, 2.1],
  1960: [2.6, 3.9, 2.5],
  1970: [5.7, 6.3, 7.4],
  1980: [12.6, 8.9, 5.1],
  1990: [8.0, 4.9, 2.9],
  2000: [6.6, 2.8, 2.5],
  2010: [3.4, 0.5, 1.8],
  2020: [1.5, 2.6, 4.2],
};

export function yearReturns(y: number): { stocks: number; bonds: number; cash: number; inflation: number } {
  const d = DECADE[Math.floor(y / 10) * 10];
  const bonds = y === 2022 ? -17.8 : y === 1979 || y === 1980 ? -2 : d[0];
  const inflation = d[2];
  return { stocks: STOCKS[y - START_YEAR] / 100, bonds: bonds / 100, cash: d[1] / 100, inflation: inflation / 100 };
}

export interface Panic {
  year: number;
  /** A headline in the style of the day (paraphrased; our paper is the fictional Fin City Ledger). */
  headline: string;
  /** What actually happened next. */
  after: string;
}

/** Real panics, asked about during the year (so you decide before the year's return lands). */
export const PANICS: Panic[] = [
  { year: 1929, headline: 'STOCKS COLLAPSE IN WILD SELLING: worst day in market history', after: 'Stocks kept falling until 1932, losing over 80% from the top. They were back above the 1929 level, with dividends, by about 1936 for those who held.' },
  { year: 1931, headline: 'BANKS FAIL ACROSS THE NATION as the slump deepens', after: '1931 was the worst year of all (-44%), and then 1933 rose 50% and 1935 rose 47%.' },
  { year: 1937, headline: 'MARKET PLUNGES AGAIN: recovery stalls as factories cut back', after: 'Stocks lost 35% in 1937, then rose 29% in 1938.' },
  { year: 1941, headline: 'WAR! The nation enters the Second World War', after: 'Stocks dipped, then climbed every year from 1942 to 1945, up 36% in 1945 alone.' },
  { year: 1973, headline: 'OIL SHOCK: gas lines, soaring prices and a falling market', after: '1973 and 1974 lost about 37% together; 1975 gained 37% and 1976 another 24%.' },
  { year: 1974, headline: 'PRICES UP 12% IN A YEAR as stocks slide to a 12-year low', after: 'Inflation ate cash and bonds through the decade. Stocks bounced 37% in 1975.' },
  { year: 1987, headline: 'BLACK MONDAY: stocks lose 22% in a single day', after: 'Despite the crash, 1987 ended up 6% for the year, and 1988 gained 17%.' },
  { year: 2001, headline: 'DOT-COM BUBBLE BURSTS: tech fortunes vanish', after: 'Stocks fell three years in a row (2000 to 2002), then rose 28% in 2003.' },
  { year: 2008, headline: 'BANKS COLLAPSE: worst financial crisis since the 1930s', after: 'Stocks lost 37% in 2008, then rose 26% in 2009 and 15% in 2010.' },
  { year: 2020, headline: 'PANDEMIC: markets plunge 34% in a month as the world shuts down', after: 'The fastest crash ever was followed by one of the fastest recoveries: 2020 ended up 18%.' },
  { year: 2022, headline: 'INFLATION HITS 9%: stocks AND bonds fall together', after: 'Stocks lost 18% and bonds 18% in 2022. Stocks rose 26% in 2023 and 25% in 2024.' },
];

export interface Mix {
  stocks: number;
  bonds: number;
  cash: number;
}

export interface MachineState {
  start: number;
  taxed: boolean;
  /** What your holdings cost you, for tax. */
  basis: number;
  taxPaid: number;
  year: number;
  value: number;
  /** Prices since 1928 (for real, inflation-adjusted value). */
  prices: number;
  mix: Mix;
  /** The mix to go back to after a panic sale. */
  saved: Mix;
  inCash: boolean;
  /** Years spent out of the market after panic selling. */
  outYears: number;
  sold: { year: number; back?: number }[];
  held: number[];
  /** All-stocks ghost who never sold. */
  ghost: number;
  /** Best and worst year you lived through. */
  path: { year: number; value: number }[];
}

export function newMachine(mix: Mix, opts: { easy?: boolean; taxed?: boolean } = {}): MachineState {
  const m = norm(mix);
  const start = opts.easy ? EASY_START : START_YEAR;
  return { start, taxed: !!opts.taxed, basis: START_MONEY, taxPaid: 0, year: start, value: START_MONEY, prices: 1, mix: m, saved: m, inCash: false, outYears: 0, sold: [], held: [], ghost: START_MONEY, path: [{ year: start, value: START_MONEY }] };
}

export function norm(m: Mix): Mix {
  const t = m.stocks + m.bonds + m.cash || 1;
  return { stocks: m.stocks / t, bonds: m.bonds / t, cash: m.cash / t };
}

/** Panic for this year, if any (asked before the year's return lands). */
export const panicFor = (y: number) => PANICS.find((p) => p.year === y) ?? null;

/** The tax bill for selling this share of everything you own. */
export const taxOn = (s: MachineState, share: number) => (s.taxed ? Math.max(0, s.value - s.basis) * Math.max(0, share) * GAINS_TAX : 0);
function sellShare(s: MachineState, share: number) {
  const tax = taxOn(s, share);
  // The part you sold has had its gain taxed, so it starts afresh
  if (s.taxed) s.basis += Math.max(0, s.value - s.basis) * share - tax;
  s.value -= tax;
  s.taxPaid += tax;
}

export function decide(s: MachineState, hold: boolean) {
  if (hold) s.held.push(s.year);
  else if (!s.inCash) {
    sellShare(s, 1);
    s.saved = s.mix;
    s.mix = { stocks: 0, bonds: 0, cash: 1 };
    s.inCash = true;
    s.sold.push({ year: s.year });
  }
}

export function getBackIn(s: MachineState) {
  if (!s.inCash) return;
  s.mix = s.saved;
  s.inCash = false;
  const last = s.sold[s.sold.length - 1];
  if (last && last.back === undefined) last.back = s.year;
}

export function setMix(s: MachineState, m: Mix) {
  const to = norm(m);
  sellShare(s, Math.max(0, s.mix.stocks - to.stocks));
  s.mix = to;
  s.inCash = false;
  s.saved = s.mix;
}

/** Live through one year. */
export function liveYear(s: MachineState) {
  const r = yearReturns(s.year);
  s.value *= 1 + s.mix.stocks * r.stocks + s.mix.bonds * r.bonds + s.mix.cash * r.cash;
  s.ghost *= 1 + r.stocks;
  s.prices *= 1 + r.inflation;
  if (s.inCash) s.outYears++;
  s.year++;
  s.path.push({ year: s.year, value: s.value });
}

export const done = (s: MachineState) => s.year > END_YEAR;
export const floorOf = (y: number) => Math.min(11, Math.floor((y - 1920) / 10) + 1);
export const realValue = (s: MachineState) => s.value / s.prices;
export const realCagr = (s: MachineState) => Math.pow(Math.max(1e-6, realValue(s) / START_MONEY), 1 / Math.max(1, s.year - s.start)) - 1;

/** 0..100 by real (after-inflation) growth: about 6.5% a year, what US stocks managed, is a top score. */
export function machineScore(s: MachineState): number {
  return Math.round(Math.max(0, Math.min(100, (realCagr(s) / 0.065) * 92 + (s.sold.length ? 0 : 8))));
}

/** Decades you got through without panic selling: each earns its front page. */
export function frontPages(s: MachineState): number[] {
  const decades: number[] = [];
  for (let d = Math.floor(s.start / 10) * 10; d <= 2020; d += 10) {
    if (s.year <= d) break;
    if (!s.sold.some((x) => x.year >= d && x.year < d + 10)) decades.push(d);
  }
  return decades;
}

export const pageCount = (s: MachineState) => 12 - floorOf(s.start);

export function lossCause(s: MachineState): string | undefined {
  if (machineScore(s) >= 45) return undefined;
  const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
  const first = s.sold[0];
  if (first) return `You sold in the ${first.year} panic${first.back ? ` and didn't get back in until ${first.back}` : ' and never got back in'}, missing the recovery. ${s.outYears} years out of the market cost you years of growth.`;
  if (s.mix.cash + s.mix.bonds > 0.7) return `A mostly cash-and-bond mix barely beat inflation: prices rose about ${Math.round(s.prices)} times since ${s.start}, and your ${usd(s.value)} is worth only ${usd(realValue(s))} in ${s.start} dollars.`;
  return `Your money grew about ${(realCagr(s) * 100).toFixed(1)}% a year after inflation; stocks managed about 6.5%.`;
}

export function takeaway(s: MachineState): string {
  const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
  if (s.taxPaid > 50) return `Selling cost you ${usd(s.taxPaid)} in capital gains tax, money that never got to grow again. $1,000 of stocks held from ${s.start} without selling reached ${usd(s.ghost)}; yours reached ${usd(s.value)}. Tax you put off keeps compounding for you.`;
  return `$1,000 in stocks in ${s.start}, held through every crash, grew to about ${usd(s.ghost)} by the end of ${s.year - 1} (prices rose about ${Math.round(s.prices)} times, so roughly ${usd(s.ghost / s.prices)} in ${s.start} money). Your $1,000 became ${usd(s.value)}. Every crash in this tower was followed by a recovery.`;
}

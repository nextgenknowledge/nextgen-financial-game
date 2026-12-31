/**
 * The 13 assets of the Fin City trading competition: ten of the most widely held stocks and the
 * three best known coins. The names are real; every price move and headline in a run is made up,
 * and the page says so. `base` is the real price on PRICES_AS_OF: each run starts every asset
 * somewhere within 10% of it, so no two runs start alike. Update the bases (and the date) before
 * the contest opens. Server only: nothing under functions/_lib/compete is imported by src/ or app/.
 */

export type AssetKind = 'stock' | 'coin';

export interface Asset {
  /** Its ticker. */
  id: string;
  name: string;
  kind: AssetKind;
  /** What it is, for the chart's heading. */
  what: string;
  /** The "Also moves with" line. */
  alsoAffectedBy: string;
  /** The real price on PRICES_AS_OF. */
  base: number;
  /** Usual size of a day's move, and how strongly it follows the whole market. */
  vol: number;
  beta: number;
}

export const PRICES_AS_OF = '2026-12-31';
/** Starting prices are within this much of `base`, up or down. */
export const START_SPREAD = 0.1;

export const ASSETS: Asset[] = [
  { id: 'NVDA', name: 'Nvidia', kind: 'stock', what: 'Computer chips for AI and games', alsoAffectedBy: 'AI spending by Microsoft, Amazon, Google and Meta', base: 134.85, vol: 0.017, beta: 1.5 },
  { id: 'AAPL', name: 'Apple', kind: 'stock', what: 'iPhones, computers and apps', alsoAffectedBy: 'Shopping, shipping, trade rules', base: 337.33, vol: 0.011, beta: 1 },
  { id: 'TSLA', name: 'Tesla', kind: 'stock', what: 'Electric cars and batteries', alsoAffectedBy: 'Interest rates, fuel prices, Ford, SpaceX', base: 389.99, vol: 0.02, beta: 1.6 },
  { id: 'AMZN', name: 'Amazon', kind: 'stock', what: 'Online shopping and cloud computing', alsoAffectedBy: 'Shopping, shipping costs, AI spending', base: 270.02, vol: 0.013, beta: 1.2 },
  { id: 'MSFT', name: 'Microsoft', kind: 'stock', what: 'Software, cloud computing and Xbox', alsoAffectedBy: 'AI spending, business budgets', base: 457.31, vol: 0.011, beta: 1 },
  { id: 'SPCX', name: 'SpaceX', kind: 'stock', what: 'Rockets and Starlink internet', alsoAffectedBy: 'Launch weather, Tesla, government budgets', base: 152.34, vol: 0.019, beta: 1.3 },
  { id: 'META', name: 'Meta', kind: 'stock', what: 'Facebook, Instagram and WhatsApp', alsoAffectedBy: 'Ad spending, phone privacy rules, AI costs', base: 703.13, vol: 0.014, beta: 1.2 },
  { id: 'GOOGL', name: 'Google', kind: 'stock', what: 'Search, YouTube and cloud (Alphabet)', alsoAffectedBy: 'Ad spending, AI spending, Apple', base: 281.25, vol: 0.012, beta: 1.1 },
  { id: 'NFLX', name: 'Netflix', kind: 'stock', what: 'Streaming shows and movies', alsoAffectedBy: 'Household budgets, YouTube, ad spending', base: 62.28, vol: 0.014, beta: 0.9 },
  { id: 'F', name: 'Ford', kind: 'stock', what: 'Cars and trucks', alsoAffectedBy: 'Interest rates, fuel and metal prices, Tesla', base: 12.38, vol: 0.013, beta: 1 },
  { id: 'BTC', name: 'Bitcoin', kind: 'coin', what: 'The biggest coin', alsoAffectedBy: 'Interest rates, crypto rules', base: 49_200, vol: 0.021, beta: 1.2 },
  { id: 'ETH', name: 'Ethereum', kind: 'coin', what: 'Coin that runs apps and contracts', alsoAffectedBy: 'Bitcoin, crypto rules', base: 1579, vol: 0.025, beta: 1.5 },
  { id: 'XRP', name: 'XRP', kind: 'coin', what: 'Coin for sending money abroad', alsoAffectedBy: 'Bitcoin, bank deals, crypto rules', base: 0.7367, vol: 0.027, beta: 1.5 },
];

export const ASSET_INDEX: Record<string, number> = Object.fromEntries(ASSETS.map((a, i) => [a.id, i]));

/** What the browser may know about an asset (no secret settings). */
export function publicAssets() {
  return ASSETS.map(({ id, name, kind, what, alsoAffectedBy, base }) => ({ id, name, kind, what, alsoAffectedBy, base }));
}

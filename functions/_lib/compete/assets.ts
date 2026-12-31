/**
 * The 15 assets of the Fin City trading competition: 12 made-up companies from
 * src/data/companies.json and 3 made-up coins. The list is the same every run so players can
 * learn how the assets connect; prices and news change every time. Server only: nothing under
 * functions/_lib/compete is imported by src/ or app/ (tests/compete/serverOnly.test.ts checks).
 */

export type AssetKind = 'stock' | 'coin';

export interface Asset {
  id: string;
  name: string;
  kind: AssetKind;
  /** What it is, for the asset card. */
  what: string;
  /** The "Also affected by" line on the asset card. */
  alsoAffectedBy: string;
  /** Starting price range for a new run. */
  price: [number, number];
  /** Short product or project names used in headlines (one or two words). */
  products: string[];
}

export const ASSETS: Asset[] = [
  { id: 'BYTE', name: 'Byte Burger', kind: 'stock', what: 'Fast food', alsoAffectedBy: 'Food costs, how much people are spending', price: [34, 52], products: ['Mega Melt', 'Pixel Fries', 'Night Stack', 'Veggie Byte'] },
  { id: 'LEAF', name: 'Greenleaf Grocers', kind: 'stock', what: 'Grocery stores', alsoAffectedBy: 'Farm costs, weather, shipping delays', price: [22, 38], products: ['Fresh Box', 'Leaf Club', 'Farm Basket', 'Green Cart'] },
  { id: 'FIZZ', name: 'Sparkle Soda', kind: 'stock', what: 'Drinks', alsoAffectedBy: "Hot weather, Byte Burger's sales", price: [18, 30], products: ['Berry Blast', 'Zero Fizz', 'Lime Spark', 'Cola Classic'] },
  { id: 'SOLR', name: 'Solaris Power', kind: 'stock', what: 'Solar energy', alsoAffectedBy: 'Fuel prices, weather, power demand', price: [50, 80], products: ['Sun Farm', 'Roof Kit', 'Sun Battery', 'Sky Panel'] },
  { id: 'ZOOM', name: 'ZoomRail Transit', kind: 'stock', what: 'Trains', alsoAffectedBy: 'Fuel prices, travel, port closures', price: [26, 44], products: ['Night Express', 'Bullet Line', 'Cargo Line', 'City Loop'] },
  { id: 'WAVE', name: 'Bluewave Shipping', kind: 'stock', what: 'Cargo ships', alsoAffectedBy: 'Fuel prices, storms, trade', price: [30, 48], products: ['Ocean Giant', 'Fast Lane', 'Blue Star', 'Sea Hauler'] },
  { id: 'KITE', name: 'CloudKite Tech', kind: 'stock', what: 'Cloud computing', alsoAffectedBy: 'Interest rates, power costs, demand from games', price: [90, 150], products: ['Kite Cloud', 'Data Nest', 'Sky Server', 'Kite AI'] },
  { id: 'ROBO', name: 'RoboRanch Robotics', kind: 'stock', what: 'Farm robots', alsoAffectedBy: 'Interest rates, farm costs, computer chips', price: [40, 70], products: ['Harvest Bot', 'Seed Drone', 'Milk Mate', 'Field Rover'] },
  { id: 'PXLP', name: 'PixelPlay Games', kind: 'stock', what: 'Video games', alsoAffectedBy: 'CloudKite outages, how much people are spending', price: [60, 100], products: ['Comet Riders', 'Block Kingdom', 'Kart Clash', 'Lantern Knights'] },
  { id: 'HEAL', name: 'Healio Health', kind: 'stock', what: 'Clinics and medicine', alsoAffectedBy: 'Flu season, new research', price: [70, 110], products: ['flu shot', 'allergy pill', 'heart drug', 'skin cream'] },
  { id: 'ORBT', name: 'Orbit Outfitters', kind: 'stock', what: 'Sneakers and clothes', alsoAffectedBy: 'Shipping delays, how much people are spending', price: [28, 46], products: ['Orbit Runner', 'Moon Step', 'Comet Hoodie', 'Jet Sneaker'] },
  { id: 'FCBK', name: 'Fin City Bank Corp', kind: 'stock', what: 'Bank', alsoAffectedBy: 'Interest rates, crypto trouble', price: [45, 70], products: ['Saver Plus', 'Teen Card', 'Home Loan', 'Bank App'] },
  { id: 'LANT', name: 'Lanterno', kind: 'coin', what: 'The biggest coin, for saving and spending', alsoAffectedBy: 'Interest rates, new crypto rules', price: [1800, 2800], products: ['Lanterno Pay', 'Lanterno Vault'] },
  { id: 'QUIL', name: 'Quillcoin', kind: 'coin', what: 'Coin used inside video games', alsoAffectedBy: "PixelPlay's success, Lanterno", price: [1.2, 2.6], products: ['Quill Wallet', 'Quill Shop'] },
  { id: 'GRID', name: 'Gridmint', kind: 'coin', what: 'Coin made by power-hungry computers', alsoAffectedBy: 'Power costs, CloudKite, Lanterno', price: [38, 72], products: ['Mint Farm', 'Grid Node'] },
];

export const ASSET_INDEX: Record<string, number> = Object.fromEntries(ASSETS.map((a, i) => [a.id, i]));

/** What the browser may know about an asset (no secret settings). */
export function publicAssets() {
  return ASSETS.map(({ id, name, kind, what, alsoAffectedBy }) => ({ id, name, kind, what, alsoAffectedBy }));
}

export const CITIES = ['Fin City', 'New York', 'London', 'Hong Kong', 'Singapore', 'the harbor', 'downtown'];

/**
 * A city as one career: its building games are the early jobs and its sim is the top job. They feed
 * each other both ways.
 *
 * - **Edges:** a strong run in a building game banks an edge for the city sim. The next season of
 *   the sim uses up every edge you hold, one of each at most, so you go back for another.
 * - **Unlocks:** ranks in the sim open harder versions of the building games.
 *
 * - **Between sims:** two stars in one of a city's sims earns an edge for the other, both ways.
 *
 * Every city has two building-game edges and two unlocks. The New York pair have their own goals; the rest are
 * earned with two stars.
 */
import type { WorldState as World } from './types';
import { career, servedAt } from './cityJobs';

export type EdgeId =
  | 'floor-contacts' | 'analyst-network'
  | 'bureau-access' | 'cheap-deposits'
  | 'audited-books' | 'tenant-list'
  | 'product-eye' | 'cash-sense'
  | 'claims-knowhow' | 'pension-money'
  | 'shop-floor' | 'fx-desk'
  | 'cafe-regulars' | 'bankers-word'
  | 'first-call' | 'star-analyst'
  | 'bond-friends' | 'dealer-lines'
  | 'card-network' | 'port-scanners'
  | 'old-colleagues' | 'founder-friends'
  | 'steady-prices' | 'rainy-day-fund';

export interface Edge {
  id: EdgeId;
  name: string;
  /** The building game that earns it. */
  from: string;
  fromName: string;
  /** How to earn it, as a goal. */
  earn: string;
  /** What it does in the sim. */
  does: string;
  /** The sim it is for. */
  sim: string;
}

export const EDGES: Edge[] = [
  {
    id: 'floor-contacts',
    name: 'Floor contacts',
    from: 'trading-floor',
    fromName: 'Trading Floor',
    earn: 'Beat the ghost on the Trading Floor',
    does: 'Every trade on the Earnings Desk costs half as much.',
    sim: 'earnings-desk',
  },
  {
    id: 'analyst-network',
    name: 'Analyst network',
    from: 'investor-chair',
    fromName: "The Investor's Chair",
    earn: "Grow the Investor's Chair fund to 2x or more",
    does: "A contact marks the line in each company's accounts that matters most.",
    sim: 'earnings-desk',
  },
  {
    id: 'bureau-access',
    name: 'Bureau access',
    from: 'score-climber',
    fromName: 'Score Climber',
    earn: 'Get two stars in Score Climber',
    does: 'You get one more question for every borrower at the Loan Desk.',
    sim: 'loan-desk',
  },
  {
    id: 'cheap-deposits',
    name: 'Cheap deposits',
    from: 'run-the-bank',
    fromName: 'Run the Bank',
    earn: 'Get two stars in Run the Bank',
    does: 'Your bank pays savers 2.5% instead of 3%, so every loan you make earns more.',
    sim: 'loan-desk',
  },
  {
    id: 'audited-books',
    name: 'Audited books',
    from: 'ledger-detective',
    fromName: 'Ledger Detective',
    earn: 'Get two stars in Ledger Detective',
    does: 'Sellers trust your numbers, so every fee at the docks pays 10% more.',
    sim: 'trade-docks',
  },
  {
    id: 'tenant-list',
    name: 'Export contacts',
    from: 'garage-global',
    fromName: 'Garage to Global',
    earn: 'Get two stars in Garage to Global',
    does: 'Three of the sellers at the docks are businesses you know are sound.',
    sim: 'trade-docks',
  },
  {
    id: 'product-eye',
    name: 'Product eye',
    from: 'ship-it',
    fromName: 'Ship It',
    earn: 'Get two stars in Ship It',
    does: "You see every startup's customer records without spending a meeting hour.",
    sim: 'seed-street',
  },
  {
    id: 'cash-sense',
    name: 'Cash sense',
    from: 'freelance-puzzles',
    fromName: 'Freelance Puzzles',
    earn: 'Get two stars in Freelance Puzzles',
    does: "You see every startup's bank statements without spending a meeting hour.",
    sim: 'seed-street',
  },
  {
    id: 'claims-knowhow',
    name: 'Claims know-how',
    from: 'disaster-year',
    fromName: 'Disaster Year',
    earn: 'Get two stars in Disaster Year',
    does: 'A leaner claims office: running costs take 10% of each premium instead of 15%.',
    sim: 'storm-desk',
  },
  {
    id: 'pension-money',
    name: 'Pension money',
    from: 'future-you',
    fromName: 'Future You',
    earn: 'Get two stars in Future You',
    does: 'Pension funds buy storm bonds to back your reinsurance, so cover costs less.',
    sim: 'storm-desk',
  },
  {
    id: 'shop-floor',
    name: 'Shop floor',
    from: 'shopkeeper',
    fromName: 'Shopkeeper',
    earn: 'Get two stars in Shopkeeper',
    does: 'You know what to ask a business, so your first adviser check on every company is free.',
    sim: 'auction-room',
  },
  {
    id: 'fx-desk',
    name: 'FX desk',
    from: 'exchange-rush',
    fromName: 'Exchange Booth Rush',
    earn: 'Get two stars in Exchange Booth Rush',
    does: 'Your contacts on the currency desk find cheaper debt: buyout loans cost 8% instead of 9%.',
    sim: 'auction-room',
  },
  // A city's two sims help each other
  {
    id: 'cafe-regulars',
    name: 'Café regulars',
    from: 'corner-cafe-cash',
    fromName: 'Corner Café Cash Flow',
    earn: 'Get two stars in Corner Café Cash Flow',
    does: 'Your customers save with your bank, so the money you lend costs you 0.3% less.',
    sim: 'loan-desk',
  },
  {
    id: 'bankers-word',
    name: "Banker's word",
    from: 'loan-desk',
    fromName: 'The Loan Desk',
    earn: 'Get two stars in the Loan Desk',
    does: 'The bank trusts you with $2,000 more on the café credit line.',
    sim: 'corner-cafe-cash',
  },
  {
    id: 'first-call',
    name: 'First call',
    from: 'ipo-bell',
    fromName: 'IPO Bell',
    earn: 'Get two stars in IPO Bell',
    does: 'Brokers owe you a favour: every trade on the Earnings Desk costs a fifth less.',
    sim: 'earnings-desk',
  },
  {
    id: 'star-analyst',
    name: 'Star analyst',
    from: 'earnings-desk',
    fromName: 'The Earnings Desk',
    earn: 'Get two stars in the Earnings Desk',
    does: 'Companies want your name on their deal, so every opening pays you a fifth more in fees.',
    sim: 'ipo-bell',
  },
  {
    id: 'bond-friends',
    name: 'Bond friends',
    from: 'gilt-desk',
    fromName: 'Gilt Desk',
    earn: 'Get two stars in Gilt Desk',
    does: 'Bond dealers fund your bids: buyout loans cost half a point less.',
    sim: 'auction-room',
  },
  {
    id: 'dealer-lines',
    name: 'Dealer lines',
    from: 'auction-room',
    fromName: 'The Auction Room',
    earn: 'Get two stars in the Auction Room',
    does: 'Other dealers know you now, so levelling the beam costs half as much.',
    sim: 'gilt-desk',
  },
  {
    id: 'card-network',
    name: 'Card network',
    from: 'tap-pay',
    fromName: 'Tap & Pay',
    earn: 'Get two stars in Tap & Pay',
    does: 'Buyers can pay by card at the docks, so every fee pays 5% more.',
    sim: 'trade-docks',
  },
  {
    id: 'port-scanners',
    name: 'Port scanners',
    from: 'trade-docks',
    fromName: 'Trade Finance Docks',
    earn: 'Get two stars in Trade Finance Docks',
    does: 'You borrow the scanners from the port, so ID checks are a quarter faster.',
    sim: 'tap-pay',
  },
  {
    id: 'old-colleagues',
    name: 'Old colleagues',
    from: 'startup-offer',
    fromName: 'Your Startup Offer',
    earn: 'Get two stars in Your Startup Offer',
    does: 'People you worked with open doors: one more meeting hour every year.',
    sim: 'seed-street',
  },
  {
    id: 'founder-friends',
    name: 'Founder friends',
    from: 'seed-street',
    fromName: 'Seed Street',
    earn: 'Get two stars in Seed Street',
    does: 'If your startup shuts down, friends find you a new job in three months, not eight.',
    sim: 'startup-offer',
  },
  {
    id: 'steady-prices',
    name: 'Steady prices',
    from: 'policy-band',
    fromName: 'Policy Band',
    earn: 'Get two stars in Policy Band',
    does: 'Calm prices keep your office cheap: running costs take 3% less of each premium.',
    sim: 'storm-desk',
  },
  {
    id: 'rainy-day-fund',
    name: 'Rainy day fund',
    from: 'storm-desk',
    fromName: 'The Storm Desk',
    earn: 'Get two stars in the Storm Desk',
    does: 'The insurers back you: you start with $15B more in reserves.',
    sim: 'policy-band',
  },
];
export const EDGE_BY_ID = new Map(EDGES.map((e) => [e.id, e]));
const key = (id: EdgeId) => `edge:${id}`;

export const hasEdge = (w: World, id: EdgeId) => (w.progress.stats[key(id)] ?? 0) > 0;
export const edgesFor = (w: World, sim: string) => EDGES.filter((e) => e.sim === sim && hasEdge(w, e.id));
export const edgeFrom = (activity: string) => EDGES.find((e) => e.from === activity);

/** Bank an edge (holding one already changes nothing). Returns true if it was new. */
export function bankEdge(w: World, id: EdgeId): boolean {
  if (hasEdge(w, id)) return false;
  w.progress.stats[key(id)] = 1;
  return true;
}

/** Use up every edge held for a sim, and say which they were. */
export function takeEdges(w: World, sim: string): EdgeId[] {
  const held = edgesFor(w, sim).map((e) => e.id);
  for (const id of held) w.progress.stats[key(id)] = 0;
  return held;
}

/* ───────── Unlocks ───────── */

export interface Unlock {
  /** The building game that changes. */
  activity: string;
  /** The sim, and the rank in it that opens this. */
  sim: string;
  rank: number;
  name: string;
  does: string;
  /** On Advanced, where the game starts with the twist above, the rank opens this one instead. */
  advanced?: { name: string; does: string };
}

export const UNLOCKS: Unlock[] = [
  { activity: 'trading-floor', sim: 'earnings-desk', rank: 1, name: 'Earnings day', does: 'On the Trading Floor, Wednesday becomes earnings day: one stock reports at midday and gaps on the news.' },
  { activity: 'investor-chair', sim: 'earnings-desk', rank: 2, name: 'Growth rounds', does: "In the Investor's Chair, the last four founders are bigger companies raising growth rounds: larger cheques, fewer failures, smaller jackpots." },
  { activity: 'score-climber', sim: 'loan-desk', rank: 1, name: 'Penalty rate', does: 'In Score Climber, one missed payment moves your card to a 29.99% penalty rate for the rest of the run.', advanced: { name: 'Limit cut', does: 'In Score Climber, a missed payment or a card more than 60% used makes the bank cut your credit limit to $700.' } },
  { activity: 'run-the-bank', sim: 'loan-desk', rank: 2, name: 'Rate hikes', does: 'In Run the Bank, the central bank raises rates halfway through the year: savers want more, but loans you already made keep their old rate.', advanced: { name: 'Second rate hike', does: 'In Run the Bank, rates rise twice in one year, so long-term cheap loans hurt more.' } },
  { activity: 'ledger-detective', sim: 'trade-docks', rank: 1, name: 'Busy season', does: 'In Ledger Detective, forged receipts turn up from the first case, and the thief splits payments to stay under the sign-off limit.' },
  { activity: 'garage-global', sim: 'trade-docks', rank: 2, name: 'Slow payers', does: 'In Garage to Global, the big order is paid six months after you do the work, so profit and cash come apart.' },
  { activity: 'ship-it', sim: 'seed-street', rank: 1, name: 'Funding winter', does: 'In Ship It, money is scarce by the Series A, and the clean offer values your company at less than half.' },
  { activity: 'freelance-puzzles', sim: 'seed-street', rank: 2, name: 'Bad debt', does: 'In Freelance Puzzles, the client who pays late goes out of business before paying you at all.' },
  { activity: 'disaster-year', sim: 'storm-desk', rank: 1, name: 'Claims history', does: 'In Disaster Year, every claim pushes that cover up 30% for the rest of the run, so small claims can cost more than they pay.' },
  { activity: 'future-you', sim: 'storm-desk', rank: 2, name: 'Fund fees', does: 'In Future You, you choose your 401(k) fund at 22: a managed fund at 1% a year or an index fund at 0.05%.' },
  { activity: 'shopkeeper', sim: 'auction-room', rank: 1, name: 'Price rises', does: 'In Shopkeeper, your supplier puts prices up 35% from day 3, but shoppers only accept about 12% more.' },
  { activity: 'exchange-rush', sim: 'auction-room', rank: 2, name: 'Price war', does: 'In Exchange Booth Rush, the rival cuts its hidden margin to 4.5% halfway through, and savvy travellers expect you to match it.' },
];

export const unlocked = (w: World, u: Unlock) => career(u.sim, servedAt(w, u.sim)).index >= u.rank;
/** An unlock as this level words it. */
export const inWords = (u: Unlock, difficulty: string): Unlock => (difficulty === 'advanced' && u.advanced ? { ...u, ...u.advanced } : u);
export const unlocksFor = (w: World, activity: string) => UNLOCKS.filter((u) => u.activity === activity && unlocked(w, u)).map((u) => inWords(u, w.difficulty));
/** What a promotion to rank `rank` in `sim` opens, for the promotion message. */
export const unlocksAt = (sim: string, rank: number) => UNLOCKS.filter((u) => u.sim === sim && u.rank === rank);

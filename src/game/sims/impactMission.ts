/**
 * Impact Mission (Charity & Giving Center): you direct a $10,000 giving fund. Sixteen charity
 * profiles come across the desk one at a time. For each, fund it ($1,000), pass, or report it as a
 * fake. Real charities differ a lot in what $1,000 achieves (cost per person helped); fakes show red
 * flags (no registration, gift-card payments, pressure, a copycat name, no clear outcome). A matching
 * donor doubles one cause for part of the run. Results show what each dollar did, and the fund's
 * giving also pays for community projects back in Fin-City Park. Pure model
 * (tests/sims/impactMission.test.ts); the screen is src/activities/kinds/games/ImpactMission.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const BUDGET = 10_000;
export const GRANT = 1000;
export const CARDS = 12;
export const FAKES = 4;
/** Advanced: how many charities you can look into before deciding. */
export const CHECKS = 4;
const SETUP = {
  /** Entry: fewer charities, their red flags showing, and no matching donor. */
  entry: { cards: 8, fakes: 2, puffed: 0, budget: 4000 },
  /** Advanced: money for half the deck, fakes with believable claims, and real charities whose big numbers mean little. */
  advanced: { cards: 12, fakes: 4, puffed: 2, budget: 6000 },
  base: { cards: CARDS, fakes: FAKES, puffed: 0, budget: BUDGET },
};

export type Cause = 'water' | 'food' | 'school' | 'health' | 'trees' | 'shelter';
export interface Charity {
  id: number;
  name: string;
  cause: Cause;
  icon: string;
  mission: string;
  fake: boolean;
  /** What $1,000 does, in words, and how many people it helps. */
  outcome: string;
  people: number;
  overhead: number;
  registered: string | null;
  flags: string[];
  /** What a check finds behind a big claim. */
  truth?: string;
}

type Real = Omit<Charity, 'id' | 'fake' | 'flags' | 'registered'>;
const REAL: Real[] = [
  { name: 'Clearwater Wells', cause: 'water', icon: '💧', mission: 'Drills village wells and trains locals to fix them.', outcome: '$1,000 gives 60 people clean water for 10 years', people: 60, overhead: 0.12 },
  { name: 'Riverbend Food Bank', cause: 'food', icon: '🍞', mission: 'Rescues unsold groceries and serves families nearby.', outcome: '$1,000 provides 2,500 meals for 40 families', people: 40, overhead: 0.08 },
  { name: 'Bright Page Readers', cause: 'school', icon: '📚', mission: 'Tutors kids who are behind in reading.', outcome: '$1,000 tutors 6 kids for a full school year', people: 6, overhead: 0.15 },
  { name: 'Malaria Net Alliance', cause: 'health', icon: '🩺', mission: 'Hands out bed nets where malaria is common.', outcome: '$1,000 buys 200 nets protecting 360 people', people: 360, overhead: 0.06 },
  { name: 'Green Canopy Project', cause: 'trees', icon: '🌳', mission: 'Plants and cares for trees in city parks.', outcome: '$1,000 plants 40 trees shading a park used by 120 people', people: 120, overhead: 0.1 },
  { name: 'Harbour Night Shelter', cause: 'shelter', icon: '🏠', mission: 'Runs a winter shelter with beds and hot meals.', outcome: '$1,000 funds 50 nights of safe beds for 25 people', people: 25, overhead: 0.18 },
  { name: 'Smile Dental Vans', cause: 'health', icon: '🩺', mission: 'Drives free dental clinics to rural schools.', outcome: '$1,000 gives 80 kids a check-up and fillings', people: 80, overhead: 0.22 },
  { name: 'Fresh Start Coding', cause: 'school', icon: '💻', mission: 'Teaches adults coding to get better jobs.', outcome: '$1,000 trains 2 adults for a new career', people: 2, overhead: 0.2 },
  { name: 'Sunrise School Meals', cause: 'food', icon: '🍞', mission: 'Serves breakfast in schools so kids can focus.', outcome: '$1,000 feeds 90 kids breakfast for a term', people: 90, overhead: 0.09 },
  { name: 'Gala Hope Foundation', cause: 'health', icon: '🎁', mission: 'Holds a yearly charity ball for hospital research.', outcome: '$1,000 covers 2 tickets at the gala; a share goes to research', people: 3, overhead: 0.55 },
  { name: 'Parkside Pantry', cause: 'food', icon: '🍞', mission: 'A neighbourhood pantry run by volunteers.', outcome: '$1,000 stocks the pantry for 30 families for a month', people: 30, overhead: 0.05 },
];

const FAKE: { name: string; cause: Cause; icon: string; mission: string; outcome: string; flags: string[] }[] = [
  { name: 'Clear Water Wells Fund', cause: 'water', icon: '💧', mission: 'Help thirsty children TODAY.', outcome: 'Every dollar saves a life!!', flags: ['Name copies a real charity', 'Not on the charity register', 'No clear outcome'] },
  { name: 'Disaster Relief Now', cause: 'shelter', icon: '🏠', mission: 'Urgent appeal after the storm. Give in the next hour!', outcome: '100% goes straight to victims', flags: ['Pressure to give right now', 'Asks for gift cards', 'Not on the charity register'] },
  { name: 'Kids Cancer Wish Trust', cause: 'health', icon: '🩺', mission: 'Our callers raise money for sick kids.', outcome: 'Funds go to "awareness"', flags: ['92% goes to the fundraising company', 'No clear outcome'] },
  { name: 'Global Tree Credits', cause: 'trees', icon: '🌳', mission: 'Buy trees and save the planet. Crypto only.', outcome: '1 tree per $1, somewhere', flags: ['Crypto payments only', 'Not on the charity register', 'No proof trees are planted'] },
  { name: 'Veterans Hope Line', cause: 'shelter', icon: '📱', mission: 'A caller says you donated last year. You did not.', outcome: 'Helps veterans (no details)', flags: ['Claims you gave before', 'Will not send anything in writing', 'Not on the charity register'] },
  { name: 'Help For Flood Kids', cause: 'school', icon: '📚', mission: 'A new page shared 40,000 times since yesterday.', outcome: 'Send money to a personal account', flags: ['Money goes to a personal account', 'Page made yesterday', 'Not on the charity register'] },
];

/** Advanced: real charities that count leaflets and views instead of people helped. */
const PUFFED: Real[] = [
  { name: 'Healthy Plate Leaflets', cause: 'health', icon: '🩺', mission: 'Posts healthy eating leaflets through letterboxes.', outcome: '$1,000 reaches 4,000 homes', people: 5, overhead: 0.07, truth: 'Reached is not helped: a follow-up study found about 5 people changed what they eat.' },
  { name: 'Tablets For Tomorrow', cause: 'school', icon: '📱', mission: 'Sends tablets to schools.', outcome: '$1,000 gives 500 pupils access to a tablet', people: 12, overhead: 0.09, truth: 'Access is not use: about 12 pupils used the tablets each week.' },
  { name: 'Big Splash Awareness', cause: 'water', icon: '💧', mission: 'Runs adverts about the need for clean water.', outcome: '$1,000 buys 90,000 views of the campaign', people: 3, overhead: 0.11, truth: 'Views are not wells: none of the money digs or repairs one.' },
];
/** Advanced: fakes that sound like the real thing until somebody checks. */
const SLY: typeof FAKE = [
  { name: 'Clear Water Wells Fund', cause: 'water', icon: '💧', mission: 'Drills village wells in dry regions.', outcome: '$1,000 gives 75 people clean water', flags: ['Name copies Clearwater Wells', 'Not on the charity register'] },
  { name: 'Storm Relief Network', cause: 'shelter', icon: '🏠', mission: 'Tents and blankets after storms.', outcome: '$1,000 shelters 60 people for a month', flags: ['Set up last week', 'Asks for gift cards or a wire', 'Not on the charity register'] },
  { name: 'Brave Kids Health Trust', cause: 'health', icon: '🩺', mission: 'Callers raise money for sick children.', outcome: '$1,000 supports 90 families', flags: ['92% goes to the fundraising company', 'Cannot name a hospital it works with'] },
  { name: 'Global Tree Credits', cause: 'trees', icon: '🌳', mission: 'Plants trees where they are needed most.', outcome: '$1,000 plants 1,000 trees', flags: ['Crypto payments only', 'No photos, places or audits'] },
  { name: 'Veterans Night Shelter', cause: 'shelter', icon: '🏠', mission: 'Warm beds for veterans in winter.', outcome: '$1,000 funds 55 nights of safe beds', flags: ['Says you gave last year. You did not', 'Not on the charity register'] },
  { name: 'Flood Schools Appeal', cause: 'school', icon: '📚', mission: 'Rebuilds classrooms after floods.', outcome: '$1,000 gets 40 kids back in class', flags: ['Money goes to a personal account', 'Not on the charity register'] },
];

export interface ImpactState {
  level?: Difficulty;
  budget: number;
  fakes: number;
  /** Advanced: checks left, and whether the charity on the desk has been checked. */
  checks: number;
  checked: boolean;
  deck: Charity[];
  ix: number;
  cash: number;
  funded: Charity[];
  helped: number;
  matched: number;
  fakesFunded: number;
  fakesReported: number;
  realReported: number;
  passed: number;
  matchCause: Cause;
  matchFrom: number;
  matchTo: number;
  last: { c: Charity; action: Action; people: number } | null;
  done: boolean;
}
export type Action = 'fund' | 'pass' | 'report';

export function newImpact(rng: Rng, level?: Difficulty): ImpactState {
  const set = SETUP[level ?? 'base'];
  const reals = [...rng.shuffle([...REAL]).slice(0, set.cards - set.fakes - set.puffed), ...(set.puffed ? rng.shuffle([...PUFFED]).slice(0, set.puffed) : [])];
  const fakes = rng.shuffle([...(level === 'advanced' ? SLY : FAKE)]).slice(0, set.fakes);
  let n = 0;
  const deck: Charity[] = [
    ...reals.map((r) => ({ ...r, id: ++n, fake: false, registered: `Registered charity #${rng.int(10000, 99999)}`, flags: [] as string[] })),
    ...fakes.map((f) => ({ ...f, id: ++n, fake: true, people: 0, overhead: level === 'advanced' ? 0.1 : 0.9, registered: f.flags.includes('Not on the charity register') ? null : `Registered #${rng.int(10000, 99999)}` })),
  ];
  const order = rng.shuffle(deck);
  // The first charity you meet on Entry is a real one
  if (level === 'entry' && order[0].fake) {
    const i = order.findIndex((c) => !c.fake);
    [order[0], order[i]] = [order[i], order[0]];
  }
  const matchFrom = level === 'entry' ? 99 : rng.int(4, level ? 7 : 8);
  const causes = order.slice(matchFrom, matchFrom + 5).filter((c) => !c.fake).map((c) => c.cause);
  return { level, budget: set.budget, fakes: set.fakes, checks: level === 'advanced' ? CHECKS : 0, checked: level !== 'advanced', deck: order, ix: 0, cash: set.budget, funded: [], helped: 0, matched: 0, fakesFunded: 0, fakesReported: 0, realReported: 0, passed: 0, matchCause: causes[0] ?? 'food', matchFrom, matchTo: matchFrom + 5, last: null, done: false };
}

export const current = (s: ImpactState) => (s.done ? null : s.deck[s.ix]);
export const matching = (s: ImpactState) => s.ix >= s.matchFrom && s.ix < s.matchTo;
export const isMatched = (s: ImpactState, c: Charity) => matching(s) && !c.fake && c.cause === s.matchCause;

/** Advanced: look the charity up on the register and ask for proof. */
export function check(s: ImpactState): Charity | null {
  const c = current(s);
  if (!c || s.checked || s.checks <= 0) return null;
  s.checks--;
  s.checked = true;
  return c;
}

export function act(s: ImpactState, action: Action): boolean {
  const c = current(s);
  if (!c) return false;
  if (action === 'fund' && s.cash < GRANT) return false;
  let people = 0;
  if (action === 'fund') {
    s.cash -= GRANT;
    s.funded.push(c);
    if (c.fake) s.fakesFunded++;
    else {
      const m = isMatched(s, c) ? 2 : 1;
      people = c.people * m;
      if (m > 1) s.matched += GRANT;
    }
    s.helped += people;
  } else if (action === 'report') {
    if (c.fake) s.fakesReported++;
    else s.realReported++;
  } else s.passed++;
  s.last = { c, action, people };
  s.ix++;
  s.checked = s.level !== 'advanced';
  if (s.ix >= s.deck.length || (s.cash < GRANT && s.ix >= s.deck.length)) s.done = true;
  return true;
}

export const finished = (s: ImpactState) => s.done;

/** The most people the fund could have helped from this deck: the best ten real charities (counting the match). */
export function bestPossible(s: ImpactState): number {
  const vals = s.deck.map((c, i) => (c.fake ? 0 : c.people * (i >= s.matchFrom && i < s.matchTo && c.cause === s.matchCause ? 2 : 1)));
  return vals.sort((a, b) => b - a).slice(0, s.budget / GRANT).reduce((a, x) => a + x, 0);
}

export function impactScore(s: ImpactState): number {
  const reach = s.helped / bestPossible(s);
  const spotted = s.fakesReported / s.fakes;
  const raw = 70 * reach + 30 * spotted - 12 * s.fakesFunded - 5 * s.realReported;
  return Math.round(Math.max(0, Math.min(100, raw)));
}

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;

export function lossCause(s: ImpactState): string | undefined {
  if (impactScore(s) >= 45) return undefined;
  if (s.fakesFunded) return s.level === 'advanced' ? `${usd(s.fakesFunded * GRANT)} went to fakes with believable claims. Spend your checks on charities that ask for money and prove nothing.` : `${usd(s.fakesFunded * GRANT)} went to fake charities. Check the register, and never give by gift card, crypto or to a personal account.`;
  if (s.cash >= (s.level ? 2 : 3) * GRANT) return `${usd(s.cash)} of the fund was never given. Unspent money helps no one.`;
  return `Your grants helped ${s.helped.toLocaleString('en-US')} people, but the most effective charities in this deck could have helped ${bestPossible(s).toLocaleString('en-US')}. Compare what each $1,000 achieves.`;
}

export function takeaway(s: ImpactState): string {
  const puff = s.level === 'advanced' && s.funded.find((c) => c.truth);
  if (puff) return `${puff.name} promised a lot, but ${puff.truth![0].toLowerCase()}${puff.truth!.slice(1)} Charities count outputs, like leaflets and views, because they are easy. What matters is the outcome: how many lives changed for each $1,000.`;
  const best = [...s.deck].filter((c) => !c.fake).sort((a, b) => b.people - a.people)[0];
  const worst = [...s.deck].filter((c) => !c.fake).sort((a, b) => a.people - b.people)[0];
  return `Your ${usd(s.funded.length * GRANT)} helped ${s.helped.toLocaleString('en-US')} people${s.matched ? `, with ${usd(s.matched)} doubled by a matching donor` : ''}. In this deck, $1,000 helped ${best.people} people at ${best.name} but ${worst.people} at ${worst.name}: what a gift achieves can differ by a hundred times.`;
}

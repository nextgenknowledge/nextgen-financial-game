/**
 * Coin Arcade cabinets, 60 seconds each: Scam Smash (smash the scams, spare the real messages),
 * Compound Runner (coins you grab early grow the most) and Claw of Odds (a claw machine that
 * shows its real payout rate). Pure model (tests/sims/arcade.test.ts); screens in
 * src/activities/kinds/games/arcade/.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const CABINET_SECONDS = 60;

// ── Scam Smash ──

export interface Msg {
  id: number;
  slot: number;
  from: string;
  text: string;
  scam: boolean;
  /** Seconds left on screen. */
  ttl: number;
}

const SCAMS: [string, string][] = [
  ['Prize Dept', 'You WON a $1,000 gift card! Pay $4.99 shipping to claim'],
  ['Bank Securty', 'Your account is LOCKED. Log in here now: bit.ly/x9'],
  ['Unknown', 'Hey it\'s me, new number. Can you buy me gift cards? I\'ll pay you back'],
  ['IRS Agent', 'You owe back taxes. Pay today in gift cards or be arrested'],
  ['Delivery', 'Your parcel is held. Pay a $2 fee: parcel-redeliver.info'],
  ['Crypto Coach', 'Send me $100, I\'ll turn it into $1,000 by Friday. Guaranteed!'],
  ['Game Support', 'Free skins! Just enter your password to verify'],
  ['Job Offer', 'Earn $500/day from home! Just pay the $50 starter kit'],
  ['Romance', 'I love you but I\'m stuck abroad. Can you wire $300?'],
  ['Unknown', 'Your streaming account is suspended. Update your card here'],
];
/** Advanced: scams without the obvious tells, and real messages that look a bit like scams. */
const SLY: [string, string][] = [
  ['Fin City Bank', 'We blocked a $412 charge. Call 0800 555 0199 now to confirm your PIN'],
  ['HR Team', 'Payroll update: confirm your bank details by 5pm to be paid on time'],
  ['Your landlord', 'New bank account for rent from this month. Details attached'],
  ['Boss (new number)', 'In a meeting. Buy 5 gift cards for clients, I will pay you back today'],
  ['ParcelCo', 'Customs fee $1.99 due. Pay at parcelco-delivery.help'],
  ['Marketplace buyer', 'I sent $50 too much by mistake. Can you send it back?'],
];
const ODD: [string, string][] = [
  ['Fin City Bank', 'Did you spend $412 at Metro Electronics? Reply YES or NO'],
  ['Your landlord', 'Rent is due Friday, same account as always'],
  ['ParcelCo', 'Out for delivery today. No action needed'],
  ['Tax office', 'Your return was received. Log in from our main website to see it'],
];

const REAL: [string, string][] = [
  ['Mom', 'Pick up milk on your way home?'],
  ['Coach Diaz', 'Practice moved to 4pm tomorrow'],
  ['Fin City Bank', 'Your statement is ready. Open the app to view it (we never send links)'],
  ['Library', 'Your book is due Friday'],
  ['Sam', 'lol did you see the game last night'],
  ['Dentist', 'Reminder: appointment Tuesday at 3:30'],
  ['School', 'Picture day is next Monday'],
  ['Grandpa', 'Proud of you, kiddo'],
];

export function spawnMsg(rng: Rng, id: number, slot: number, elapsed: number, level?: Difficulty): Msg {
  const scam = rng.next() < 0.55;
  const list = level === 'advanced' && rng.next() < 0.6 ? (scam ? SLY : ODD) : scam ? SCAMS : REAL;
  const [from, text] = list[Math.floor(rng.next() * list.length)];
  // Messages stay up a little shorter as the minute goes on
  return { id, slot, from, text, scam, ttl: Math.max(2.2, 4.2 - elapsed / 30) * (level === 'entry' ? 1.9 : level === 'advanced' ? 1.15 : 1) };
}

export interface SmashScore {
  smashed: number;
  mistakes: number;
  missed: number;
}

/** The giveaway in a scam message, in a few words. */
export function giveaway(text: string): string {
  if (/gift card/i.test(text)) return 'It asks for gift cards.';
  if (/password|PIN|bank details|log in here|your card here/i.test(text)) return 'It asks for private details.';
  if (/by mistake/i.test(text)) return 'The "extra" payment was never real.';
  if (/new bank account/i.test(text)) return 'A sudden change of bank account: always call to check.';
  if (/fee|shipping|starter kit/i.test(text)) return 'It wants a payment first.';
  if (/guaranteed|10x/i.test(text)) return 'Nobody can guarantee a profit.';
  return 'A stranger asking for money.';
}

/** 0..100: scams smashed, minus real messages hit and scams that got through. */
export function smashScore(s: SmashScore): number {
  return Math.round(Math.max(0, Math.min(100, s.smashed * 5 - s.mistakes * 8 - s.missed * 2)));
}

// ── Compound Runner ──

export const LANES = 3;
/** Every few seconds the pot grows by this much (a fast-forward of years of growth). */
export const GROWTH = { every: 4, rate: 0.08 } as const;

export type RunnerThing = { id: number; lane: number; y: number; kind: 'coin' | 'shop' };

export interface RunnerState {
  lane: number;
  pot: number;
  /** Coins grabbed, without the growth: what you put in. */
  saved: number;
  growth: number;
  spent: number;
  things: RunnerThing[];
  t: number;
  nextGrow: number;
  level?: Difficulty;
  /** Advanced: the market drops once. When, and how much it took. */
  crashAt: number;
  crashed: number;
}
export const CRASH = 0.3;

export function newRunner(level?: Difficulty): RunnerState {
  return { level, crashAt: level === 'advanced' ? 34 : Infinity, crashed: 0, lane: 1, pot: 0, saved: 0, growth: 0, spent: 0, things: [], t: 0, nextGrow: GROWTH.every };
}

/** Advance the runner: things fall toward you; coins add to the pot, shops take a bite. */
export function stepRunner(s: RunnerState, dt: number, rng: Rng, nextId: () => number): { got?: 'coin' | 'shop'; grew?: number; fell?: number; bite?: number } {
  s.t += dt;
  const easy = s.level === 'entry';
  const speed = easy ? 0.42 + s.t / 200 : 0.55 + s.t / 120;
  let bit: number | undefined;
  for (const th of s.things) th.y += dt * speed;
  let got: 'coin' | 'shop' | undefined;
  for (const th of s.things) {
    if (th.y >= 0.88 && th.y < 0.98 && th.lane === s.lane) {
      th.y = 2;
      if (th.kind === 'coin') {
        s.pot += 10;
        s.saved += 10;
        got = 'coin';
      } else {
        const bite = Math.round(s.pot * (easy ? 0.12 : 0.2));
        bit = bite;
        s.pot -= bite;
        s.spent += bite;
        got = 'shop';
      }
    }
  }
  s.things = s.things.filter((th) => th.y < 1.05);
  if (rng.next() < dt * 2.4) s.things.push({ id: nextId(), lane: Math.floor(rng.next() * LANES), y: 0, kind: rng.next() < (easy ? 0.82 : 0.75) ? 'coin' : 'shop' });
  let grew: number | undefined;
  if (s.t >= s.nextGrow) {
    s.nextGrow += GROWTH.every;
    grew = Math.round(s.pot * GROWTH.rate * 100) / 100;
    s.pot += grew;
    s.growth += grew;
  }
  let fell: number | undefined;
  if (s.t >= s.crashAt) {
    s.crashAt = Infinity;
    fell = Math.round(s.pot * CRASH);
    s.pot -= fell;
    s.crashed = fell;
  }
  return { got, grew, fell, bite: bit };
}

/** 0..100: a pot of about $600 is a great run. */
export const runnerScore = (s: RunnerState) => Math.round(Math.max(0, Math.min(100, (s.pot / 600) * 100)));

// ── Claw of Odds ──

export const CLAW = { tokens: 20, winRate: 0.1, prizeTokens: 4 } as const;

export interface ClawState {
  tokens: number;
  grabs: number;
  wins: number;
  cashedOut: boolean;
}

export function newClaw(): ClawState {
  return { tokens: CLAW.tokens, grabs: 0, wins: 0, cashedOut: false };
}

/**
 * One grab. Good timing nudges the odds a little, but the machine is set to pay out about one
 * grab in ten whatever you do: that's the house edge.
 */
export function grab(s: ClawState, timing: number, rng: Rng): boolean {
  if (s.tokens <= 0 || s.cashedOut) return false;
  s.tokens--;
  s.grabs++;
  const p = CLAW.winRate * (0.7 + 0.6 * Math.max(0, Math.min(1, timing)));
  const win = rng.next() < p;
  if (win) {
    s.wins++;
    s.tokens += CLAW.prizeTokens;
  }
  return win;
}

/** Advanced: the machine pays three prizes, and you work out what a grab is worth. */
export const PRIZES = [
  { name: 'Keyring', chance: 0.08, tokens: 3 },
  { name: 'Teddy', chance: 0.04, tokens: 5 },
  { name: 'Jackpot', chance: 0.01, tokens: 25 },
] as const;
export const prizesEV = () => PRIZES.reduce((t, p) => t + p.chance * p.tokens, 0) - 1;
/** One grab at the Advanced machine: tokens won (0 for a miss). */
export function grabPrize(s: ClawState, timing: number, rng: Rng): number {
  if (s.tokens <= 0 || s.cashedOut) return 0;
  s.tokens--;
  s.grabs++;
  let roll = rng.next() / (0.7 + 0.6 * Math.max(0, Math.min(1, timing)));
  for (const p of PRIZES) {
    if (roll < p.chance) {
      s.wins++;
      s.tokens += p.tokens;
      return p.tokens;
    }
    roll -= p.chance;
  }
  return 0;
}

/** What one grab is worth on average, in tokens (negative: you lose this much each time). */
export const clawEV = () => CLAW.winRate * CLAW.prizeTokens - 1;

/** 0..100: what you walked away with, out of the 20 tokens you started with. */
export const clawScore = (s: ClawState) => Math.round(Math.max(0, Math.min(100, (s.tokens / CLAW.tokens) * 100)));

/**
 * Coin Arcade cabinets, 60 seconds each: Scam Smash (smash the scams, spare the real messages),
 * Compound Runner (coins you grab early grow the most) and Claw of Odds (a claw machine that
 * shows its real payout rate). Pure model (tests/sims/arcade.test.ts); screens in
 * src/activities/kinds/games/arcade/.
 */
import type { Rng } from '../rng';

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

export function spawnMsg(rng: Rng, id: number, slot: number, elapsed: number): Msg {
  const scam = rng.next() < 0.55;
  const [from, text] = scam ? SCAMS[Math.floor(rng.next() * SCAMS.length)] : REAL[Math.floor(rng.next() * REAL.length)];
  // Messages stay up a little shorter as the minute goes on
  return { id, slot, from, text, scam, ttl: Math.max(2.2, 4.2 - elapsed / 30) };
}

export interface SmashScore {
  smashed: number;
  mistakes: number;
  missed: number;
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
}

export function newRunner(): RunnerState {
  return { lane: 1, pot: 0, saved: 0, growth: 0, spent: 0, things: [], t: 0, nextGrow: GROWTH.every };
}

/** Advance the runner: things fall toward you; coins add to the pot, shops take a bite. */
export function stepRunner(s: RunnerState, dt: number, rng: Rng, nextId: () => number): { got?: 'coin' | 'shop'; grew?: number } {
  s.t += dt;
  const speed = 0.55 + s.t / 120;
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
        const bite = Math.round(s.pot * 0.2);
        s.pot -= bite;
        s.spent += bite;
        got = 'shop';
      }
    }
  }
  s.things = s.things.filter((th) => th.y < 1.05);
  if (rng.next() < dt * 2.4) s.things.push({ id: nextId(), lane: Math.floor(rng.next() * LANES), y: 0, kind: rng.next() < 0.75 ? 'coin' : 'shop' });
  let grew: number | undefined;
  if (s.t >= s.nextGrow) {
    s.nextGrow += GROWTH.every;
    grew = Math.round(s.pot * GROWTH.rate * 100) / 100;
    s.pot += grew;
    s.growth += grew;
  }
  return { got, grew };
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

/** What one grab is worth on average, in tokens (negative: you lose this much each time). */
export const clawEV = () => CLAW.winRate * CLAW.prizeTokens - 1;

/** 0..100: what you walked away with, out of the 20 tokens you started with. */
export const clawScore = (s: ClawState) => Math.round(Math.max(0, Math.min(100, (s.tokens / CLAW.tokens) * 100)));

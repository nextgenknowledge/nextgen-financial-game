/**
 * Scam Defender (Cyber Safety Lab): a lane defence game. Scams arrive down three lanes (texts,
 * emails, calls) toward your savings. Each lane has one defence, and each defence stops one kind of
 * trick: a two-factor lock beats fake login links, checking the sender beats lookalike senders,
 * "never pay first" beats pay-up-front tricks, and hanging up to call back on a known number beats
 * impostor calls. Read each message for its red flags and swap a lane's defence in time (a swap
 * takes a moment to build). Entry is three slow waves with two defences a lane and the red flags
 * showing. Advanced is four fast waves, where a quick report can win back card payments but not wires
 * or gift cards. The original is five waves, with boss scams (a voice clone of a parent, a fake bank
 * alert). Pure model (tests/sims/scamDefender.test.ts); the screen is
 * src/activities/kinds/games/ScamDefender.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const START_MONEY = 1000;
export const WAVES = 5;
export const LINE = 0.78;
export const BUILD = 1.2;
export const WAVE_GAP = 3;

export type Kind = 'login' | 'sender' | 'upfront' | 'impostor';
export type Defense = Kind;
export const DEFENSES: { id: Defense; name: string; icon: string; stops: string }[] = [
  { id: 'login', name: 'Two-factor lock', icon: '🔐', stops: 'fake login links' },
  { id: 'sender', name: 'Check the sender', icon: '🔍', stops: 'lookalike senders and fake prizes' },
  { id: 'upfront', name: 'Never pay first', icon: '🛑', stops: 'pay-up-front tricks' },
  { id: 'impostor', name: 'Hang up, call back', icon: '🛡', stops: 'impostor calls' },
];
export const LANES = [
  { name: 'Texts', icon: '💬', kinds: ['login', 'sender', 'upfront'] as Kind[] },
  { name: 'Email', icon: '✉', kinds: ['login', 'sender', 'upfront'] as Kind[] },
  { name: 'Calls', icon: '📱', kinds: ['impostor', 'upfront'] as Kind[] },
];

/** Entry: two tricks a lane, so two buttons a lane. */
const EASY_KINDS: Kind[][] = [['login', 'upfront'], ['sender', 'upfront'], ['impostor', 'upfront']];
export const kindsFor = (s: DefenderState, lane: number): Kind[] => (s.level === 'entry' ? EASY_KINDS[lane] : LANES[lane].kinds);
export const defensesFor = (s: DefenderState, lane: number) => (s.level === 'entry' ? DEFENSES.filter((d) => EASY_KINDS[lane].includes(d.id)) : DEFENSES);
/** Advanced: seconds to report a loss, and the share a card company gives back. Wires and gift cards are gone. */
export const REPORT_TIME = 6;
export const REFUND: Record<Kind, number> = { login: 0.8, sender: 0.8, upfront: 0, impostor: 0 };

interface Msg {
  from: string;
  text: string;
  flag: string;
}
const MSGS: Record<Kind, Msg[]> = {
  login: [
    { from: '+1 (415) 555-0199', text: 'Fin Bank: your account is locked. Log in now at finbank-secure-login.co', flag: "The link isn't the bank's real website, and it's rushing you." },
    { from: 'StreamBox', text: 'Your payment failed. Update your card at streambox-billing.help within 24 hours.', flag: 'A deadline plus a strange web address.' },
    { from: 'School IT', text: 'Your password expires today. Keep it at school-portal.verify-now.net', flag: 'Real IT teams never ask for your password through a link.' },
    { from: 'GameVault', text: 'Free skins! Sign in with your game account at gamevault-gifts.win', flag: 'Free stuff behind a login page steals accounts.' },
  ],
  sender: [
    { from: 'prizes@g1ftcard-winners.com', text: 'Congratulations! You won a $500 gift card. Send your address and card number to claim.', flag: "You can't win a contest you never entered. Look at that address." },
    { from: 'alerts@finbank-support.co', text: 'Unusual payment of $899 detected. Reply with your PIN to cancel it.', flag: 'A lookalike address, and banks never ask for your PIN.' },
    { from: 'delivery@parcel-trackr.info', text: 'Your parcel is on hold. Pay a $1.99 customs fee to release it.', flag: 'A lookalike sender asking for a small fee to grab your card.' },
    { from: 'refunds@taxoffice-gov.net', text: 'You are owed a $320 tax refund. Enter your bank details to receive it.', flag: 'Government sites end in .gov, not -gov.net.' },
  ],
  upfront: [
    { from: 'Recruiter Jay', text: 'Work from home, $900 a week! Just buy your $150 starter kit first.', flag: 'Real jobs never make you pay to start.' },
    { from: 'Online flat ad', text: 'Great flat below market price. Send the deposit by gift card to hold it.', flag: "Gift cards, and paying before you've seen it." },
    { from: 'Crypto Coach', text: 'Double your money in a week, guaranteed. Send $200 to join.', flag: 'Guaranteed returns are always a red flag.' },
    { from: 'Concert Tix', text: 'Sold-out show, last 2 tickets! Pay by bank transfer only.', flag: 'Transfer-only payment means no way to get your money back.' },
  ],
  impostor: [
    { from: 'Unknown number', text: '"It\'s me, I\'m in trouble. Please send money now and don\'t tell Mum."', flag: 'Panic and secrecy: hang up and call them back on their real number.' },
    { from: '"Fin Bank fraud team"', text: '"Read me the code we just texted you, so we can protect your account."', flag: 'Never share a one-time code. Call the number on your card.' },
    { from: '"Tax office"', text: '"You owe back taxes. Pay today by wire or be arrested."', flag: 'Tax offices send letters. They never threaten arrest on the phone.' },
    { from: '"Tech support"', text: '"Your computer has a virus. Let us connect remotely and pay $99 to fix it."', flag: "Real companies don't cold-call you about viruses." },
  ],
};
const BOSSES: { lane: number; kind: Kind; amount: number; msg: Msg }[] = [
  { lane: 2, kind: 'impostor', amount: 300, msg: { from: 'Mum (voice clone)', text: '"Honey, I lost my wallet. Can you send $300 to this account right now?"', flag: 'AI can copy a voice from a short clip. Hang up and call Mum on her real number.' } },
  { lane: 1, kind: 'sender', amount: 400, msg: { from: 'Fin Bank <security@finbank.co>', text: 'URGENT: all accounts frozen. Verify your details within 10 minutes.', flag: 'finbank.co is not the real finbank.com, and the panic is the trick.' } },
];

export interface Scam {
  id: number;
  lane: number;
  kind: Kind;
  pos: number;
  speed: number;
  amount: number;
  msg: Msg;
  boss: boolean;
  seen: boolean;
}
export interface Lane {
  tower: Defense | null;
  building: number;
}
export type DefEvent = { kind: 'blocked'; scam: Scam } | { kind: 'stolen'; scam: Scam } | { kind: 'wave'; wave: number } | { kind: 'boss'; scam: Scam };

export interface DefenderState {
  t: number;
  wave: number;
  toSpawn: number;
  spawnIn: number;
  gap: number;
  bossDue: boolean;
  lanes: Lane[];
  scams: Scam[];
  nextId: number;
  money: number;
  blocked: number;
  stolen: number;
  stolenCount: number;
  stolenBy: Record<Kind, number>;
  blockedBy: Record<Kind, number>;
  swaps: number;
  inspected: number;
  bossesBlocked: number;
  done: boolean;
  level: Difficulty | null;
  waves: number;
  bosses: number;
  /** Advanced: the last loss, while there is still time to report it. */
  claim: { kind: Kind; amount: number; from: string; left: number } | null;
  recovered: number;
}

type L = Difficulty | null;
const waveSize = (w: number, l: L) => (l === 'entry' ? 4 + w : 5 + 2 * w);
const interval = (w: number, l: L) => (l === 'entry' ? 4 - 0.3 * w : l ? 2.9 - 0.32 * w : 3.2 - 0.32 * w);
const travel = (w: number, l: L) => (l === 'entry' ? 15 - w : l ? 9.4 - 0.7 * w : 10 - 0.7 * w);
/** Which boss, if any, ends this wave. */
const bossOf = (s: DefenderState) => (s.level === 'entry' ? (s.wave === 3 ? 0 : -1) : s.level ? (s.wave === 2 ? 0 : s.wave === 4 ? 1 : -1) : s.wave === 3 ? 0 : s.wave === 5 ? 1 : -1);

export function newDefender(level: L = null): DefenderState {
  return {
    level, waves: level === 'entry' ? 3 : level ? 4 : WAVES, bosses: level === 'entry' ? 1 : BOSSES.length, claim: null, recovered: 0,
    t: 0, wave: 1, toSpawn: waveSize(1, level), spawnIn: 1.5, gap: 0, bossDue: false,
    lanes: LANES.map(() => ({ tower: null, building: 0 })),
    scams: [], nextId: 1, money: START_MONEY, blocked: 0, stolen: 0, stolenCount: 0,
    stolenBy: { login: 0, sender: 0, upfront: 0, impostor: 0 }, blockedBy: { login: 0, sender: 0, upfront: 0, impostor: 0 },
    swaps: 0, inspected: 0, bossesBlocked: 0, done: false,
  };
}

/** Put a defence on a lane. It takes BUILD seconds before it works. */
export function place(s: DefenderState, lane: number, d: Defense) {
  const l = s.lanes[lane];
  if (l.tower === d) return false;
  l.tower = d;
  l.building = BUILD;
  s.swaps++;
  return true;
}
/** Report the last loss: a card company can take the payment back, a wire or gift card is gone. */
export function report(s: DefenderState): number | null {
  const c = s.claim;
  if (!c) return null;
  s.claim = null;
  const back = Math.round(c.amount * REFUND[c.kind]);
  s.money += back;
  s.recovered += back;
  s.stolenBy[c.kind] -= back;
  s.stolen -= back;
  return back;
}
export const active = (l: Lane) => l.tower !== null && l.building <= 0;

export function inspect(s: DefenderState, id: number) {
  const x = s.scams.find((c) => c.id === id);
  if (x && !x.seen) {
    x.seen = true;
    s.inspected++;
  }
}

function spawn(s: DefenderState, rng: Rng) {
  const lane = rng.int(0, LANES.length - 1);
  const kind = rng.pick(kindsFor(s, lane));
  s.scams.push({ id: s.nextId++, lane, kind, pos: 0, speed: 1 / (travel(s.wave, s.level) * rng.range(0.9, 1.15)), amount: rng.pick([30, 50, 80, 100, 120]), msg: rng.pick(MSGS[kind]), boss: false, seen: s.level === 'entry' });
}

export function tick(s: DefenderState, dt: number, rng: Rng): DefEvent[] {
  const ev: DefEvent[] = [];
  if (s.done) return ev;
  s.t += dt;
  if (s.claim && (s.claim.left -= dt) <= 0) s.claim = null;
  for (const l of s.lanes) l.building = Math.max(0, l.building - dt);
  // Spawning
  if (s.gap > 0) {
    s.gap -= dt;
    if (s.gap <= 0) ev.push({ kind: 'wave', wave: s.wave });
  } else if (s.toSpawn > 0) {
    s.spawnIn -= dt;
    if (s.spawnIn <= 0) {
      spawn(s, rng);
      s.toSpawn--;
      s.spawnIn = interval(s.wave, s.level) * rng.range(0.75, 1.25);
      if (s.toSpawn === 0 && bossOf(s) >= 0) s.bossDue = true;
    }
  } else if (s.bossDue) {
    s.spawnIn -= dt;
    if (s.spawnIn <= 0) {
      const b = BOSSES[bossOf(s)];
      const boss: Scam = { id: s.nextId++, lane: b.lane, kind: b.kind, pos: 0, speed: 1 / (travel(s.wave, s.level) * 1.25), amount: b.amount, msg: b.msg, boss: true, seen: s.level === 'entry' };
      s.scams.push(boss);
      s.bossDue = false;
      ev.push({ kind: 'boss', scam: boss });
    }
  } else if (s.scams.length === 0) {
    if (s.wave >= s.waves) s.done = true;
    else {
      s.wave++;
      s.toSpawn = waveSize(s.wave, s.level);
      s.spawnIn = 0.5;
      s.gap = WAVE_GAP;
    }
  }
  // Movement: a scam that reaches the defence line meets the lane's defence
  for (const c of s.scams) {
    const before = c.pos;
    c.pos += c.speed * dt;
    if (before < LINE && c.pos >= LINE) {
      const l = s.lanes[c.lane];
      if (active(l) && l.tower === c.kind) {
        c.pos = 2;
        s.blocked++;
        s.blockedBy[c.kind]++;
        if (c.boss) s.bossesBlocked++;
        ev.push({ kind: 'blocked', scam: c });
      }
    }
    if (c.pos >= 1 && c.pos < 2) {
      c.pos = 3;
      s.money = Math.max(0, s.money - c.amount);
      s.stolen += c.amount;
      s.stolenCount++;
      s.stolenBy[c.kind] += c.amount;
      if (s.level === 'advanced') s.claim = { kind: c.kind, amount: c.amount, from: c.msg.from, left: REPORT_TIME };
      ev.push({ kind: 'stolen', scam: c });
    }
  }
  s.scams = s.scams.filter((c) => c.pos < 1);
  if (s.money <= 0) s.done = true;
  return ev;
}

export const finished = (s: DefenderState) => s.done;
export const totalScams = (l: L = null) => {
  const s = newDefender(l);
  return Array.from({ length: s.waves }, (_, i) => waveSize(i + 1, l)).reduce((a, b) => a + b, 0) + s.bosses;
};

export function defenderScore(s: DefenderState): number {
  const kept = s.money / START_MONEY;
  const rate = s.blocked / Math.max(1, s.blocked + s.stolenCount);
  return Math.round(Math.max(0, Math.min(100, (0.7 * kept + 0.3 * rate) * 100)));
}

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
const NAMES: Record<Kind, string> = { login: 'fake login links', sender: 'lookalike senders', upfront: 'pay-up-front tricks', impostor: 'impostor calls' };

export function worstKind(s: DefenderState): Kind | null {
  const k = (Object.keys(s.stolenBy) as Kind[]).sort((a, b) => s.stolenBy[b] - s.stolenBy[a])[0];
  return s.stolenBy[k] > 0 ? k : null;
}

export function lossCause(s: DefenderState): string | undefined {
  if (defenderScore(s) >= 45) return undefined;
  const k = worstKind(s);
  if (s.money <= 0) return `The scammers emptied your savings in wave ${s.wave}. ${k ? `Most of it went to ${NAMES[k]}: ` + DEFENSES.find((d) => d.id === k)!.name.toLowerCase() + ' stops those.' : ''}`;
  if (s.swaps <= 3) return `You set your defences once and left them. Scams change: read each message and switch a lane's defence to match it.`;
  if (k) return `${usd(s.stolenBy[k])} went to ${NAMES[k]}. Read the red flag, then put "${DEFENSES.find((d) => d.id === k)!.name}" in that lane before the scam reaches it.`;
  return `Scammers took ${usd(s.stolen)} of your ${usd(START_MONEY)}.`;
}

export function takeaway(s: DefenderState): string {
  const k = worstKind(s);
  if (s.recovered) return `You reported card losses fast enough to get ${usd(s.recovered)} back, and kept ${usd(s.money)} of ${usd(START_MONEY)}. Card payments can be disputed. Wires, gift cards and crypto cannot, which is why scammers ask for them.`;
  return `You stopped ${s.blocked} scams and kept ${usd(s.money)} of ${usd(START_MONEY)}${k ? `; ${NAMES[k]} cost you the most (${usd(s.stolenBy[k])})` : ''}. In real life, Americans reported losing over $10 billion to fraud in 2023 (FTC). Slow down, check the sender and never share a code.`;
}

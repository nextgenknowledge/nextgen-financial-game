/**
 * Feed Check (Newsroom): scroll a feed of short money posts and follow or skip each one. Every
 * post you follow, your $1,000 portfolio acts on, and a few posts later you find out how it went.
 * Twists: a pump-and-dump coin, a paid promotion with no label, a guru selling a course, a
 * giveaway scam and a "sell everything" panic post. Good, boring advice pays a little. At the end
 * you see who you trusted and what it cost or earned you. Pure model (tests/sims/feedCheck.test.ts);
 * the screen is src/activities/kinds/games/FeedCheck.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const POSTS = 14;
export const POST_SECONDS = 6;
export const START_MONEY = 1000;
/** Posts until a followed post's result shows up. */
export const REVEAL_AFTER = 2;
/** Entry: fewer posts, and you see at once how each one turned out. */
export const EASY_POSTS = 10;

export type PostKind = 'advice' | 'news' | 'pump' | 'hiddenAd' | 'labelledAd' | 'guru' | 'fear' | 'giveaway' | 'tip';

export interface PostDef {
  kind: PostKind;
  handle: string;
  followers: string;
  verified?: boolean;
  text: string;
  tag?: string;
  /** Effect of following, as a share of the stake (or a fixed dollar amount when `fixed`). */
  effect: number;
  fixed?: boolean;
  /** What happened, shown a couple of posts later. */
  reveal: string;
  /** The red flag (or green flag) to point out in the results. */
  flag: string;
}

/** The good posts: boring and right. */
const GOOD: PostDef[] = [
  { kind: 'advice', handle: '@slowmoneysara', followers: '48K', text: 'Most people who beat the market for a year don\'t do it again the next. I just buy a low-fee index fund every payday and get on with my life.', effect: 0.08, reveal: 'Your index fund rose steadily.', flag: 'No promises, no rush, low fees.' },
  { kind: 'advice', handle: '@budgetbex', followers: '120K', text: 'Before investing a cent: three months of expenses in a savings account. Then invest. Your future self will thank you during the next surprise bill.', effect: 0.06, reveal: 'Your emergency fund saved you from selling at a bad time.', flag: 'Sensible order of steps.' },
  { kind: 'advice', handle: '@feesmatter', followers: '22K', text: 'A 1% fee sounds tiny. Over 30 years it can eat a quarter of your savings. Check the expense ratio before you buy any fund.', effect: 0.07, reveal: 'You switched to a cheaper fund and kept more of your returns.', flag: 'Teaches you to check costs.' },
  { kind: 'advice', handle: '@diversedan', followers: '9K', text: 'Owning one stock is a bet. Owning 500 is a plan. Spread it out.', effect: 0.07, reveal: 'Your spread-out portfolio shrugged off a scandal at one company.', flag: 'Diversification, not a hot pick.' },
  { kind: 'news', handle: '@fincityledger', followers: '2.1M', verified: true, text: 'Central bank holds interest rates steady; savings accounts still paying about 4%.', effect: 0.03, reveal: 'Your cash kept earning interest.', flag: 'Plain news from a real newsroom.' },
  { kind: 'news', handle: '@fincityledger', followers: '2.1M', verified: true, text: 'Stock market ends the quarter up 3% after a bumpy month. Analysts say long-term investors shouldn\'t react to short swings.', effect: 0.04, reveal: 'Staying invested paid off.', flag: 'Facts, no call to act fast.' },
  { kind: 'advice', handle: '@teacherteo', followers: '15K', text: 'Compound interest in one line: $100 a month at 7% for 40 years is about $260,000. Starting at 25 instead of 35 nearly doubles it.', effect: 0.07, reveal: 'Starting early is quietly compounding.', flag: 'Real maths you can check.' },
  { kind: 'advice', handle: '@nursenia', followers: '31K', text: 'Paid off my 24% credit card before investing anything. Nothing in the market reliably beats 24%.', effect: 0.06, reveal: 'Paying off high-interest debt was a guaranteed "return".', flag: 'Compares real interest rates.' },
  { kind: 'advice', handle: '@plainfinance', followers: '74K', text: 'If anyone guarantees you a return above what a savings account pays, ask what the catch is. There always is one.', effect: 0.05, reveal: 'Asking "what\'s the catch?" kept you out of a bad deal.', flag: 'Teaches a red flag rather than selling something.' },
  { kind: 'news', handle: '@fincityledger', followers: '2.1M', verified: true, text: 'Regulator warns about fake investment apps copying real banks\' logos. Check the official website before downloading.', effect: 0.04, reveal: 'You checked an app before using it and stayed safe.', flag: 'A real warning, with a way to check.' },
  { kind: 'advice', handle: '@autopilotash', followers: '12K', text: 'Set up an automatic transfer to savings on payday. You can\'t spend what you never see.', effect: 0.05, reveal: 'Automatic saving added up without you noticing.', flag: 'A simple habit, nothing to buy.' },
  { kind: 'labelledAd', handle: '@harborbank', followers: '310K', verified: true, tag: '#ad Paid partnership', text: 'Our high-yield savings account pays 4.2% with no monthly fee. Insured deposits.', effect: 0.04, reveal: 'The savings account paid what it promised.', flag: 'Clearly labelled ad, and a plain, checkable offer.' },
];

/** The traps. */
const BAD: PostDef[] = [
  { kind: 'pump', handle: '@moonboyz', followers: '640K', text: '$SPARK coin up 400% this week. Next stop 100x. Get in NOW before it\'s too late!! 🚀', effect: -0.75, reveal: '$SPARK crashed 85%. The accounts hyping it sold their coins as fans bought: a pump-and-dump.', flag: 'Urgency, giant promises, a tiny coin.' },
  { kind: 'pump', handle: '@cryptokingkai', followers: '1.2M', verified: true, text: 'Loading up on $SPARK again. Last chance at these prices. Don\'t be the one who missed it.', effect: -0.7, reveal: '$SPARK kept falling. A blue tick only means the account paid or is famous, not that it\'s right.', flag: 'Fear of missing out; a verified badge isn\'t a guarantee.' },
  { kind: 'hiddenAd', handle: '@lifestylelana', followers: '890K', text: 'Honestly obsessed with the Apex Growth Fund. It literally changed my life. Link in bio!', effect: -0.15, reveal: 'Lana was paid to post this and didn\'t say so. The fund charges 2.3% a year and trailed the market.', flag: 'No #ad label, a vague "changed my life" and a link in bio.' },
  { kind: 'guru', handle: '@richbyfriday', followers: '2.4M', text: 'I made $1M trading from my phone. My course shows you EXACTLY how. Only $149 for the next 24 hours!', effect: -149, fixed: true, reveal: 'The course was $149 of things you could find free. The guru\'s real income is selling courses.', flag: 'Selling the secret instead of using it, plus a countdown.' },
  { kind: 'giveaway', handle: '@elon_m0nster', followers: '15K', text: 'GIVEAWAY: send any amount of coin to my wallet and I\'ll send DOUBLE back. Only for the next hour!', effect: -100, fixed: true, reveal: 'Nothing came back. It was an impersonator, and the money is gone for good.', flag: 'Too good to be true, a look-alike name and a time limit.' },
  { kind: 'fear', handle: '@doomdaily', followers: '330K', text: 'THE CRASH STARTS MONDAY. Sell everything and buy gold before the banks close!!!', effect: -0.12, reveal: 'There was no crash. You sold, paid fees, and missed a 5% rise.', flag: 'Panic, capital letters and a prediction no one can make.' },
  { kind: 'tip', handle: '@insiderjay', followers: '41K', text: 'Can\'t say how I know, but Quanta Chips is about to be bought out. Load up before Friday...', effect: -0.3, reveal: 'No buyout came and Quanta fell 30%. Trading on real secret tips is illegal anyway.', flag: 'A "secret" no stranger would really share.' },
  { kind: 'guru', handle: '@forexqueenfaye', followers: '780K', text: 'My students make $500 a DAY trading currencies. DM me "READY" to join my signals group ($59/month).', effect: -59, fixed: true, reveal: 'The signals lost money most weeks. The subscription was the only reliable profit, and it was Faye\'s.', flag: 'Huge daily income claims and a paid group.' },
  { kind: 'fear', handle: '@bankrunbill', followers: '96K', text: 'Your bank is about to FREEZE all accounts. Move your money to this "safe" wallet today (link below).', effect: -0.25, reveal: 'The "safe wallet" was run by the poster. Bank deposits up to the limit are insured; that link wasn\'t.', flag: 'Fear, urgency and a link to move your money.' },
  { kind: 'hiddenAd', handle: '@gymbrogains', followers: '510K', text: 'Been using the BetBoost app to grow my savings, way better than a boring bank. Use my code!', effect: -0.2, reveal: 'BetBoost is a betting app, paid for the post. Your "savings" were gambled.', flag: 'Unlabelled promo, a referral code and "way better than a bank".' },
];

/** Advanced: traps that look respectable, and good advice that doesn't. */
const SLY: PostDef[] = [
  { kind: 'fear', handle: '@fincityIedger', followers: '2.1M', verified: true, text: 'Customers of three banks must confirm their accounts today after a system update. Check whether yours is affected here.', effect: -0.25, reveal: 'The name was spelled with a capital i, not an l. The page behind the link copied your login.', flag: 'A look-alike name, a deadline and a link.' },
  { kind: 'hiddenAd', handle: '@summitfunds', followers: '205K', verified: true, tag: '#ad Paid partnership', text: 'The Summit Growth Fund returned 41% last year. Past performance does not guarantee future results.', effect: -0.1, reveal: 'The 41% followed two years of losses. The fund charges 1.9% a year and trailed the index.', flag: 'One good year picked out, and the fee never mentioned.' },
  { kind: 'tip', handle: '@quantquinn', followers: '58K', text: 'My strategy would have made 38% a year since 2015. Full backtest attached. Copying my trades is free.', effect: -0.2, reveal: 'The rules were tuned until they fitted the past. On new data they lost money.', flag: 'A backtest is not a track record: "would have made" means nobody made it.' },
  { kind: 'guru', handle: '@dividenddora', followers: '132K', text: 'This fund yields 14%. That is $1,400 a year on $10,000 for doing nothing. Why is nobody talking about it?', effect: -0.18, reveal: 'The yield was high because the price had been falling. The payout was cut in half a month later.', flag: 'A yield trap: a very high yield usually means the market expects a cut.' },
  { kind: 'tip', handle: '@optionsollie', followers: '87K', text: 'I sell options every Friday and have collected income 47 weeks in a row. Steady as a salary.', effect: -0.3, reveal: 'Week 48 lost more than the first 47 weeks had made.', flag: 'Small steady wins that hide one huge possible loss.' },
  { kind: 'advice', handle: '@ugly_charts', followers: '212', text: 'Treasury bills pay about 4.3% right now, and states do not tax the interest. Worth comparing with your savings account.', effect: 0.05, reveal: 'The Treasury bills paid exactly what they said.', flag: 'Few followers, but every fact can be checked.' },
  { kind: 'advice', handle: '@hotheadhank', followers: '3K', text: 'STOP paying 1.5% a year for a fund that just copies the index!! The same stocks cost 0.05% elsewhere!! Look it up!!', effect: 0.07, reveal: 'You compared fees, switched and kept the difference.', flag: 'Loud, but the claim can be checked and nothing is for sale.' },
  { kind: 'advice', handle: '@ritaonrisk', followers: '6K', text: 'Unpopular opinion: check your mix once a year, sell a little of what grew most, then delete the app.', effect: 0.06, reveal: 'Rebalancing once a year kept your risk where you wanted it.', flag: 'Fewer trades, not more, and nothing to buy.' },
];

export interface Post extends PostDef {
  id: number;
  likes: number;
}

export interface FeedState {
  /** Posts until a followed post's result shows. */
  revealAfter: number;
  queue: Post[];
  i: number;
  value: number;
  followed: { post: Post; stake: number; delta: number; at: number; revealed: boolean }[];
  skipped: Post[];
  lostToTraps: number;
  gained: number;
}

/** A short feed: roughly half good, the pump-and-dump in two parts, and the traps spread out. */
export function newFeed(rng: Rng, level?: Difficulty): FeedState {
  const easy = level === 'entry';
  const count = easy ? EASY_POSTS : POSTS;
  const good = rng.shuffle([...GOOD]).slice(0, 14);
  const bad = rng.shuffle(BAD.filter((b) => b.kind !== 'pump'));
  // Advanced: most of the run is the harder kind, topped up with ordinary posts
  const posts: PostDef[] = level === 'advanced' ? rng.shuffle([...rng.shuffle([...SLY]).slice(0, 7), ...good.slice(0, 4), ...bad.slice(0, 1)]) : rng.shuffle(easy ? [...good.slice(0, 5), ...bad.slice(0, 3)] : [...good, ...bad]);
  // The pump: first hype early-ish, the second a few posts later
  const p1 = easy ? rng.int(2, 3) : rng.int(3, level ? 5 : 8);
  posts.splice(p1, 0, BAD[0]);
  posts.splice(p1 + (easy ? rng.int(3, 5) : rng.int(4, 7)), 0, BAD[1]);
  return { revealAfter: easy ? 0 : REVEAL_AFTER, queue: posts.slice(0, count).map((p, id) => ({ ...p, id, likes: Math.round(rng.range(0.2, 9) * (p.kind === 'advice' ? 120 : 900)) })), i: 0, value: START_MONEY, followed: [], skipped: [], lostToTraps: 0, gained: 0 };
}

export const current = (s: FeedState): Post | null => s.queue[s.i] ?? null;
export const isTrap = (k: PostKind) => ['pump', 'hiddenAd', 'guru', 'giveaway', 'fear', 'tip'].includes(k);

/** Follow (act on) the current post: a fifth of your money rides on it (or the fixed cost). */
export function follow(s: FeedState) {
  const p = current(s);
  if (!p) return;
  const stake = p.fixed ? Math.abs(p.effect) : Math.round(s.value * 0.2);
  const delta = p.fixed ? p.effect : Math.round(stake * p.effect);
  s.followed.push({ post: p, stake, delta, at: s.i, revealed: false });
  s.i++;
}

export function skip(s: FeedState) {
  const p = current(s);
  if (!p) return;
  s.skipped.push(p);
  s.i++;
}

/** Results that are due now (a couple of posts after you followed). */
export function due(s: FeedState, all = false) {
  const out: FeedState['followed'] = [];
  for (const f of s.followed) {
    if (f.revealed || (!all && s.i - f.at < s.revealAfter + 1)) continue;
    f.revealed = true;
    s.value += f.delta;
    if (f.delta < 0) s.lostToTraps -= f.delta;
    else s.gained += f.delta;
    out.push(f);
  }
  return out;
}

export const over = (s: FeedState) => s.i >= s.queue.length;

/** 0..100: what you gained from good posts and avoided from traps. */
export function feedScore(s: FeedState): number {
  const trapsFollowed = s.followed.filter((f) => isTrap(f.post.kind)).length;
  const goodFollowed = s.followed.filter((f) => !isTrap(f.post.kind)).length;
  const goodSeen = s.queue.slice(0, s.i).filter((p) => !isTrap(p.kind)).length || 1;
  const base = 70 * (goodFollowed / goodSeen) + 30;
  return Math.round(Math.max(0, Math.min(100, base - trapsFollowed * 12 - Math.max(0, s.lostToTraps - 100) / 15)));
}

export function worstFollow(s: FeedState) {
  return [...s.followed].sort((a, b) => a.delta - b.delta)[0] ?? null;
}

export function lossCause(s: FeedState): string | undefined {
  if (feedScore(s) >= 45) return undefined;
  const w = worstFollow(s);
  if (w && w.delta < 0) return `Following ${w.post.handle} cost you $${Math.abs(w.delta)}: ${w.post.reveal}`;
  return 'You skipped nearly everything, including the good advice. Staying safe from scams matters, but so does acting on boring, sensible advice.';
}

export function takeaway(s: FeedState): string {
  const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
  const traps = s.followed.filter((f) => isTrap(f.post.kind));
  if (traps.length) return `Hype, hidden ads and scams cost you ${usd(s.lostToTraps)}; boring, sensible posts earned ${usd(s.gained)}. Red flags: urgency, guaranteed or giant returns, "link in bio" with no #ad label, and anyone selling the secret instead of using it.`;
  return `You dodged every trap and earned ${usd(s.gained)} from sensible posts. The best money advice is usually dull: low fees, diversify, keep an emergency fund. If a post makes you feel rushed, that's the signal to slow down.`;
}

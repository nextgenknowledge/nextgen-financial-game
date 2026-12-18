/** The Auction Room, the run: starts one, passes bids to the rules and pays out at the end. Scene: AuctionScene.tsx, catalogue and bidding: AuctionHud.tsx. */
import { getWorld } from '@/store/game';
import { playSfx } from '@/engine/audio';
import { makeRng } from '@/game/rng';
import { career, servedAt } from '@/game/cityJobs';
import { FUND, bought, check, created, fundIrr, good, nextLot, openLot, pass, raise, roomScore, roomTakeaway, startRoom, type AuctionEvent, type CheckId, type Room } from '@/game/sims/auctionRoom';
import { spendEdges } from '../kinds/games/career';
import { enterShiftRoom, settleRun, shift } from './jobRun';

export const AUCTION = 'auction-room';
export const AUCTION_SCENE = `shift:${AUCTION}`;

export const auction: {
  run: Room | null;
  /** What the auctioneer just said. */
  call: string;
  /** When each bidder last raised a paddle (your own is last). */
  raised: number[];
  hammer: number;
  ready: boolean;
  leaving: number;
} = { run: null, call: '', raised: [], hammer: 0, ready: false, leaving: 0 };

export const gbp = (v: number, sign = false) => `${v < -0.04 ? '-' : sign && v > 0.04 ? '+' : ''}£${Math.abs(v).toFixed(1)}M`;

export function startAuctionRun() {
  const w = getWorld();
  if (!w) return;
  shift.lastEnd = null;
  auction.run = startRoom(career(AUCTION, servedAt(w, AUCTION)).index, makeRng(Math.floor(Math.random() * 1e9)), spendEdges(AUCTION));
  Object.assign(auction, { call: '', raised: [], hammer: 0, ready: false, leaving: 0 });
  enterShiftRoom(AUCTION, AUCTION_SCENE);
}

export function onAuction(events: AuctionEvent[]) {
  const s = auction.run;
  if (!s) return;
  const rivals = s.lots[s.at].rivals;
  for (const e of events) {
    if (e.kind === 'bid') {
      auction.raised[e.who] = performance.now();
      auction.call = `${gbp(s.bid)}, with ${rivals[e.who].name}.`;
      playSfx('tick');
    }
    if (e.kind === 'once') auction.call = s.holder === null ? `Who will start me at ${gbp(s.bid)}?` : `At ${gbp(s.bid)}. Going once.`;
    if (e.kind === 'twice') {
      auction.call = s.holder === -1 ? 'It is your bid. Going twice.' : 'Going twice. Last chance.';
      playSfx('tick');
    }
    if (e.kind === 'sold') {
      auction.call = e.who === null ? 'No sale.' : e.who === -1 ? `Sold to you, at ${gbp(s.bid)}.` : `Sold to ${rivals[e.who].name}, at ${gbp(s.bid)}.`;
      auction.hammer = performance.now();
      playSfx(e.who === -1 ? 'levelup' : 'pop');
    }
  }
}

export function runCheck(id: CheckId) {
  const s = auction.run;
  const f = s && check(s, id);
  if (f) playSfx(f.bad ? 'wrong' : 'coin');
}
export function startBidding() {
  const s = auction.run;
  if (!s) return;
  openLot(s);
  auction.raised = [];
  auction.call = `${s.lots[s.at].trade.name}. Who will start me at ${gbp(s.bid)}?`;
  playSfx('star');
}
export function bid() {
  const s = auction.run;
  if (!s || !raise(s)) return;
  auction.raised[s.lots[s.at].rivals.length] = performance.now();
  auction.call = `${gbp(s.bid)}, your bid.`;
  playSfx('coin');
}
export function letGo() {
  if (auction.run) pass(auction.run);
  playSfx('click');
}
export function onward() {
  const s = auction.run;
  if (!s) return;
  nextLot(s);
  auction.call = '';
  if (s.phase === 'over') auction.leaving = performance.now();
  playSfx('click');
}
/** Leave early: lots already sold still count. */
export function leaveAuction() {
  const s = auction.run;
  if (!s || auction.leaving) return;
  s.phase = 'over';
  auction.leaving = performance.now();
}

export function endAuction() {
  const s = auction.run;
  if (!s) return;
  auction.run = null;
  const mine = bought(s);
  const made = created(s);
  const year = fundIrr(s) * 100;
  settleRun(AUCTION, {
    score: roomScore(s),
    count: good(s),
    best: Math.max(0, Math.round(made * 10) / 10),
    icon: made >= 0 ? '🔨' : '📉',
    title: mine.length ? `${mine.length} bought, ${year.toFixed(0)}% a year` : 'You went home with the cash',
    cause: s.deals.length ? `${good(s)} good calls in ${s.deals.length} lots. ${made >= 0 ? 'Value created' : 'Value lost'} against a 10% hurdle: ${gbp(made, true)}.` : 'You left before the first lot.',
    takeaway: roomTakeaway(s),
    summary: `Ran a £${FUND}M buyout fund through ${s.deals.length} auctions: ${gbp(made, true)} against the hurdle.`,
  });
}

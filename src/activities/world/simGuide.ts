/**
 * The words around a city sim, by difficulty: the goal kept on screen, and on Entry what "What now?"
 * answers for the screen you are on. First-play coaching is in simTutorials.ts.
 */
import type { Difficulty } from '@/game/types';
import { light, questionsOf } from '@/game/sims/loanDesk';
import { bookNow, company, leanDir } from '@/game/sims/earningsDesk';
import { ask, myValue } from '@/game/sims/auctionRoom';
import { backed, pitchLight, pitching } from '@/game/sims/ventureFund';
import { bookOf, insured, priceRatio } from '@/game/sims/stormDesk';
import { loan } from './loanRun';
import { desk } from './deskRun';
import { auction, gbp } from './auctionRun';
import { street } from './streetRun';
import { storm } from './stormRun';
import { METHODS, METHOD_IDS, foreign, swinging } from '@/game/sims/tradeDocks';
import { bestChoice, canDelay, forecast, openOffer, pending, plan } from '@/game/sims/cafeCash';
import { cafe, cash } from './cafeRun';
import { ROWS, allIn, deal, fairRow, landed, outlook, priceOf } from '@/game/sims/ipoBell';
import { ipo, usd } from './ipoRun';
import { LIMIT as FLOOR, LOT, DUR, after, allServed, client, lean, worth } from '@/game/sims/giltDesk';
import { gbp as sterling, gilt } from './giltRun';
import { GATES } from '@/game/sims/tapPay';
import { tap } from './tapRun';
import { CLIFF, chapter, ifBig, offerEv } from '@/game/sims/startupOffer';
import { band } from './bandRun';
import { PATHS, latest as headline } from '@/game/sims/policyBand';
import { cash as dollars, offer, pct } from './offerRun';
import { atSea, docks, picked, trust } from './docksRun';

export const SIM_GOALS: Record<string, Record<Difficulty, string>> = {
  'loan-desk': { entry: 'Goal: lend to people who will pay the bank back. Say no to the risky ones.', advanced: 'Goal: lend where the rate covers the risk, and turn down the rest.' },
  'earnings-desk': { entry: 'Goal: use the clues to guess if the stock goes up or down, and grow your $10M.', advanced: 'Goal: profit from earnings surprises without a 10% loss, which closes your book.' },
  'auction-room': { entry: 'Goal: buy companies for less than they are worth. Stop when the price gets too high.', advanced: 'Goal: buy below your own valuation and beat a 10% yearly return.' },
  'seed-street': { entry: 'Goal: back good startups early and turn $20M into much more.', advanced: 'Goal: return 3x or more on a $20M fund in eight years.' },
  'policy-band': { entry: 'Goal: keep the balloon between the lanterns and prices near 2%.', advanced: 'Goal: reserves for what will pass, the path for what will last.' },
  'startup-offer': { entry: 'Goal: pick the best offer, and leave if the company is in trouble.', advanced: 'Goal: weigh pay against slice times odds, then watch the runway.' },
  'tap-pay': { entry: 'Goal: catch the red cards, but keep the queues moving.', advanced: 'Goal: check only where the likely loss beats the cost of the queue.' },
  'gilt-desk': { entry: 'Goal: trade with everyone, then make the beam level.', advanced: 'Goal: earn from clients and be level when the Bank changes rates.' },
  'ipo-bell': { entry: 'Goal: find the highest price where green buyers want all the shares.', advanced: 'Goal: price each company so it closes day one up 5 to 18%.' },
  'corner-cafe-cash': { entry: 'Goal: make money, and never let the tank run dry.', advanced: 'Goal: take on profitable work without missing a bill. Two misses and you close.' },
  'trade-docks': { entry: 'Goal: lend money for each ship to someone who will pay it back.', advanced: 'Goal: earn fees on every sound deal without holding a debt nobody will pay.' },
  'storm-desk': { entry: 'Goal: collect more money from ports than storms cost you.', advanced: 'Goal: grow your capital over four seasons without letting one storm sink you.' },
};

/** Entry: the next useful thing to do on the screen that is up. */
export const WHAT_NOW: Record<string, () => string> = {
  'loan-desk': () => {
    const d = loan.run;
    if (!d || d.phase === 'years') return 'Watch the five years go by. Loans that stop being paid turn red.';
    if (d.phase === 'reply') return 'Read how that decision went, then call the next person.';
    if (!d.sheet.paySeen) return 'Look at the pay record and press the figure on it. That is what this person really earns.';
    if (!d.sheet.debtsSeen) return 'Look at the credit report and press the debts on it. That is what this person really owes.';
    if (!d.asked.length && questionsOf(d) > 0) return 'Ask a question. The answer can change the risk light.';
    return { green: 'The light is green, so this loan should earn the bank money. Lend it.', yellow: 'The light is yellow, so it could go either way. Another question might help you decide.', red: 'The light is red. The bank would probably lose money, so say no.' }[light(d)];
  },
  'earnings-desk': () => {
    const s = desk.run;
    if (!s) return '';
    if (s.phase === 'report') return 'The news is out and the stock has moved. Open the market to see the rest of the day.';
    if (s.phase === 'live') return Math.abs(bookNow(s).shares) > 1 ? 'You can hold until the close, or press Close everything to keep what you have now.' : 'You hold nothing. Skip to the close to move on.';
    if (s.phase === 'review') return 'See which clues were right, then go on to the next company.';
    const w = leanDir(company(s));
    return w ? `Count the arrows. More of them point ${w > 0 ? 'up, so bet that it rises' : 'down, so bet that it falls'}. A bigger bet wins or loses more.` : 'The clues point both ways. Sit out or make a small bet.';
  },
  'auction-room': () => {
    const s = auction.run;
    if (!s) return '';
    if (s.phase === 'result') return 'See how the deal turned out five years later, then go to the next lot.';
    if (s.phase === 'auction') return s.holder === -1 ? 'You have the highest bid. Wait and see if anyone goes higher.' : ask(s) <= myValue(s) ? `The next price is under your ${gbp(myValue(s))} limit, so you can bid.` : `The price has gone past your ${gbp(myValue(s))} limit. Let it go.`;
    if (s.checked.length < 3) return 'Pay for a check. If it finds a problem, the most you should pay goes down.';
    return `You know the most you should pay: ${gbp(myValue(s))}. Open the bidding.`;
  },
  'seed-street': () => {
    const s = street.run;
    if (!s) return '';
    if (s.queue[0]?.kind === 'raise') return 'If this startup is growing fast, put in more to keep your share. If it is slow, sit out.';
    if (s.queue[0]) return 'Selling is safe money today. Keep it only if it is still growing fast.';
    if (s.phase === 'decide') return 'Read how each startup did, then start the next year.';
    const f = street.pick === null ? null : s.firms[street.pick];
    if (!pitching(s).length) return 'No more pitches. Close the year and see how your startups grow.';
    if (!f || f.status !== 'pitch') return 'Pick a startup along the bottom to read its pitch.';
    const l = pitchLight(f);
    if (!l) return s.hours > 0 ? 'Ask the founder a question. Green answers are good signs, red ones are warnings.' : 'You are out of meeting time. Back the ones with green answers, then close the year.';
    if (f.paid) return 'You backed this one. Look at the others, or close the year.';
    return l === 'green' ? 'The answers look good. Write a cheque.' : l === 'red' ? 'The answers are bad news. Pass on this one.' : `The answers are mixed. ${backed(s).length ? 'Pass, or put in a small cheque.' : 'Ask one more question.'}`;
  },
  'policy-band': () => {
    const d = band.run;
    if (!d) return '';
    if (d.phase === 'ready') return 'Press start. Then hold the up or down button whenever the balloon gets close to the lanterns.';
    if (d.phase !== 'fly') return 'See which news passed and which stayed, then fly the next year.';
    if (d.out) return d.x > 0 ? 'You are above the band. Hold Sell your dollar to come down!' : 'You are below the band. Hold Buy your dollar to go up!';
    if (d.path !== d.need) return `The news is here to stay, so prices are ${d.need > d.path ? 'heating up' : 'cooling off'}. Set the path to ${PATHS[d.need].name}.`;
    const n = headline(d);
    if (n?.kind === 'attack' && d.t < n.to) return 'Speculators are pulling your dollar down. Hold Buy your dollar until they give up!';
    if (Math.abs(d.x) > 0.5) return d.x > 0 ? 'The balloon is getting high. Hold Sell your dollar for a moment.' : 'The balloon is getting low. Hold Buy your dollar for a moment.';
    return 'All is calm. Let go of the buttons and save your reserves.';
  },
  'startup-offer': () => {
    const d = offer.run;
    if (!d) return '';
    const c = chapter(d);
    if (d.phase === 'choose') {
      const o = c.offers.reduce((a, x) => (offerEv(x) > offerEv(a) ? x : a));
      return `Think about ${o.name}. It pays ${dollars(o.pay * 4)} for sure, and has a ${pct(o.odds)} chance of another ${dollars(ifBig(o))}.`;
    }
    if (d.phase === 'ask') {
      const a = c.ask;
      const good = a.kind === 'swap' ? a.ev > a.cost * 4 : a.cost > a.ev;
      return a.kind === 'swap' ? (good ? 'The extra slice is worth more than the pay you give up. Take the swap.' : 'You would give up more pay than the extra slice is worth. Keep your pay.') : good ? 'They offer more than your half is worth on average. Take the cash.' : 'Your half is worth more than they offer on average. Keep your slice.';
    }
    if (d.phase === 'years') {
      if (!d.known) return 'Keep working. Your slice fills with gold, and news about the company is on the way.';
      if (c.strong) return 'The company is doing well. Stay, so you can earn your whole slice.';
      return d.month < CLIFF && c.end > CLIFF ? 'The company is in trouble, but your first year is nearly done. Wait for it, then leave!' : 'The company is running out of cash. Leave for a safe job now!';
    }
    return d.phase === 'done' ? 'See what each offer was worth, then look at the next ones.' : 'Watch who gets paid first when it is all over.';
  },
  'tap-pay': () => {
    const d = tap.run;
    if (!d) return '';
    if (d.phase === 'done') return 'See what you earned and what you lost, then start the next shift.';
    const name = (i: number) => GATES[d.gates[i].id].name;
    if (d.phase === 'ready') return 'Set the Phones gate to ID check, because a thief takes the most there. Leave the others on Tap, then open the gates.';
    // The biggest danger first, then the longest needless queue
    const order = d.gates.map((_, i) => i).sort((a, b) => GATES[d.gates[b].id].loss - GATES[d.gates[a].id].loss);
    const risk = order.find((i) => d.gates[i].mode === 0 && d.gates[i].id !== 'train' && d.gates[i].queue.some((p) => p.flag));
    if (risk !== undefined) return `There is a red card at the ${name(risk)} gate. Switch it to ID check!`;
    const slow = order.find((i) => d.gates[i].mode === 2 && d.gates[i].queue.length >= 4 && !d.gates[i].queue.some((p) => p.flag));
    if (slow !== undefined) return `The ${name(slow)} queue is long and has no red cards. Switch it to Tap.`;
    return 'All good. Keep looking for red cards in the queues.';
  },
  'gilt-desk': () => {
    const d = gilt.run;
    if (!d) return '';
    if (d.phase === 'done') return 'See what the change in rates did, then go to the next meeting.';
    if (d.phase !== 'desk') return 'The Bank is speaking. If your beam is level, you are safe.';
    const m = lean(d);
    const times = Math.round(Math.abs(m) / (LOT[10] * DUR[10]));
    const fix = `Press ${m > 0 ? 'Sell' : 'Buy'} ${times === 1 ? 'once' : `${times} times`} to make the beam level.`;
    const c = client(d);
    if (c) {
      if (Math.abs(after(d, c)) > FLOOR) return `This trade would tip the beam over. ${fix} Then take it.`;
      if (worth(d, c) <= 0) return 'This client offers a bad price, so you would lose money. Say no thanks.';
      return `Take this deal. You earn ${sterling(c.earn)}, and you can level the beam afterwards.`;
    }
    if (!allServed(d)) return 'The next client is on the way.';
    return times ? fix : 'The beam is level. You are ready for the Bank!';
  },
  'ipo-bell': () => {
    const d = ipo.run;
    if (!d) return '';
    const k = deal(d);
    if (d.phase === 'done') return 'Read how the first day went, then open the next company.';
    if (d.phase !== 'book') return 'The shares are trading. A small rise means your price was fair.';
    if (!allIn(d)) return 'Orders are still landing on the wall. Green ones keep their shares, orange ones sell on day one.';
    const best = fairRow(landed(d), k.shares);
    if (k.row < best && k.row < ROWS - 1) return `Green buyers fill the deal with some left over, so you can ask for more. Move the bar up to ${usd(priceOf(k, best))}.`;
    if (k.row > best) return outlook(d, k, k.row).pop > 0 ? `This is a little high. Green buyers fill the whole deal at ${usd(priceOf(k, best))}.` : `Too few green buyers will pay this much. Move the bar down to ${usd(priceOf(k, best))}.`;
    return 'This is the highest price where green buyers want every share. Ring the bell!';
  },
  'corner-cafe-cash': () => {
    const d = cafe.run;
    if (!d) return '';
    const o = openOffer(d);
    if (o) {
      const c = bestChoice(d, o);
      const low = Math.min(...forecast(d, plan(d, o, 'take')));
      if (o.kind === 'machine') return c === 'take' ? 'You can pay for the machine and still cover your bills. Buy it, and save the extra 20%.' : `Buying it now drops the tank to about ${cash(low)}. Pay in parts instead.`;
      if (c === 'take') return low < 0 ? `This makes money and is worth doing. The line dips to about ${cash(low)}, so borrow from the bank to get through it.` : 'This makes money, and the dashed line stays out of the red. Say yes.';
      if (o.kind === 'job' && o.grade === 'shaky') return 'The light is red. This client may only pay half, so say no.';
      return `The dashed line drops to about ${cash(low)}. That is too low to be safe, so say no.`;
    }
    const low = Math.min(...forecast(d).slice(0, 30));
    if (low < 0) return pending(d).some((f) => canDelay(f) && f.at < d.t + 2) ? 'The line goes into the red soon. Borrow from the bank, or tap a red capsule and ask to pay later.' : 'The line goes into the red soon. Borrow from the bank before the bill arrives.';
    if (d.loan > 0 && low > 2000) return 'You have plenty in the tank. Pay back some of the loan so it stops costing you.';
    return 'Your bills are covered for now. Watch the chart and wait for the next offer.';
  },
  'trade-docks': () => {
    const d = docks.run;
    if (!d) return '';
    const s = picked();
    if (!s) return d.ships.some((k) => k.state === 'docked') ? 'Tap the ship at the dock to see who is buying and who is selling.' : atSea(d).length ? 'Watch the ship cross the harbour. You are paid back when it reaches the other side.' : 'Wait for the next ship.';
    const safe = METHOD_IDS.filter((m) => trust(s, m) === 'green').sort((a, b) => METHODS[b].fee - METHODS[a].fee);
    if (!safe.length) return 'Nobody here has a green light, so nobody is likely to pay you back. Turn it down.';
    const who = METHODS[safe[0]].payer.toLowerCase();
    if (docks.method !== safe[0]) return safe.length > 1 ? `More than one light is green. The ${who} earns you the biggest fee, so pick that.` : `Only the ${who} has a green light. Pick that.`;
    if (foreign(s) && swinging(d, s.cur) !== docks.lock) return docks.lock ? 'This currency is steady, so you do not need to pay to lock it.' : 'This currency is swinging. Lock the exchange rate.';
    return 'That looks good. Press the big button to pay the seller and send the ship.';
  },
  'storm-desk': () => {
    const d = storm.run;
    if (!d) return '';
    if (d.phase === 'report') return 'Compare the money in with the money out, then start the next season.';
    if (d.phase === 'sea') return d.storm && insured(d) && !d.covered ? 'If the storm is heading for a port you insure, buy last-minute cover before it gets dearer.' : 'Watch the storms cross the map.';
    if (!bookOf(d).allowed) return 'You have taken on too much risk. Open a port and take back your offer.';
    const k = storm.pick === null ? null : d.risks.find((r) => r.port.id === storm.pick);
    if (k?.quote && priceRatio(k) < 1.15) return 'This port pays too little for its risk. Tap your quote again to take it back.';
    if (k && !k.quote) return priceRatio(k, 'match') > 1.4 ? 'This port pays well for its risk. Offer to insure it.' : 'This port pays too little for its risk. Close it and try another.';
    return d.risks.some((r) => r.quote) ? 'Look at the other ports, or send your quotes to start the season.' : 'Tap a port. Look for one where the price is green.';
  },
};

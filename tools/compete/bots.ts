/**
 * Computer players for testing the trading competition's fairness (never shipped). They see
 * only what a person would see: prices so far, headlines as they come out, and each asset's
 * "Also affected by" knowledge (the template's possible links, not which ones happen).
 *   link: trades news about one asset and also the assets it affects, once their prices agree.
 *   direct: only trades the asset named in confirmed news, once its price agrees.
 *   random: ignores the news and clicks.
 *   hold: puts everything in one asset on day 1 and waits.
 */
import { ASSETS, ASSET_INDEX } from '../../functions/_lib/compete/assets';
import { ASSET_TEMPLATES, WORLD_TEMPLATES } from '../../functions/_lib/compete/headlines';
import { STEPS, type Rand, type RunMarket } from '../../functions/_lib/compete/market';
import { buy, closeOut, newBook, sell, totalReturn } from '../../functions/_lib/compete/trade';

export type Strategy = 'link' | 'direct' | 'random' | 'hold';

/** A small seeded source for tests only (production uses secureRand). */
export function testRand(seed: number): Rand {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TEMPLATE = new Map<string, { asset?: string; good: boolean; links: [string, number][] }>([
  ...ASSET_TEMPLATES.map((t) => [t.id, { asset: t.asset, good: t.good, links: t.links.map(([a, d]) => [a, d] as [string, number]) }] as const),
  ...WORLD_TEMPLATES.map((t) => [t.id, { good: t.good, links: t.effects.map(([a, d]) => [a, d] as [string, number]) }] as const),
]);

interface Watch {
  asset: string;
  until: number;
  base: number;
  share: number;
}

interface Hold {
  until: number;
  peak: number;
}

/** Steps (half seconds) between a headline and the bot's order: about how long a person takes. */
const REACT = 5;

/** Play one full run with a strategy; returns the total return. */
export function playRun(market: RunMarket, strategy: Strategy, rand: Rand): number {
  const book = newBook();
  const px = (a: string, s: number) => market.prices[ASSET_INDEX[a]][Math.max(0, Math.min(STEPS - 1, s))];
  const watches: Watch[] = [];
  const holds = new Map<string, Hold>();
  const eventAt = new Map(market.events.filter((e) => e.headline !== undefined).map((e) => [e.headline!, e]));

  const doBuy = (asset: string, share: number, s: number, hold: number) => {
    const dollars = Math.floor(book.cash * share);
    if (holds.has(asset) || dollars < 50) return;
    if (typeof buy(book, asset, dollars, px(asset, s), s) !== 'string') holds.set(asset, { until: s + hold, peak: px(asset, s) });
  };
  const doSell = (asset: string, s: number) => {
    sell(book, asset, 'all', px(asset, s), s);
    holds.delete(asset);
  };

  for (let s = 0; s < STEPS - 1; s++) {
    if (strategy === 'hold') {
      const a = ASSETS[Math.floor(rand() * ASSETS.length)].id;
      if (s === 0) buy(book, a, book.cash, px(a, s), s);
      continue;
    }
    if (strategy === 'random') {
      // A click every four seconds or so
      if (rand() < 0.12) {
        const held = Object.keys(book.pos);
        if (held.length && rand() < 0.45) {
          const a = held[Math.floor(rand() * held.length)];
          sell(book, a, 'all', px(a, s), s);
        } else {
          const a = ASSETS[Math.floor(rand() * ASSETS.length)].id;
          buy(book, a, Math.min(book.cash, [1000, 2500, 5000, book.cash][Math.floor(rand() * 4)]), px(a, s), s);
        }
      }
      continue;
    }

    for (const h of market.headlines) {
      if (h.step + REACT !== s) continue;
      const t = TEMPLATE.get(eventAt.get(h.id)?.template ?? '');
      if (!t) continue;
      const dir = t.good ? 1 : -1;
      if (h.tag === 'world') {
        if (strategy === 'link') for (const [a, ld] of t.links) if (ld > 0) watches.push({ asset: a, until: s + 14, base: px(a, h.step - 1), share: 0.8 });
        continue;
      }
      const a = h.asset!;
      const agrees = (px(a, s) / px(a, h.step - 1) - 1) * dir > 0.012;
      // Bad news about something you own: get out
      if (dir < 0 && holds.has(a) && (h.tag === 'confirmed' || agrees)) doSell(a, s);
      if (strategy === 'direct') {
        if (h.tag === 'confirmed' && dir > 0 && agrees) doBuy(a, 0.8, s, 22);
        continue;
      }
      // Link reader: rumors too, but only once the price agrees
      if (!agrees) continue;
      if (dir > 0) doBuy(a, 0.8, s, 22);
      for (const [la, ld] of t.links) if (dir * ld > 0) watches.push({ asset: la, until: s + 18, base: px(la, h.step - 1), share: 0.9 });
    }

    // Knock-on moves: buy once the linked asset starts moving the expected way
    for (let i = watches.length - 1; i >= 0; i--) {
      const w = watches[i];
      if (s > w.until) watches.splice(i, 1);
      else if (px(w.asset, s) / w.base - 1 > 0.025) {
        doBuy(w.asset, w.share, s, 18);
        watches.splice(i, 1);
      }
    }

    // Sell when the move is done or starts to fade
    for (const [a, h] of holds) {
      const p = px(a, s);
      h.peak = Math.max(h.peak, p);
      if (s >= h.until || p < h.peak * 0.95) doSell(a, s);
    }
  }
  closeOut(book, market);
  return totalReturn(book.cash);
}

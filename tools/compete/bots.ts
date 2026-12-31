/**
 * Computer players for testing the trading competition's fairness (never shipped). They see
 * only what a person would see: prices so far, headlines as they come out, and each asset's
 * "Also affected by" knowledge (the template's possible links, not which ones happen).
 *   link: trades news about one asset and also the assets it affects, once their prices agree.
 *   direct: only trades the asset named in confirmed news, once its price agrees.
 *   random: ignores the news and clicks.
 */
import { ASSETS, ASSET_INDEX } from '../../functions/_lib/compete/assets';
import { ASSET_TEMPLATES, WORLD_TEMPLATES } from '../../functions/_lib/compete/headlines';
import { DAYS, STEPS, type Rand, type RunMarket } from '../../functions/_lib/compete/market';
import { buy, closeDay, newBook, sell, totalReturn, type Book } from '../../functions/_lib/compete/trade';

export type Strategy = 'link' | 'direct' | 'random';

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
  from: number;
  until: number;
  base: number;
  need: number;
  share: number;
}

interface Hold {
  until: number;
  peak: number;
}

/** Play one full run with a strategy; returns the total return. */
export function playRun(market: RunMarket, strategy: Strategy, rand: Rand): number {
  const book = newBook();
  for (let d = 0; d < DAYS; d++) playDay(book, market, d, strategy, rand);
  return totalReturn(book.cash);
}

function playDay(book: Book, market: RunMarket, d: number, strategy: Strategy, rand: Rand) {
  const day = market.days[d];
  const px = (a: string, s: number) => day.prices[ASSET_INDEX[a]][Math.max(0, Math.min(STEPS - 1, s))];
  const watches: Watch[] = [];
  const holds = new Map<string, Hold>();
  const eventAt = new Map(day.events.filter((e) => e.headline !== undefined).map((e) => [e.headline!, e]));
  const react = strategy === 'link' ? 2 : 3;

  const doBuy = (asset: string, share: number, s: number, hold: number) => {
    if (holds.has(asset) || book.cash < 50) return;
    const f = buy(book, asset, share, px(asset, s), d, s);
    if (typeof f !== 'string') holds.set(asset, { until: s + hold, peak: px(asset, s) });
  };

  for (let s = 0; s < STEPS - 1; s++) {
    if (strategy === 'random') {
      if (rand() < 0.12) {
        const held = Object.keys(book.pos);
        if (held.length && rand() < 0.45) {
          const a = held[Math.floor(rand() * held.length)];
          sell(book, a, px(a, s), d, s);
        }
        else {
          const a = ASSETS[Math.floor(rand() * ASSETS.length)].id;
          buy(book, a, [0.25, 0.5, 1][Math.floor(rand() * 3)], px(a, s), d, s);
        }
      }
      continue;
    }

    // Read headlines a moment after they come out
    for (const h of day.headlines) {
      if (h.step + react !== s) continue;
      const e = eventAt.get(h.id);
      const t = e?.template ? TEMPLATE.get(e.template) : undefined;
      if (!t) continue;
      const dir = t.good ? 1 : -1;
      if (h.tag === 'world') {
        if (strategy !== 'link') continue;
        for (const [a, ld] of t.links) if (ld > 0) watches.push({ asset: a, from: s, until: s + 8, base: px(a, h.step - 1), need: 0.006, share: 0.5 });
        continue;
      }
      const a = h.asset!;
      const moved = px(a, s) / px(a, h.step - 1) - 1;
      // Bad news about something you own: get out
      if (dir < 0 && holds.has(a) && (h.tag === 'confirmed' || moved < -0.005)) {
        sell(book, a, px(a, s), d, s);
        holds.delete(a);
      }
      const agrees = moved * dir > 0.004;
      if (strategy === 'direct') {
        if (h.tag === 'confirmed' && dir > 0 && agrees) doBuy(a, 0.5, s, 12);
        continue;
      }
      // Link reader: rumors too, but only once the price agrees
      if (!agrees && h.tag === 'rumor') continue;
      if (dir > 0 && agrees) doBuy(a, 0.5, s, 11);
      if (agrees) for (const [la, ld] of t.links) if (dir * ld > 0) watches.push({ asset: la, from: s, until: s + 9, base: px(la, h.step - 1), need: 0.006, share: 0.5 });
    }

    // Knock-on moves: buy once the linked asset starts moving the expected way
    for (let i = watches.length - 1; i >= 0; i--) {
      const w = watches[i];
      if (s > w.until) {
        watches.splice(i, 1);
        continue;
      }
      if (px(w.asset, s) / w.base - 1 > w.need) {
        doBuy(w.asset, w.share, s, 10);
        watches.splice(i, 1);
      }
    }

    // Sell when the move is done or starts to fade
    for (const [a, h] of holds) {
      const p = px(a, s);
      h.peak = Math.max(h.peak, p);
      if (s >= h.until || p < h.peak * 0.988) {
        sell(book, a, p, d, s);
        holds.delete(a);
      }
    }
  }
  closeDay(book, day);
}

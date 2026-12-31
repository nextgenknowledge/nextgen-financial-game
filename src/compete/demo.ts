/**
 * A pretend market for the screen behind the Coming soon card and the start card. The real
 * trading screen plays on it, so visitors see what the contest looks like, but nothing here
 * touches the server or a real run, and none of the contest's own headlines are in it.
 */
import { DAYS, DAY_STEPS, START_CASH, STEP_MS, type Candle, type Headline, type Market, type PublicAsset } from './api';

const NEWS: Omit<Headline, 'id' | 'step'>[] = [
  { text: 'Fuel prices are climbing this week', tag: 'world' },
  { text: 'Shoppers are spending more than expected', tag: 'world' },
  { text: 'A big product launch may be delayed', tag: 'rumor' },
  { text: 'A storm is moving toward the port', tag: 'world' },
  { text: 'Technology sales are growing again', tag: 'confirmed' },
];
const HISTORY = 60;
/** The preview opens on this day, so the chart, the news and the trades are already going. */
const DAY = 41;

/** Made-up prices that wander, with a few longer runs up and down. */
function wander(steps: number, start: number, vol: number): number[] {
  let p = start;
  let drift = 0;
  return Array.from({ length: steps }, () => {
    if (Math.random() < 0.04) drift = (Math.random() - 0.5) * vol * 0.4;
    // Pulled back toward the real price, so nothing drifts somewhere silly
    p *= 1 + drift + (Math.random() - 0.5) * vol - 0.006 * Math.log(p / start);
    return p;
  });
}

const candle = (p: number[]): Candle => [p[0], Math.max(...p), Math.min(...p), p[p.length - 1]];

export function demoMarket(assets: PublicAsset[], still = false): Market {
  const paths = assets.map((a) => wander((HISTORY + DAYS) * DAY_STEPS, a.base, a.kind === 'coin' ? 0.022 : 0.013));
  const history = paths.map((p) => Array.from({ length: HISTORY }, (_, d) => candle(p.slice(d * DAY_STEPS, (d + 1) * DAY_STEPS))));
  const prices = paths.map((p) => p.slice(HISTORY * DAY_STEPS));
  const opened = Date.now();
  const pos = [0, 2, 10].filter((i) => assets[i]).map((i, k) => ({ asset: assets[i].id, qty: [2500, 1000, 1500][k] / prices[i][20 * DAY_STEPS], paid: [2500, 1000, 1500][k] }));
  const no = () => Promise.reject(new Error('Only a preview'));
  return {
    start: async () => ({ run: 'preview', now: opened }),
    tick: async (run, have) => {
      const now = still ? opened : Date.now();
      const step = DAY * DAY_STEPS + Math.floor((now - opened) / STEP_MS);
      const last = Math.min(step, DAYS * DAY_STEPS - 1);
      const from = Math.min(have, last + 1);
      return {
        run,
        now,
        day: Math.floor(last / DAY_STEPS),
        step: last,
        phase: step > last ? 'done' : 'open',
        paused: false,
        test: false,
        from,
        prices: prices.map((p) => p.slice(from, last + 1)),
        history: from === 0 ? history : undefined,
        headlines: NEWS.map((h, id) => ({ ...h, id, step: (4 + id * 9) * DAY_STEPS })).filter((h) => h.step <= last),
        book: { cash: START_CASH - 5000, value: START_CASH, fees: 20, pos },
      };
    },
    order: no,
    pause: no,
    finish: async (run) => ({ status: 'finished', run, test: false, counts: false, entered: false, under13: false, me: null, results: { final: 0, ret: 0, fees: 0, trades: 0 } }),
  };
}

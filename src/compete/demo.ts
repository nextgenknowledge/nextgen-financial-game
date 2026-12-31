/**
 * A pretend market for the Coming soon page. The real trading screen plays behind the blur, so
 * visitors see what the contest looks like, but nothing here touches the server or a real run,
 * and none of the contest's own headlines or prices are in it.
 */
import { CARD_MS, DAY_MS, START_CASH, STEPS, STEP_MS, type Api, type Headline, type PublicAsset } from './api';

const NEWS: Omit<Headline, 'id' | 'step'>[] = [
  { text: 'Fuel prices are climbing this week', tag: 'world' },
  { text: 'Byte Burger opens ten new restaurants', tag: 'confirmed' },
  { text: 'A big games launch may be delayed', tag: 'rumor' },
  { text: 'Shoppers are spending more than expected', tag: 'world' },
  { text: 'Solaris Power signs a city contract', tag: 'confirmed' },
  { text: 'A bank merger could be on the way', tag: 'rumor' },
  { text: 'A storm is moving toward the port', tag: 'world' },
  { text: 'CloudKite Tech brings in new customers', tag: 'confirmed' },
];

/** One day of made-up prices that wander, with a few jumps. */
function wander(start: number): number[] {
  let p = start;
  let drift = 0;
  return Array.from({ length: STEPS }, () => {
    if (Math.random() < 0.05) drift = (Math.random() - 0.45) * 0.006;
    p *= 1 + drift + (Math.random() - 0.5) * 0.004;
    return p;
  });
}

/** Opens part way through Wednesday, so the chart, the news and the trades are already going. */
export function demoMarket(assets: PublicAsset[], still = false): Pick<Api, 'start' | 'tick' | 'order' | 'finish'> {
  const DAY = 2;
  const day = assets.map((a) => wander(a.kind === 'coin' ? 2 + Math.random() * 60 : 20 + Math.random() * 160));
  const opened = Date.now();
  const startedAt = opened - DAY * (CARD_MS + DAY_MS) - CARD_MS - 26_000;
  const pos = [1, 6].map((i) => ({ asset: assets[i].id, qty: 3000 / day[i][8], paid: 3000 }));
  const no = () => Promise.reject(new Error('Only a preview'));
  return {
    start: async () => ({ run: 'preview', startedAt, endsAt: startedAt, now: opened }),
    tick: async (run, _day, have) => {
      const now = still ? opened : Date.now();
      const into = now - startedAt - DAY * (CARD_MS + DAY_MS) - CARD_MS;
      const step = Math.min(STEPS - 1, Math.floor(into / STEP_MS));
      const from = Math.min(have, step + 1);
      return {
        run,
        now,
        startedAt,
        endsAt: startedAt,
        day: DAY,
        step,
        phase: into >= DAY_MS ? 'done' : 'open',
        test: false,
        from,
        prices: day.map((p) => p.slice(from, step + 1)),
        headlines: NEWS.map((h, id) => ({ ...h, id, step: 4 + id * 14 })).filter((h) => h.step <= step),
        book: { cash: START_CASH + 412 - 6000, value: START_CASH, fees: 64, pos },
      };
    },
    order: no,
    finish: async (run) => ({ status: 'finished', run, test: false, counts: false, entered: false, under13: false, me: null, results: { final: 0, ret: 0, fees: 0, trades: 0 } }),
  };
}

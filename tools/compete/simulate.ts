/**
 * Fairness test for the trading competition: 10 link readers, 10 direct traders, 90
 * who put everything in one asset and wait, and 90 random clickers, each with some tries; who finishes first? Run with
 *   npx tsx tools/compete/simulate.ts [tournaments] [tries] [randomTries]
 * (defaults 100 tournaments, 10 tries each). tests/compete/fairness.test.ts runs a small one.
 */
import { makeRun } from '../../functions/_lib/compete/market';
import { playRun, testRand, type Strategy } from './bots';

export interface SimReport {
  tournaments: number;
  wins: Record<Strategy, number>;
  median: Record<Strategy, number>;
  bestOfTries: Record<Strategy, number>;
  top: number;
  bigPerRun: number;
}

const GROUPS: [Strategy, number][] = [
  ['link', 10],
  ['direct', 10],
  ['hold', 90],
  ['random', 90],
];

const median = (xs: number[]) => {
  const a = [...xs].sort((x, y) => x - y);
  return a[Math.floor(a.length / 2)];
};

export function simulate(tournaments: number, tries: number, randomTries = tries, seed = 1): SimReport {
  const rand = testRand(seed);
  const wins: Record<Strategy, number> = { link: 0, direct: 0, random: 0, hold: 0 };
  const all: Record<Strategy, number[]> = { link: [], direct: [], random: [], hold: [] };
  const bests: Record<Strategy, number[]> = { link: [], direct: [], random: [], hold: [] };
  const tops: number[] = [];
  let big = 0;
  let runs = 0;
  for (let t = 0; t < tournaments; t++) {
    let winner: Strategy = 'random';
    let top = -Infinity;
    for (const [strategy, count] of GROUPS)
      for (let p = 0; p < count; p++) {
        let best = -Infinity;
        const n = strategy === 'random' || strategy === 'hold' ? randomTries : tries;
        for (let k = 0; k < n; k++) {
          const market = makeRun(rand);
          runs++;
          big += market.events.reduce((x, e) => x + e.moves.filter((m) => m.big).length, 0);
          const r = playRun(market, strategy, rand);
          all[strategy].push(r);
          best = Math.max(best, r);
        }
        bests[strategy].push(best);
        if (best > top) {
          top = best;
          winner = strategy;
        }
      }
    wins[winner]++;
    tops.push(top);
  }
  const share = (n: number) => n / tournaments;
  return {
    tournaments,
    wins: { link: share(wins.link), direct: share(wins.direct), random: share(wins.random), hold: share(wins.hold) },
    median: { link: median(all.link), direct: median(all.direct), random: median(all.random), hold: median(all.hold) },
    bestOfTries: { link: median(bests.link), direct: median(bests.direct), random: median(bests.random), hold: median(bests.hold) },
    top: median(tops),
    bigPerRun: big / runs,
  };
}

const pct = (x: number) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`;

export function printReport(label: string, r: SimReport) {
  console.log(`\n${label} (${r.tournaments} tournaments)`);
  console.log(`  wins:   link ${pct(r.wins.link)}  direct ${pct(r.wins.direct)}  random ${pct(r.wins.random)}  hold ${pct(r.wins.hold)}`);
  console.log(`  typical run:  link ${pct(r.median.link)}  direct ${pct(r.median.direct)}  random ${pct(r.median.random)}  hold ${pct(r.median.hold)}`);
  console.log(`  best of tries: link ${pct(r.bestOfTries.link)}  direct ${pct(r.bestOfTries.direct)}  random ${pct(r.bestOfTries.random)}  hold ${pct(r.bestOfTries.hold)}`);
  console.log(`  top score ${pct(r.top)}, big jumps and crashes per run ${r.bigPerRun.toFixed(2)}`);
}

if (process.argv[1]?.endsWith('simulate.ts')) {
  // Each part can run on its own: simulate.ts 25 10 is one report of 25 tournaments with 10 tries
  const [t = '20', k = '10', rk = k, seed = '1'] = process.argv.slice(2);
  printReport(`${k} tries each (random and hold ${rk})`, simulate(+t, +k, +rk, +seed));
}

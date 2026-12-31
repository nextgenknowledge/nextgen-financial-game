/**
 * Fairness test for the trading competition: 10 link readers, 10 direct traders and 180
 * random clickers, each with some tries; who finishes first? Run with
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
  ['random', 180],
];

const median = (xs: number[]) => {
  const a = [...xs].sort((x, y) => x - y);
  return a[Math.floor(a.length / 2)];
};

export function simulate(tournaments: number, tries: number, randomTries = tries, seed = 1): SimReport {
  const rand = testRand(seed);
  const wins: Record<Strategy, number> = { link: 0, direct: 0, random: 0 };
  const all: Record<Strategy, number[]> = { link: [], direct: [], random: [] };
  const bests: Record<Strategy, number[]> = { link: [], direct: [], random: [] };
  const tops: number[] = [];
  let big = 0;
  let runs = 0;
  for (let t = 0; t < tournaments; t++) {
    let winner: Strategy = 'random';
    let top = -Infinity;
    for (const [strategy, count] of GROUPS)
      for (let p = 0; p < count; p++) {
        let best = -Infinity;
        const n = strategy === 'random' ? randomTries : tries;
        for (let k = 0; k < n; k++) {
          const market = makeRun(rand);
          runs++;
          big += market.days.reduce((s, d) => s + d.events.reduce((x, e) => x + e.moves.filter((m) => m.big).length, 0), 0);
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
    wins: { link: share(wins.link), direct: share(wins.direct), random: share(wins.random) },
    median: { link: median(all.link), direct: median(all.direct), random: median(all.random) },
    bestOfTries: { link: median(bests.link), direct: median(bests.direct), random: median(bests.random) },
    top: median(tops),
    bigPerRun: big / runs,
  };
}

const pct = (x: number) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`;

export function printReport(label: string, r: SimReport) {
  console.log(`\n${label} (${r.tournaments} tournaments)`);
  console.log(`  wins:   link ${pct(r.wins.link)}  direct ${pct(r.wins.direct)}  random ${pct(r.wins.random)}`);
  console.log(`  typical run:  link ${pct(r.median.link)}  direct ${pct(r.median.direct)}  random ${pct(r.median.random)}`);
  console.log(`  best of tries: link ${pct(r.bestOfTries.link)}  direct ${pct(r.bestOfTries.direct)}  random ${pct(r.bestOfTries.random)}`);
  console.log(`  top score ${pct(r.top)}, big jumps and crashes per run ${r.bigPerRun.toFixed(2)}`);
}

if (process.argv[1]?.endsWith('simulate.ts')) {
  const [t = '100', k = '10', rk] = process.argv.slice(2);
  printReport('1 try each', simulate(+t, 1));
  printReport(`${k} tries each`, simulate(+t, +k));
  printReport('news readers 5, random clickers 50', simulate(+t, 5, +(rk ?? 50)));
}

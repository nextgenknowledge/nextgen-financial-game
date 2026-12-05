import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { QUARTERS, calm, client, fundScore, missedCall, newFunds, quarter, sellForThem, setMix, takeaway, worstClient, type FundKind } from '@/game/sims/fundManager';

function play(seed: number, o: { mix: Record<string, number>; funds: FundKind; onCall: 'calm' | 'sell' | 'miss' }) {
  const rng = makeRng(seed);
  const s = newFunds(rng);
  s.funds = o.funds;
  for (const c of s.clients) setMix(s, c.def.id, o.mix[c.def.id]);
  while (s.q < QUARTERS) {
    quarter(s, rng);
    if (s.call) o.onCall === 'calm' ? calm(s) : o.onCall === 'sell' ? sellForThem(s) : missedCall(s);
    // a sensible manager puts panic-sold money back to work
    if (o.onCall === 'calm') for (const c of s.clients) if (c.inCash && !c.left) setMix(s, c.def.id, o.mix[c.def.id]);
  }
  return s;
}

const good = { ava: 0.9, okafor: 0.6, sam: 0.2 };
const bad = { ava: 0.2, okafor: 1, sam: 1 };

describe('Fund Manager', () => {
  it('a mix that fits each client and calm calls beats a mismatched, panicky one', () => {
    let g = 0, b = 0, act = 0;
    for (let seed = 1; seed < 80; seed++) {
      g += fundScore(play(seed, { mix: good, funds: 'index', onCall: 'calm' }));
      act += fundScore(play(seed, { mix: good, funds: 'active', onCall: 'calm' }));
      b += fundScore(play(seed, { mix: bad, funds: 'index', onCall: 'sell' }));
    }
    expect(g / 79).toBeGreaterThan(65);
    expect(g).toBeGreaterThan(act);
    expect(g).toBeGreaterThan(b + 79 * 15);
  });

  it('ignoring calls loses clients', () => {
    const s = play(5, { mix: bad, funds: 'index', onCall: 'miss' });
    expect(s.clients.some((c) => c.left || c.panicSold > 0)).toBe(true);
    expect(worstClient(s)?.why).toBeTruthy();
  });

  it('Sam gets the home money in a sensible mix in most worlds', () => {
    let ok = 0;
    for (let seed = 1; seed < 50; seed++) if (client(play(seed, { mix: good, funds: 'index', onCall: 'calm' }), 'sam').gotNeed) ok++;
    expect(ok).toBeGreaterThan(35);
    expect(takeaway(play(1, { mix: good, funds: 'active', onCall: 'calm' }))).toMatch(/\$\d/);
  });
});

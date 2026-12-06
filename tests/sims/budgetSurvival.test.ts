import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { DAYS, answerCard, autoSplit, budgetScore, drawCard, drop, endDay, finished, lossCause, newBudget, offerPerks, payBills, pickPerk, saved, takeaway, type BudgetState } from '@/game/sims/budgetSurvival';

function play(seed: number, how: 'plan' | 'yes' | 'miser') {
  const rng = makeRng(seed);
  const s: BudgetState = newBudget();
  while (!finished(s)) {
    if (s.toSplit > 0) {
      if (how === 'plan') autoSplit(s);
      else if (how === 'yes') while (drop(s, 'wants'));
      else { drop(s, 'needs', 14); while (drop(s, 'save')); }
      payBills(s);
    }
    const c = drawCard(s, rng);
    const yes = how === 'yes' ? true : how === 'miser' ? false : c.kind === 'free' || (c.kind === 'want' && s.jars.wants >= c.cost && s.mood < 75);
    answerCard(s, yes);
    const { weekEnd } = endDay(s);
    if (weekEnd && !finished(s)) {
      offerPerks(s, rng);
      pickPerk(s, s.perkOffer![0]);
    }
  }
  return s;
}

describe('Budget Survival', () => {
  it('a 50/30/20 plan with sensible choices survives the month', () => {
    let total = 0, broke = 0;
    for (let seed = 1; seed < 50; seed++) {
      const s = play(seed, 'plan');
      expect(s.day).toBe(DAYS + 1);
      total += budgetScore(s);
      if (saved(s) <= 0) broke++;
    }
    // A run of bad luck can still sink a good plan now and then
    expect(broke).toBeLessThan(5);
    expect(total / 49).toBeGreaterThan(65);
  });

  it('saying yes to everything, or to nothing, scores worse and names a cause', () => {
    const sum = { plan: 0, yes: 0, miser: 0 };
    for (let seed = 1; seed < 40; seed++) {
      sum.plan += budgetScore(play(seed, 'plan'));
      for (const how of ['yes', 'miser'] as const) {
        const s = play(seed, how);
        sum[how] += budgetScore(s);
        if (budgetScore(s) < 45) expect(lossCause(s)).toBeTruthy();
        expect(takeaway(s)).toMatch(/£\d/);
      }
    }
    expect(sum.plan).toBeGreaterThan(sum.yes + 39 * 15);
    expect(sum.plan).toBeGreaterThan(sum.miser + 39 * 10);
  });
});

import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { MONTHS, buy, climbScore, creditScore, newCredit, payStatement, purchase, takeaway, type Pay } from '@/game/sims/credit';

function play(seed: number, card: (amount: number, need: boolean) => 'card' | 'debit' | 'skip', pay: Pay) {
  const rng = makeRng(seed);
  const s = newCredit();
  let id = 0;
  while (s.month < MONTHS && !s.lost) {
    for (let k = 0; k < 3; k++) {
      const p = purchase(rng, id++);
      const how = card(p.amount, p.need);
      if (!buy(s, p, how) && how !== 'debit') buy(s, p, 'debit');
    }
    payStatement(s, pay);
  }
  return s;
}

describe('Score Climber', () => {
  it('using the card for needs and paying in full climbs high for $0 interest', () => {
    for (let seed = 1; seed < 40; seed++) {
      const s = play(seed, (_, need) => (need ? 'card' : 'skip'), 'full');
      expect(s.lost).toBeNull();
      expect(s.score).toBeGreaterThan(740);
      expect(s.interestPaid).toBe(0);
    }
  });

  it('paying the minimum costs interest and a lower score', () => {
    let full = 0;
    let min = 0;
    let interest = 0;
    for (let seed = 1; seed < 40; seed++) {
      full += play(seed, () => 'card', 'full').score;
      const m = play(seed, () => 'card', 'min');
      min += m.score;
      interest += m.interestPaid;
    }
    expect(min).toBeLessThan(full);
    expect(interest / 39).toBeGreaterThan(50);
  });

  it('skipping payments ends in collections with the cause named', () => {
    const s = play(2, () => 'card', 'late');
    expect(s.lost?.cause).toMatch(/collections/);
    expect(climbScore(s)).toBeLessThan(20);
  });

  it('a missed payment never raises the score, even in the first month', () => {
    for (let before = 0; before < 6; before++) {
      const s = newCredit();
      s.score = creditScore(s);
      for (let i = 0; i < before; i++) (buy(s, { id: i, icon: '', label: '', amount: 40, need: true }, 'card'), payStatement(s, 'full'));
      buy(s, { id: 9, icon: '', label: '', amount: 90, need: true }, 'card');
      const was = s.score;
      payStatement(s, 'late');
      expect(s.score).toBeLessThan(was - 25);
    }
  });

  it('takeaways always carry a real number', () => {
    for (const pay of ['full', 'min'] as Pay[]) for (let seed = 1; seed < 20; seed++) expect(takeaway(play(seed, () => 'card', pay))).toMatch(/\d/);
  });
});

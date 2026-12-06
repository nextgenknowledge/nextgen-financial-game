import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { CASES, accuse, detectiveScore, finished, flag, lossCause, makeCase, matchTo, newDetective, nextCase, receipt, receiptsDone, takeaway, unmatched, type DetectiveState } from '@/game/sims/ledgerDetective';

/** A sharp detective: flags receipts without a tax number or with a reused invoice number, then reasons about who did it. */
function solve(s: DetectiveState) {
  while (!receiptsDone(s)) {
    const r = receipt(s)!;
    const dup = s.c.receipts.filter((x) => x.invoice === r.invoice).length > 1;
    const fake = !r.taxId || (dup && s.c.receipts.find((x) => x.invoice === r.invoice && x.id !== r.id && x.vendor !== r.vendor && x.taxId) !== undefined && !s.c.lines.some((l) => l.payee === r.vendor && !/Consulting|Solutions|QuickPay|Advisory/.test(l.payee)));
    if (fake) flag(s);
    else {
      const l = s.c.lines.find((x) => x.payee === r.vendor && x.amount === r.amount && !Object.values(s.matched).includes(x.id))!;
      matchTo(s, l.id);
    }
  }
  const lost = unmatched(s);
  const forger = s.c.receipts.find((r) => s.flagged.includes(r.id))?.submittedBy;
  const approver = lost[0].approver;
  const away = s.c.suspects[approver].leave;
  const onLeave = away && lost.every((l) => l.day >= away[0] && l.day <= away[1]);
  accuse(s, onLeave && forger !== undefined ? forger : approver);
}

describe('Ledger Detective', () => {
  it('every case is solvable from the evidence', () => {
    for (let seed = 1; seed < 60; seed++) {
      const rng = makeRng(seed);
      const s = newDetective(rng);
      while (!finished(s)) {
        solve(s);
        if (!finished(s)) nextCase(s, rng);
      }
      expect(s.results.length).toBe(CASES);
      expect(s.results.every((r) => r.accusedRight)).toBe(true);
      expect(detectiveScore(s)).toBeGreaterThan(90);
    }
  });

  it('case 3 frames someone who was on leave, and forgeries are always detectable', () => {
    for (let seed = 1; seed < 40; seed++) {
      const c = makeCase(3, makeRng(seed));
      const theft = c.lines.filter((l) => l.theft);
      const framed = c.suspects[theft[0].approver];
      expect(framed.id).not.toBe(c.culprit);
      expect(theft.every((l) => framed.leave && l.day >= framed.leave[0] && l.day <= framed.leave[1])).toBe(true);
      for (const r of c.receipts.filter((x) => x.forged)) expect(!r.taxId || c.receipts.some((x) => x.id !== r.id && x.invoice === r.invoice)).toBe(true);
      for (const r of c.receipts.filter((x) => !x.forged)) expect(r.taxId).toBeTruthy();
    }
  });

  it('matching forgeries and guessing scores low with a named cause', () => {
    const rng = makeRng(7);
    const s = newDetective(rng);
    while (!finished(s)) {
      while (!receiptsDone(s)) {
        const r = receipt(s)!;
        const l = s.c.lines.find((x) => x.payee === r.vendor && x.amount === r.amount && !Object.values(s.matched).includes(x.id));
        if (l) matchTo(s, l.id);
        else flag(s);
      }
      accuse(s, (s.c.culprit + 1) % 4);
      if (!finished(s)) nextCase(s, rng);
    }
    expect(detectiveScore(s)).toBeLessThan(45);
    expect(lossCause(s)).toBeTruthy();
    expect(takeaway(s)).toMatch(/HK\$\d/);
  });
});

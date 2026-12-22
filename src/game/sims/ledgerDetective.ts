/**
 * Ledger Detective (Accounting Office): money is missing from a trading company. In each of three
 * cases you have the bank statement and a stack of receipts. Match each receipt to the payment it
 * explains, or flag it as a fake (real invoices carry a tax number and their own invoice number).
 * Payments left without a real receipt are the missing money; then accuse the culprit. Case 2 adds
 * forged receipts; in case 3 the thief signs with a colleague's initials while that colleague was
 * on leave. Pure model (tests/sims/ledgerDetective.test.ts); the screen is
 * src/activities/kinds/games/LedgerDetective.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const CASES = 3;
export const CASE_SECONDS = 60;

export interface Suspect {
  id: number;
  name: string;
  initials: string;
  role: string;
  /** Days of May on leave, inclusive. */
  leave: [number, number] | null;
}
export interface Line {
  id: number;
  day: number;
  payee: string;
  amount: number;
  approver: number;
  theft: boolean;
  /** Advanced: an honest supplier paid twice by mistake. */
  twice?: boolean;
  /** Advanced: two digits swapped when the payment was typed in. */
  slip?: number;
}
export interface Receipt {
  id: number;
  vendor: string;
  amount: number;
  day: number;
  invoice: string;
  taxId: string | null;
  submittedBy: number;
  /** The line it really belongs to (null for a forgery). */
  line: number | null;
  forged: boolean;
}
export interface Case {
  level: number;
  suspects: Suspect[];
  culprit: number;
  lines: Line[];
  receipts: Receipt[];
}

export interface DetectiveState {
  caseNo: number;
  c: Case;
  i: number;
  matched: Record<number, number>;
  flagged: number[];
  t: number;
  accused: number | null;
  /** Busy season (unlocked at Trade Finance Docks): forgeries from case 1, and thefts split under the sign-off limit. */
  busy: boolean;
  level?: Difficulty;
  total: number;
  results: { level: number; right: number; wrong: number; forgedAccepted: number; falseFlags: number; accusedRight: boolean; missing: number; culprit: string; accusedName: string | null }[];
}

const PEOPLE: [string, string, string][] = [
  ['Mei Chan', 'MC', 'Office manager'],
  ['Raj Patel', 'RP', 'Sales director'],
  ['Lucy Wong', 'LW', 'Junior accountant'],
  ['Tom Lee', 'TL', 'Warehouse lead'],
  ['Ana Silva', 'AS', 'Buyer'],
  ['Ken Ho', 'KH', 'IT manager'],
];
const VENDORS = ['Harbour Paper Co', 'Kowloon Freight', 'Peak Office Supplies', 'Star Ferry Catering', 'Jade Print Works', 'Lantau Cleaning', 'Victoria Couriers', 'Pearl Tech Repairs', 'Dragon Tea Traders', 'Mongkok Signs'];
const SHELLS = ['JK Consulting', 'Global Solutions Ltd', 'QuickPay Services', 'Prime Advisory'];

/** Payments at or above this need a manager's second signature. */
export const SIGN_OFF = 2000;

/** Swap two neighboring digits, the classic typing slip. The gap always divides by 9. */
export function transpose(amount: number): number {
  const whole = String(Math.floor(amount)), cents = Math.round((amount % 1) * 100) / 100;
  for (let k = 0; k < whole.length - 1; k++)
    if (whole[k] !== whole[k + 1] && !(k === 0 && whole[1] === '0')) return Math.round((Number(whole.slice(0, k) + whole[k + 1] + whole[k] + whole.slice(k + 2)) + cents) * 100) / 100;
  return amount;
}

export function makeCase(level: number, rng: Rng, busy = false, difficulty?: Difficulty): Case {
  const suspects: Suspect[] = rng.shuffle([...PEOPLE]).slice(0, 4).map(([name, initials, role], id) => ({ id, name, initials, role, leave: null }));
  const culprit = rng.int(0, 3);
  const framed = level === 3 ? (culprit + 1 + rng.int(0, 2)) % 4 : -1;
  if (framed >= 0) {
    const start = rng.int(6, 12);
    suspects[framed].leave = [start, start + 6];
  }
  // A red herring: someone else is on leave at another time in case 2
  if (level === 2) {
    const other = (culprit + 2) % 4;
    suspects[other].leave = [1, 4];
  }
  const vendors = rng.shuffle([...VENDORS]);
  const lines: Line[] = [];
  const honest = suspects.filter((s) => s.id !== culprit).map((s) => s.id);
  for (let k = 0; k < (difficulty === 'entry' ? 5 : 8); k++) {
    lines.push({ id: 0, day: rng.int(1, 28), payee: vendors[k], amount: Math.round(rng.range(180, 4800) * 100) / 100, approver: rng.pick(honest), theft: false });
  }
  if (difficulty === 'advanced' && level >= 2) {
    const [a, b] = lines;
    lines.push({ ...a, day: Math.min(28, a.day + rng.int(1, 4)), twice: true });
    b.slip = b.amount;
    b.amount = transpose(b.amount);
  }
  const shell = rng.pick(SHELLS);
  // In busy season the thief splits the money into payments just under the sign-off limit
  for (let k = 0; k < (busy ? 3 : 2); k++) {
    const day = framed >= 0 ? suspects[framed].leave![0] + rng.int(1, 5) : rng.int(1, 28);
    lines.push({ id: 0, day, payee: shell, amount: busy ? SIGN_OFF - rng.pick([5, 10, 20, 25, 40]) : rng.pick([2500, 3000, 4500, 5000]), approver: framed >= 0 ? framed : culprit, theft: true });
  }
  // Honest approvers on leave never approve during it
  for (const l of lines) {
    const a = suspects[l.approver];
    if (!l.theft && a.leave && l.day >= a.leave[0] && l.day <= a.leave[1]) l.day = a.leave[1] + 1 + (l.day % 5);
  }
  const ordered = rng.shuffle(lines).sort((a, b) => a.day - b.day);
  ordered.forEach((l, k) => (l.id = k));
  const receipts: Receipt[] = [];
  let inv = rng.int(1000, 8000);
  for (const l of ordered.filter((x) => !x.theft && !x.twice)) {
    receipts.push({ id: 0, vendor: l.payee, amount: l.slip ?? l.amount, day: l.day, invoice: `INV-${inv++ + rng.int(0, 40)}`, taxId: `TX${rng.int(100000, 999999)}`, submittedBy: rng.pick(honest), line: l.id, forged: false });
  }
  if (level >= 2 || busy) {
    for (const l of ordered.filter((x) => x.theft)) {
      // The forgery copies the payment exactly, but has no tax number or reuses an invoice number
      const copy = rng.pick(receipts.filter((r) => !r.forged));
      const noTax = rng.chance(0.5);
      receipts.push({ id: 0, vendor: l.payee, amount: l.amount, day: l.day, invoice: noTax ? `INV-${rng.int(9000, 9999)}` : copy.invoice, taxId: noTax ? null : `TX${rng.int(100000, 999999)}`, submittedBy: culprit, line: null, forged: true });
    }
  }
  const shuffled = rng.shuffle(receipts);
  shuffled.forEach((r, k) => (r.id = k));
  return { level, suspects, culprit, lines: ordered, receipts: shuffled };
}

export function newDetective(rng: Rng, opts: { busy?: boolean; level?: Difficulty } = {}): DetectiveState {
  return { level: opts.level, total: opts.level === 'entry' ? 2 : CASES, busy: !!opts.busy, caseNo: 1, c: makeCase(1, rng, !!opts.busy, opts.level), i: 0, matched: {}, flagged: [], t: 0, accused: null, results: [] };
}

export const receipt = (s: DetectiveState): Receipt | null => s.c.receipts[s.i] ?? null;
export const receiptsDone = (s: DetectiveState) => s.i >= s.c.receipts.length;

/** Does this genuine receipt explain that payment? A supplier paid twice has two lines that would do. */
const explains = (c: Case, r: Receipt, lineId: number) => {
  const l = c.lines.find((x) => x.id === lineId)!;
  return r.line === lineId || (!l.theft && l.payee === r.vendor && l.amount === r.amount);
};
export type MatchResult = 'ok' | 'wrong-line' | 'forged' | 'taken';
/** Match the current receipt to a bank line. Matching a forgery hides the theft. */
export function matchTo(s: DetectiveState, lineId: number): MatchResult {
  const r = receipt(s);
  if (!r) return 'wrong-line';
  if (Object.values(s.matched).includes(lineId)) return 'taken';
  const l = s.c.lines.find((x) => x.id === lineId)!;
  if (!r.forged && !explains(s.c, r, lineId)) return 'wrong-line';
  if (r.forged && (l.payee !== r.vendor || l.amount !== r.amount)) return 'wrong-line';
  s.matched[r.id] = lineId;
  s.i++;
  return r.forged ? 'forged' : 'ok';
}

export function flag(s: DetectiveState): boolean {
  const r = receipt(s);
  if (!r) return false;
  s.flagged.push(r.id);
  s.i++;
  return r.forged;
}

/** Bank lines with no receipt matched to them. */
export const unmatched = (s: DetectiveState) => s.c.lines.filter((l) => !Object.values(s.matched).includes(l.id));

export function accuse(s: DetectiveState, suspect: number) {
  const c = s.c;
  const r = Object.entries(s.matched);
  const forgedAccepted = r.filter(([rid]) => c.receipts[+rid].forged).length;
  const right = r.filter(([rid, lid]) => !c.receipts[+rid].forged && explains(c, c.receipts[+rid], lid)).length + s.flagged.filter((id) => c.receipts[id].forged).length;
  const falseFlags = s.flagged.filter((id) => !c.receipts[id].forged).length;
  const wrong = c.receipts.length - right;
  s.accused = suspect;
  s.results.push({
    level: c.level,
    right,
    wrong,
    forgedAccepted,
    falseFlags,
    accusedRight: suspect === c.culprit,
    missing: c.lines.filter((l) => l.theft).reduce((t, l) => t + l.amount, 0),
    culprit: c.suspects[c.culprit].name,
    accusedName: c.suspects[suspect]?.name ?? null,
  });
}

export function nextCase(s: DetectiveState, rng: Rng) {
  s.caseNo++;
  s.c = makeCase(s.caseNo, rng, s.busy, s.level);
  s.i = 0;
  s.matched = {};
  s.flagged = [];
  s.t = 0;
  s.accused = null;
}

/** Out of time: unprocessed receipts count as wrong and you must accuse now. */
export function timeUp(s: DetectiveState) {
  s.i = s.c.receipts.length;
}

export const finished = (s: DetectiveState) => s.results.length >= s.total;

export function detectiveScore(s: DetectiveState): number {
  if (!s.results.length) return 0;
  const per = s.results.map((r) => 0.55 * (r.accusedRight ? 1 : 0) + 0.45 * (r.right / (r.right + r.wrong)));
  return Math.round((per.reduce((a, b) => a + b, 0) / s.total) * 100);
}

const hk = (v: number) => `HK$${Math.round(v).toLocaleString('en-US')}`;

export function lossCause(s: DetectiveState): string | undefined {
  if (detectiveScore(s) >= 45) return undefined;
  const wrongAcc = s.results.filter((r) => !r.accusedRight);
  const forged = s.results.reduce((t, r) => t + r.forgedAccepted, 0);
  if (forged) return `You accepted ${forged} forged receipt${forged > 1 ? 's' : ''}, which made stolen payments look explained. Real invoices have a tax number and an invoice number of their own.`;
  if (wrongAcc.length) return `You accused the wrong person in ${wrongAcc.length} case${wrongAcc.length > 1 ? 's' : ''}. ${wrongAcc[0].culprit} was the thief: follow who approved the unexplained payments, who submitted the fakes, and who was really in the office.`;
  return `Too many receipts went unmatched or were flagged by mistake. Every bank payment needs a real receipt behind it.`;
}

export function takeaway(s: DetectiveState): string {
  const missing = s.results.reduce((t, r) => t + r.missing, 0);
  if (s.busy) return `${hk(missing)} went missing in payments of just under ${hk(SIGN_OFF)}, the amount that needs a second signature. Splitting a payment to slip under an approval limit is a classic fraud, so auditors look for clusters of amounts sitting just below it.`;
  return `${hk(missing)} went missing across ${s.total} cases, every bit of it in payments with no real receipt behind them, made to vague names and in round amounts. Checking each bank line against a genuine receipt (a reconciliation) is how accountants catch it.`;
}

'use client';
/**
 * Ledger Detective (Accounting Office): match each receipt to the bank payment it explains or flag
 * it as a fake, then accuse whoever is behind the unexplained payments. Three cases, each on a
 * clock. Model: src/game/sims/ledgerDetective.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { activeUnlocks } from './career';
import { CASE_SECONDS as CASE_FULL, accuse, detectiveScore, finished, flag, lossCause, matchTo, newDetective, nextCase, receipt, receiptsDone, takeaway, timeUp, unmatched, type DetectiveState } from '@/game/sims/ledgerDetective';
import { Debrief, Meters, Progress, book, guard, isEntry, useGameClock, useMoney, useNow, useRuns, News, type Note, type MeterSpec } from './kit';

export default function LedgerDetective(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Office key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const hk = (v: number) => `HK$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const TITLES = ['The Missing Payments', 'The Paper Trail', 'The Perfect Alibi'];

function Office({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<DetectiveState>(null as unknown as DetectiveState);
  const easy = isEntry();
  useMoney('HK$');
  if (!s.current) s.current = newDetective(rng, { busy: activeUnlocks('ledger-detective').length > 0, level: easy ? 'entry' : 'advanced' });
  const CASES = s.current.total;
  const CASE_SECONDS = easy ? 100 : CASE_FULL + 15;
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<Note | null>({ text: easy ? 'Money is missing! Look at the receipt, then tap the payment with the same name and amount. The payments left over are the stolen ones.' : 'Money is missing. Match each receipt to the payment it explains, or flag it as a fake. Real invoices have a tax number and an invoice number of their own.', tone: 'info' });
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const score = detectiveScore(v);
    onEnd({
      score,
      won: score >= 45,
      icon: score >= 70 ? '🏆' : score >= 45 ? '🔍' : '💸',
      title: `${v.results.filter((r) => r.accusedRight).length} of ${CASES} cases solved`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      extra: (
        <div className="sd-bill">
          {v.results.map((r, k) => (
            <span key={k} style={{ display: 'contents' }}>
              <span>
                Case {k + 1}: {r.right} of {r.right + r.wrong} receipts right
              </span>
              <b className={r.accusedRight ? undefined : 'bad'}>{r.accusedRight ? `Caught ${r.culprit}` : `It was ${r.culprit}`}</b>
            </span>
          ))}
        </div>
      ),
      summary: `${v.results.filter((r) => r.accusedRight).length} of ${CASES} culprits caught.`,
    });
  };

  useGameClock((dt) => {
    const v = s.current;
    if (over.current || v.accused !== null) return;
    v.t += dt;
    if (v.t >= CASE_SECONDS && !receiptsDone(v)) {
      timeUp(v);
      playSfx('wrong');
      setNote({ stamp: 'Out of time', text: 'The boss wants a name now. Look at who approved the red payments.', tone: 'bad' });
      refresh();
    } else if (Math.floor((v.t - dt) * 2) !== Math.floor(v.t * 2)) refresh();
  }, true);

  const pickLine = (id: number) => {
    const v = s.current;
    if (receiptsDone(v)) return;
    const q = receipt(v)!;
    const l = v.c.lines.find((x) => x.id === id)!;
    const copied = v.c.receipts.slice(0, v.i).some((x) => x.invoice === q.invoice);
    guard(q.forged && l.payee === q.vendor && { title: 'Check this receipt again', text: !q.taxId ? 'It has no tax number. Every real invoice has one, so this one looks made up.' : copied ? 'You have already seen that invoice number on another receipt. Real ones are never used twice.' : `${q.vendor} is a vague name for a round amount. Another receipt in the pile has the same invoice number.` }, () => pair(id));
  };
  const pair = (id: number) => {
    const v = s.current;
    if (receiptsDone(v)) return;
    const l = v.c.lines.find((x) => x.id === id)!;
    const shown = receipt(v)!;
    const r = matchTo(v, id);
    if (r === 'taken') return setNote({ text: 'That payment already has a receipt.', tone: 'bad' });
    if (r === 'wrong-line') {
      playSfx('wrong');
      setNote({ stamp: 'No match', text: l.payee !== shown.vendor ? `The receipt is from ${shown.vendor}, and that payment went to ${l.payee}.` : 'The name is right, but the amount is different.', tone: 'bad' });
      return;
    }
    playSfx('coin');
    setNote(l.slip && r === 'ok' ? { stamp: 'Typing slip', text: `The receipt says ${hk(l.slip)} and the bank paid ${hk(l.amount)}. The gap, ${hk(Math.abs(l.slip - l.amount))}, divides by 9: two digits were swapped. A mistake, not a theft.`, tone: 'info' } : easy ? { stamp: 'Match', text: `${l.payee}: this payment has a real receipt.`, tone: 'good' } : null);
    if (receiptsDone(v)) setNote({ text: 'All receipts checked. The red payments have no real receipt behind them. Who is responsible?', tone: 'info' });
    refresh();
  };

  const doFlag = () => {
    const q = receipt(s.current);
    guard(q && !q.forged && { title: 'This one looks real', text: `It has a tax number, and ${q.vendor} is in the bank statement for the same amount.` }, setAside);
  };
  const setAside = () => {
    const v = s.current;
    if (receiptsDone(v)) return;
    flag(v);
    playSfx('pop');
    setNote(receiptsDone(v) ? { text: 'All receipts checked. The red payments have no real receipt behind them. Who is responsible?', tone: 'info' } : { stamp: 'Flagged', text: easy ? 'Good eye. That receipt was made up.' : 'Set aside as a fake.', tone: 'info' });
    refresh();
  };

  const doAccuse = (id: number) => {
    const v = s.current;
    if (!receiptsDone(v) || v.accused !== null) return;
    const red = v.c.lines.find((l) => l.theft)!;
    guard(id !== v.c.culprit && { title: 'Look at the red payments', text: `They say "ok: ${v.c.suspects[red.approver].initials}". That is who approved them, and it is not ${v.c.suspects[id].name}.` }, () => charge(id));
  };
  const charge = (id: number) => {
    const v = s.current;
    if (!receiptsDone(v) || v.accused !== null) return;
    accuse(v, id);
    const r = v.results[v.results.length - 1];
    book(`Case ${v.caseNo}`, r.accusedRight ? r.missing : -r.missing, r.accusedRight ? 'Money recovered' : 'Gone for good');
    const twice = v.c.lines.find((l) => l.twice);
    const more = `${r.forgedAccepted ? ` You let ${r.forgedAccepted} fake receipt${r.forgedAccepted > 1 ? 's' : ''} through.` : ''}${twice ? ` ${twice.payee} was simply paid twice, and sends the extra back.` : ''}`;
    if (finished(v)) return finishRun();
    setNote(r.accusedRight ? { stamp: 'Case solved', text: `${r.culprit} confessed, and the company gets its money back.${more} Next case!`, tone: 'good' } : { stamp: 'Wrong person', text: `It was ${r.culprit}, who got away with the money.${more} Next case!`, tone: 'bad' });
    nextCase(v, rng);
    refresh();
  };

  useNow(() => {
    const c = s.current;
    const q = receipt(c);
    if (!q || receiptsDone(c)) return `Find the initials after "ok" on the red payments, then tap the person with those initials.`;
    if (q.forged) return `Look closely at the invoice number and the tax number. Something is wrong, so flag it as fake.`;
    return `Tap the payment to ${q.vendor} for ${hk(q.amount)}.`;
  });

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const v = s.current;
      const k = e.key.toLowerCase();
      if (!receiptsDone(v) && k === 'f') doFlag();
      else if (receiptsDone(v) && ['1', '2', '3', '4'].includes(k)) doAccuse(Number(k) - 1);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  const v = s.current;
  const c = v.c;
  const r = receipt(v);
  const done = receiptsDone(v);
  const open = new Set(done ? unmatched(v).map((l) => l.id) : []);
  const matchedLines = new Set(Object.values(v.matched));
  const seen = c.receipts.slice(0, v.i).map((x) => x.invoice);
  const meters: MeterSpec[] = [
    { label: 'Case', icon: '🔍', value: v.caseNo, fill: v.caseNo / CASES, text: `${v.caseNo} of ${CASES}` },
    { label: 'Receipts', icon: '🧾', value: v.i, fill: v.i / c.receipts.length, text: `${v.i} of ${c.receipts.length}` },
    { label: 'Solved', icon: '⭐', value: v.results.filter((x) => x.accusedRight).length, fill: v.results.filter((x) => x.accusedRight).length / CASES, text: `${v.results.filter((x) => x.accusedRight).length}` },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={Math.min(1, v.t / CASE_SECONDS)} label={`Case ${v.caseNo}: ${TITLES[v.caseNo - 1]}${done ? ' · accuse someone' : ` · ${Math.max(0, Math.ceil(CASE_SECONDS - v.t))}s`}`} />
      {v.busy && v.caseNo === 1 && v.i === 0 && <div className="bk-news info">Busy season: payments of HK$2,000 or more need a second signature from a manager.</div>}
      <News note={note} />
      <div className="ld-desk">
        <div className="ld-bank">
          <b className="small">Bank statement, May</b>
          {c.lines.map((l) => (
            <button key={l.id} type="button" className={cls('ld-line', matchedLines.has(l.id) && 'ok', open.has(l.id) && 'bad')} onClick={() => pickLine(l.id)} disabled={done || matchedLines.has(l.id)}>
              <span>{l.day} May</span>
              <span className="ld-payee">{l.payee}</span>
              <b>{hk(l.amount)}</b>
              <span className="tiny">ok: {c.suspects[l.approver].initials}</span>
            </button>
          ))}
        </div>
        <div className="ld-side">
          {r && !done ? (
            <div className="ld-receipt">
              <span className="tiny muted">Receipt {v.i + 1} of {c.receipts.length}</span>
              <b>{r.vendor}</b>
              <span className="ld-amt">{hk(r.amount)}</span>
              <span className="small">{r.day} May</span>
              <span className={cls('small', easy && seen.includes(r.invoice) && 'sk-warn')}>Invoice {r.invoice}</span>
              <span className={cls('small', easy && !r.taxId && 'sk-warn')}>Tax no. {r.taxId ?? '(none)'}</span>
              <span className="tiny muted">Handed in by {c.suspects[r.submittedBy].name}</span>
              <button type="button" className="btn small" onClick={doFlag}>
                Flag as fake (F)
              </button>
            </div>
          ) : (
            <div className="ld-suspects">
              <b className="small">Accuse (1 to 4)</b>
              {c.suspects.map((p, k) => (
                <button key={p.id} type="button" className="bk-app ld-suspect" onClick={() => doAccuse(p.id)}>
                  <b>
                    {p.name} ({p.initials}) ({k + 1})
                  </b>
                  <span className="tiny">{p.role}</span>
                  {p.leave && (
                    <span className="tiny ld-leave">
                      On leave {p.leave[0]} to {p.leave[1]} May
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
          {v.flagged.length > 0 && (
            <span className="tiny muted">
              Flagged: {v.flagged.map((id) => `${c.receipts[id].vendor} (by ${c.suspects[c.receipts[id].submittedBy].initials})`).join(', ')}
            </span>
          )}
        </div>
      </div>
    </>
  );
}

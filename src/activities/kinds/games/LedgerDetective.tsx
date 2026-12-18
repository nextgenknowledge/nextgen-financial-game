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
import { CASES, CASE_SECONDS, accuse, detectiveScore, finished, flag, lossCause, matchTo, newDetective, nextCase, receipt, receiptsDone, takeaway, timeUp, unmatched, type DetectiveState } from '@/game/sims/ledgerDetective';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

export default function LedgerDetective(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Office key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const hk = (v: number) => `HK$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const TITLES = ['The Missing Payments', 'The Paper Trail', 'The Perfect Alibi'];

function Office({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<DetectiveState>(newDetective(rng, { busy: activeUnlocks('ledger-detective').length > 0 }));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>({ text: 'Money is missing. Click the bank payment that each receipt explains, or flag the receipt as a fake. Real invoices have a tax number and an invoice number of their own.', tone: 'info' });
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
      setNote({ text: 'Out of time! The boss wants a name now.', tone: 'bad' });
      refresh();
    } else if (Math.floor((v.t - dt) * 2) !== Math.floor(v.t * 2)) refresh();
  }, true);

  const pickLine = (id: number) => {
    const v = s.current;
    if (receiptsDone(v)) return;
    const r = matchTo(v, id);
    if (r === 'taken') return setNote({ text: 'That payment already has a receipt.', tone: 'bad' });
    if (r === 'wrong-line') {
      playSfx('wrong');
      setNote({ text: "That receipt doesn't match that payment: check the name and the amount.", tone: 'bad' });
      return;
    }
    playSfx('coin');
    setNote(null);
    if (receiptsDone(v)) setNote({ text: 'All receipts checked. The red payments have no real receipt behind them. Who is responsible?', tone: 'info' });
    refresh();
  };

  const doFlag = () => {
    const v = s.current;
    if (receiptsDone(v)) return;
    flag(v);
    playSfx('pop');
    setNote(receiptsDone(v) ? { text: 'All receipts checked. The red payments have no real receipt behind them. Who is responsible?', tone: 'info' } : { text: 'Flagged and set aside.', tone: 'info' });
    refresh();
  };

  const doAccuse = (id: number) => {
    const v = s.current;
    if (!receiptsDone(v) || v.accused !== null) return;
    accuse(v, id);
    const r = v.results[v.results.length - 1];
    playSfx(r.accusedRight ? 'cash' : 'wrong');
    if (finished(v)) return finishRun();
    setNote(r.accusedRight ? { text: `Case closed: ${r.culprit} confessed. On to the next case…`, tone: 'good' } : { text: `Wrong person! It was ${r.culprit}. On to the next case…`, tone: 'bad' });
    nextCase(v, rng);
    refresh();
  };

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
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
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
              <span className={cls('small', seen.includes(r.invoice) && 'sk-warn')}>Invoice {r.invoice}</span>
              <span className={cls('small', !r.taxId && 'sk-warn')}>Tax no. {r.taxId ?? '(none)'}</span>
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

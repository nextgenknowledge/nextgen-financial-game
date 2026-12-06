'use client';
/**
 * Fund Manager (Brokerage): set three clients' mixes and your fund family, then ten years run by a
 * quarter every few seconds. When a client phones in a panic, calm them or sell for them, and
 * rebalance whenever you like. Model: src/game/sims/fundManager.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { CALL_SECONDS, FEES, QUARTERS, QUARTER_SECONDS, calm, client, clientScore, fundScore, missedCall, newFunds, quarter, sellForThem, setMix, takeaway, worstClient, type ClientState, type FundState } from '@/game/sims/fundManager';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

const usd = (v: number) => `${v < 0 ? '-' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;

export default function FundManager(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Fund key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

function Mix({ c, onSet, disabled }: { c: ClientState; onSet: (v: number) => void; disabled?: boolean }) {
  return (
    <div className="fm-mix">
      <button type="button" className="btn small" disabled={disabled || c.stocks <= 0} onClick={() => onSet(c.stocks - 0.1)} aria-label="Less in stocks">
        −
      </button>
      <span className="fm-bar" aria-hidden="true">
        <span style={{ width: `${c.stocks * 100}%` }} />
      </span>
      <button type="button" className="btn small" disabled={disabled || c.stocks >= 1} onClick={() => onSet(c.stocks + 0.1)} aria-label="More in stocks">
        +
      </button>
      <span className="tiny fm-mix-text">
        {Math.round(c.stocks * 100)}% stocks / {Math.round((1 - c.stocks) * 100)}% bonds
      </span>
    </div>
  );
}

function Fund({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<FundState>(newFunds(rng));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [phase, setPhase] = useState<'setup' | 'run'>('setup');
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>(null);
  const qT = useRef(0);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const sc = fundScore(v);
    const worst = worstClient(v);
    onEnd({
      score: sc,
      won: sc >= 45,
      icon: sc >= 80 ? '🏆' : sc >= 45 ? '📊' : '📉',
      title: `Ten years done · ${v.clients.filter((c) => !c.left).length} of 3 clients still with you`,
      cause: worst?.why,
      takeaway: takeaway(v),
      summary: v.clients.map((c) => `${c.def.name} ${clientScore(v, c)}`).join(', '),
    });
  };

  useGameClock((dt) => {
    const v = s.current;
    if (over.current || phase !== 'run') return;
    if (v.call) {
      v.call.left -= dt;
      if (v.call.left <= 0) {
        const name = client(v, v.call.client).def.name;
        missedCall(v);
        playSfx('wrong');
        setNote({ text: `Nobody answered. ${name} sold everything at the bottom, and trusts you less.`, tone: 'bad' });
      }
      refresh();
      return;
    }
    qT.current += dt;
    if (qT.current >= QUARTER_SECONDS) {
      qT.current = 0;
      const r = quarter(v, rng);
      if (r.withdrawals.length) setNote({ text: r.withdrawals.join(' '), tone: r.withdrawals[0].includes('Goal met') ? 'good' : 'bad' });
      else if (r.news) setNote({ text: r.news, tone: r.news.includes('recovery') ? 'good' : 'bad' });
      if (r.caller) playSfx('pop');
      if (v.q >= QUARTERS) return finishRun();
    }
    refresh();
  }, phase === 'run');

  const mix = (id: Parameters<typeof setMix>[1], val: number) => {
    setMix(s.current, id, val);
    playSfx('click');
    refresh();
  };
  const answer = (how: 'calm' | 'sell') => {
    const v = s.current;
    if (!v.call) return;
    const c = client(v, v.call.client);
    if (how === 'calm') {
      const ok = calm(v);
      playSfx(ok ? 'coin' : 'wrong');
      setNote(ok ? { text: `${c.def.name} agrees to stay invested.${c.stocks > c.def.comfort ? ' But they still feel their mix is too risky for them.' : ''}`, tone: 'good' } : { text: `${c.def.name} has had enough and moves their money elsewhere.`, tone: 'bad' });
    } else {
      sellForThem(v);
      playSfx('wrong');
      setNote({ text: `Sold ${c.def.name}'s investments to cash. The loss is locked in; use + to put it back to work.`, tone: 'bad' });
    }
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (!s.current.call) return;
      if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'c') answer('calm');
      else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 's') answer('sell');
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  const v = s.current;
  if (phase === 'setup')
    return (
      <div className="col" style={{ gap: 10 }}>
        <b className="gk-db-title">Three new clients. Set each one's mix, then run ten years.</b>
        <div className="fm-clients">
          {v.clients.map((c) => (
            <div key={c.def.id} className="bk-app fm-client">
              <b>
                <span aria-hidden="true">{c.def.icon}</span> {c.def.name} <span className="tiny muted">{c.def.who}</span>
              </b>
              <span className="small">{c.def.goal}</span>
              <span className="tiny">
                Investing {usd(c.def.start)} · Nerves: <b>{c.def.nerveText}</b>
              </span>
              <Mix c={c} onSet={(x) => mix(c.def.id, x)} />
            </div>
          ))}
        </div>
        <div className="bk-app">
          <b className="small">Which funds will you use for the stock part?</b>
          <div className="lf-choices">
            <button type="button" className={cls('lf-choice', v.funds === 'index' ? 'right' : 'left')} onClick={() => ((v.funds = 'index'), refresh())}>
              Index funds ({(FEES.index * 100).toFixed(1)}% a year)
            </button>
            <button type="button" className={cls('lf-choice', v.funds === 'active' ? 'right' : 'left')} onClick={() => ((v.funds = 'active'), refresh())}>
              Star-manager active funds ({(FEES.active * 100).toFixed(1)}% a year)
            </button>
          </div>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn gold big" onClick={() => (playSfx('coin'), setPhase('run'))}>
              Start the ten years
            </button>
          </div>
        </div>
      </div>
    );

  const total = v.clients.reduce((t, c) => t + (c.left ? 0 : c.value), 0);
  const start = v.clients.reduce((t, c) => t + c.def.start, 0);
  const meters: MeterSpec[] = [
    { label: 'Money you manage', icon: '💼', value: total, fill: total / (start * 1.6), text: usd(total), tone: total < start ? 'bad' : 'good' },
    { label: 'Stock market', icon: '📈', value: v.stockIndex, fill: v.stockIndex / 2, text: `${v.stockIndex >= 1 ? '+' : ''}${Math.round((v.stockIndex - 1) * 100)}%`, tone: v.stockIndex < 1 ? 'bad' : 'good' },
    { label: 'Prices (inflation)', icon: '🛒', value: v.inflation, fill: v.inflation / 1.6, text: `+${Math.round((v.inflation - 1) * 100)}%` },
    { label: 'Clients', icon: '🤝', value: 0, fill: v.clients.filter((c) => !c.left).length / 3, text: `${v.clients.filter((c) => !c.left).length}/3` },
  ];
  const caller = v.call ? client(v, v.call.client) : null;
  return (
    <>
      <Meters items={meters} />
      <Progress value={v.q / QUARTERS} label={`Year ${Math.min(10, Math.floor(v.q / 4) + 1)}, quarter ${(v.q % 4) + 1}`} />
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
      {caller && v.call && (
        <div className="bk-app fm-call" role="alertdialog">
          <b>
            <span aria-hidden="true">📱</span> {caller.def.name} is on the phone
          </b>
          <span>"I'm down {Math.round(v.call.drop * 100)}% from my high! Should I sell everything?"</span>
          <span className="gk-meter-bar">
            <span style={{ width: `${(v.call.left / CALL_SECONDS) * 100}%` }} />
          </span>
          <div className="lf-choices">
            <button type="button" className="lf-choice right" onClick={() => answer('calm')}>
              Calm them: stick to the plan
            </button>
            <button type="button" className="lf-choice left" onClick={() => answer('sell')}>
              Sell everything to cash
            </button>
          </div>
        </div>
      )}
      <div className="fm-clients">
        {v.clients.map((c) => {
          const ch = c.value / c.def.start - 1;
          return (
            <div key={c.def.id} className={cls('bk-app fm-client', c.left && 'gone', caller === c && 'ringing')}>
              <span className="row between">
                <b>
                  <span aria-hidden="true">{c.def.icon}</span> {c.def.name}
                </b>
                <span className="tiny" aria-label={`Trust ${c.trust} of 3`}>
                  {'●'.repeat(Math.max(0, c.trust))}
                  <span className="muted">{'●'.repeat(Math.max(0, 3 - c.trust))}</span>
                </span>
              </span>
              <span className="tiny muted">{c.def.goal}</span>
              <b className="fm-val">{c.left ? 'Left you' : usd(c.value)}</b>
              <span className={cls('tiny', ch < 0 ? 'bad' : 'good')}>
                {c.def.need && c.gotNeed ? 'Home bought!' : `${ch >= 0 ? '+' : ''}${Math.round(ch * 100)}% since the start`}
                {c.inCash && !c.left ? ' · sitting in cash' : ''}
              </span>
              <Mix c={c} onSet={(x) => mix(c.def.id, x)} disabled={c.left} />
            </div>
          );
        })}
      </div>
    </>
  );
}

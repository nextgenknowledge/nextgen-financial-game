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
import { FEES, QUARTERS, QUARTER_SECONDS, calm, client, clientScore, fitLight, fundScore, missedCall, newFunds, quarter, sellForThem, setMix, takeaway, worstClient, type ClientState, type FundState } from '@/game/sims/fundManager';
import { Debrief, Light, Meters, News, Progress, call, flash, guard, isEntry, useGameClock, useNow, useRuns, type MeterSpec, type Note } from './kit';
import { celebrate } from '../../world/feedback';

const usd = (v: number) => `${v < 0 ? '-' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;

export default function FundManager(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Fund key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const EASY_MIXES: [string, number][] = [['Safe', 0.2], ['Middle', 0.5], ['Bold', 0.9]];
const FIT_TEXT = { good: 'Suits them', warn: 'Not quite right', bad: 'Wrong for them' };
/** The three answers to "how much in stocks?" that Entry offers. */
function EasyMix({ c, onSet, disabled }: { c: ClientState; onSet: (v: number) => void; disabled?: boolean }) {
  return (
    <div className="col" style={{ gap: 4 }}>
      <div className="row" style={{ gap: 4 }}>
        {EASY_MIXES.map(([name, v]) => (
          <button key={name} type="button" className={cls('btn small grow', Math.abs(c.stocks - v) < 0.01 && !c.inCash && 'gold')} disabled={disabled} onClick={() => onSet(v)}>
            {name}
          </button>
        ))}
      </div>
      {!disabled && <Light tone={fitLight(c.def.id, c.stocks)} text={FIT_TEXT[fitLight(c.def.id, c.stocks)]} />}
    </div>
  );
}

function Mix({ c, onSet, disabled }: { c: ClientState; onSet: (v: number) => void; disabled?: boolean }) {
  if (isEntry()) return <EasyMix c={c} onSet={onSet} disabled={disabled} />;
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
  const s = useRef<FundState>(null as unknown as FundState);
  const easy = isEntry();
  if (!s.current) {
    s.current = newFunds(rng, easy ? 'entry' : 'advanced');
    if (easy) for (const c of s.current.clients) c.stocks = 0.5;
  }
  const COUNT = s.current.clients.length;
  /** Phone calls still playing out: what the choice was worth two years later. */
  const watching = useRef<{ id: ClientState['def']['id']; sold: boolean; q: number; value: number; units: number; stocks: number; index: number }[]>([]);
  const weigh = (all = false) => {
    const v = s.current;
    watching.current = watching.current.filter((w) => {
      if (!all && v.q - w.q < 8) return true;
      const c = client(v, w.id);
      const real = w.value * (c.units / w.units - 1);
      if (!w.sold) call(`Calming ${c.def.name}`, real);
      else call(`Selling for ${c.def.name}`, real - w.value * w.stocks * (v.stockIndex / w.index - 1));
      return false;
    });
  };
  const watch = (c: ClientState, sold: boolean) => watching.current.push({ id: c.def.id, sold, q: s.current.q, value: c.value, units: c.units, stocks: c.stocks, index: s.current.stockIndex });
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [phase, setPhase] = useState<'setup' | 'run'>('setup');
  const [note, setNote] = useState<Note | null>(null);
  const qT = useRef(0);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    weigh(true);
    const v = s.current;
    call('Fund fees', -v.clients.reduce((a, c) => a + c.feesPaid, 0));
    const sc = fundScore(v);
    const worst = worstClient(v);
    onEnd({
      score: sc,
      won: sc >= 45,
      icon: sc >= 80 ? '🏆' : sc >= 45 ? '📊' : '📉',
      title: `Ten years done · ${v.clients.filter((c) => !c.left).length} of ${COUNT} clients still with you`,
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
        const c = client(v, v.call.client);
        const name = c.def.name;
        watch(c, true);
        missedCall(v);
        playSfx('alarm');
        setNote({ stamp: 'Missed call', text: `Nobody answered. ${name} sold everything at the bottom, and trusts you less.`, tone: 'bad' });
      }
      refresh();
      return;
    }
    qT.current += dt;
    if (qT.current >= QUARTER_SECONDS) {
      qT.current = 0;
      const before = v.clients.reduce((a, c) => a + (c.left ? 0 : c.value), 0);
      const need = v.clients.find((c) => c.def.need && !c.left && v.q + 1 === c.def.need[0]);
      const r = quarter(v, rng);
      weigh();
      const moved = v.clients.reduce((a, c) => a + (c.left ? 0 : c.value), 0) - before;
      // Big quarters only: ten years of small ones would never stop
      if (!r.withdrawals.length && (r.news || Math.abs(moved) > before * 0.05)) flash(moved, 'Across your clients', !(r.news && moved < 0));
      if (need?.gotNeed) celebrate();
      if (r.withdrawals.length) setNote({ stamp: r.withdrawals[0].includes('Goal met') ? 'Goal met' : 'Money needed', text: r.withdrawals.join(' '), tone: r.withdrawals[0].includes('Goal met') ? 'good' : 'bad' });
      else if (r.news) setNote({ stamp: r.news.includes('Crash') ? 'Crash' : r.news.includes('Inflation') ? 'Inflation' : r.news.includes('recovery') ? 'Recovery' : 'Still falling', rows: [{ label: 'You manage', from: usd(before), to: usd(before + moved), tone: moved >= 0 ? 'good' : 'bad' }], text: r.news, tone: r.news.includes('recovery') ? 'good' : 'bad' });
      if (r.caller) playSfx('pop');
      if (v.q >= QUARTERS) return finishRun();
    }
    refresh();
  }, phase === 'run');

  const mix = (id: Parameters<typeof setMix>[1], val: number) => {
    const c = client(s.current, id);
    if (phase === 'run' && c.inCash) setNote({ stamp: 'Back in', text: `${c.def.name}'s money is invested again.`, tone: 'good' });
    setMix(s.current, id, val);
    playSfx('click');
    refresh();
  };
  const answer = (how: 'calm' | 'sell') => {
    if (!s.current.call) return;
    guard(how === 'sell' && { title: 'Selling now locks in the loss', text: 'Prices are already down. Clients who sell in a crash usually miss the climb back up.' }, () => reply(how));
  };
  const reply = (how: 'calm' | 'sell') => {
    const v = s.current;
    if (!v.call) return;
    const c = client(v, v.call.client);
    watch(c, how === 'sell');
    if (how === 'calm') {
      const ok = calm(v);
      playSfx(ok ? 'coin' : 'wrong');
      setNote(ok ? { stamp: 'Stayed calm', text: `${c.def.name} agrees to stay invested.${c.stocks > c.def.comfort ? ' But they still feel their mix is too risky for them.' : ''}`, tone: 'good' } : { stamp: 'Client lost', text: `${c.def.name} has had enough and moves their money elsewhere.`, tone: 'bad' });
    } else {
      sellForThem(v);
      flash(c.value - c.peak, 'Loss locked in');
      setNote({ stamp: 'Sold low', text: `${c.def.name}'s money is in cash. ${easy ? 'Pick Safe, Middle or Bold' : 'Use + or −'} to invest it again before prices recover.`, tone: 'bad' });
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

  useNow(() => {
    const c = s.current;
    if (c.call) return 'Calm them. Crashes end, and selling now means missing the recovery.';
    const cash = c.clients.find((x) => x.inCash && !x.left);
    if (cash) return `${cash.def.name}'s money is sitting in cash. Pick a mix to invest it again.`;
    const off = c.clients.find((x) => !x.left && !x.gotNeed && fitLight(x.def.id, x.stocks) !== 'good');
    if (off) return { ava: 'Ava will not touch her money for 40 years, so she can wait out any crash. Choose Bold.', okafor: 'Mr Okafor retires in ten years and gets nervous. Choose Middle.', sam: 'Sam needs the money in four years, too soon to wait out a crash. Choose Safe.', arts: '' }[off.def.id];
    if (phase === 'setup') return c.funds === 'active' ? 'Switch to index funds. They cost ten times less and do just as well.' : 'All three suit their client. Press Start.';
    return 'Every client has a mix that suits them. Leave it alone and wait for the phone.';
  });

  const v = s.current;
  const start0 = () => {
    const off = v.clients.find((c) => fitLight(c.def.id, c.stocks) === 'bad');
    guard(off ? { title: `Check ${off.def.name}'s mix`, text: `${off.def.goal} ${off.stocks > 0.5 ? 'That much in stocks could fall just when the money is needed.' : 'That little in stocks will grow too slowly.'}` } : null, () => (playSfx('coin'), setPhase('run')));
  };
  if (phase === 'setup')
    return (
      <div className="col" style={{ gap: 10 }}>
        <b className="gk-db-title">{COUNT === 3 ? 'Three' : 'Four'} new clients. {easy ? 'Pick how bold to be with each one, then run ten years.' : "Set each one's mix, then run ten years."}</b>
        <div className={cls('fm-clients', COUNT === 4 && 'four')}>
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
              {easy ? 'Index funds: $1 a year for every $1,000' : `Index funds (${(FEES.index * 100).toFixed(1)}% a year)`}
            </button>
            <button type="button" className={cls('lf-choice', v.funds === 'active' ? 'right' : 'left')} onClick={() => ((v.funds = 'active'), refresh())}>
              {easy ? 'Star-manager funds: $10 a year for every $1,000' : `Star-manager active funds (${(FEES.active * 100).toFixed(1)}% a year)`}
            </button>
          </div>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn gold big" onClick={start0}>
              Start the ten years
            </button>
          </div>
        </div>
      </div>
    );

  const total = v.clients.reduce((t, c) => t + (c.left ? 0 : c.value), 0);
  const start = v.clients.reduce((t, c) => t + c.def.start, 0);
  const meters: MeterSpec[] = [
    { label: 'Money you manage', icon: '💼', value: total, fill: total / (start * 1.6), text: usd(total), tone: total < start ? 'bad' : 'good', purse: true },
    { label: 'Stock market', icon: '📈', value: v.stockIndex, fill: v.stockIndex / 2, text: `${v.stockIndex >= 1 ? '+' : ''}${Math.round((v.stockIndex - 1) * 100)}%`, tone: v.stockIndex < 1 ? 'bad' : 'good' },
    { label: 'Prices (inflation)', icon: '🛒', value: v.inflation, fill: v.inflation / 1.6, text: `+${Math.round((v.inflation - 1) * 100)}%` },
    { label: 'Clients', icon: '🤝', value: 0, fill: v.clients.filter((c) => !c.left).length / COUNT, text: `${v.clients.filter((c) => !c.left).length}/${COUNT}` },
  ];
  const caller = v.call ? client(v, v.call.client) : null;
  return (
    <>
      <Meters items={meters} />
      <Progress value={v.q / QUARTERS} label={`Year ${Math.min(10, Math.floor(v.q / 4) + 1)}, quarter ${(v.q % 4) + 1}`} />
      <News note={note} />
      {caller && v.call && (
        <div className="bk-app fm-call" role="alertdialog">
          <b>
            <span aria-hidden="true">📱</span> {caller.def.name} is on the phone
          </b>
          <span>"I'm down {Math.round(v.call.drop * 100)}% from my high! Should I sell everything?"</span>
          <span className="gk-meter-bar">
            <span style={{ width: `${(v.call.left / v.callSeconds) * 100}%` }} />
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
      <div className={cls('fm-clients', COUNT === 4 && 'four')}>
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
                {c.paidOut > 0 ? ` · paid out ${usd(c.paidOut)}` : ''}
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

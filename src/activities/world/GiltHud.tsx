'use client';
/** Gilt Desk on paper: the client in front of you, which way the beam leans and what that means, the balancing trades, and each meeting's result. */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { cls } from '@/ui/format';
import { onAction } from '@/engine/input';
import { isPaused } from '@/store/ui';
import { useFeedback } from './feedback';
import { costOf, DUR, LIMIT, LOT, PATIENCE, STEADY, TERMS_, after, allServed, client, lean, levelOf, meeting, nextUp, riskOf, type Client, type Gilt, type Meeting, type Term } from '@/game/sims/giltDesk';
import { GILT, YEARS, answerClient, balance, callBank, carryOn, gbp, gilt, leaveGilt, lots, moved, onwards, pickTerm, quarter } from './giltRun';
import { EdgeBadge } from './EdgeBadge';
import { Roll } from './SimFeedback';
import { SimGoal, SimHelp } from './SimTutorial';

const TERMS: Record<string, [string, string]> = {
  gilt: ['Gilt', 'A bond issued by the British government: a loan it pays interest on and repays at the end. A 30-year gilt is repaid in 30 years.'],
  price: ['Prices and rates', 'When interest rates rise, new bonds pay more, so older ones are worth less. When rates fall, older ones are worth more.'],
  duration: ['Duration', 'Roughly how many percent a bond loses when rates rise by 1%. Here: 2 for the 2-year, 8 for the 10-year and 16 for the 30-year. It is how far out each one sits on the beam.'],
  spread: ['Spread', 'Dealers buy a little below the market price and sell a little above it. The gap is what they earn.'],
  short: ['Owing bonds', 'Selling bonds you do not have, to be bought back later. Also called being short. You gain if their price falls.'],
  hedge: ['Hedge', 'A trade that makes money when your other trades lose it. Matching duration on both sides hedges against rates.'],
  twist: ['Yield curve twist', 'Long and short rates moving by different amounts. A beam balanced with 2-year bonds against 30-year bonds can still lose, so balance like with like.'],
};
const TermCtx = createContext<(id: string | null) => void>(() => {});
function T({ id, children }: { id: string; children: ReactNode }) {
  const set = useContext(TermCtx);
  return (
    <button type="button" className="gd-term" onPointerEnter={() => set(id)} onFocus={() => set(id)} onClick={() => set(id)}>
      {children}
    </button>
  );
}
const words = (m: number) => {
  const a = Math.abs(m) / LIMIT;
  return a <= 0.09 ? 'Level' : `Leans ${m > 0 ? 'right' : 'left'}${a > 0.6 ? ' a lot' : a < 0.25 ? ' a little' : ''}`;
};

function Lean({ d }: { d: Gilt }) {
  const m = lean(d);
  const q = quarter(d);
  const level = levelOf(d);
  const split = d.rank.twist && riskOf(d.held, true) - Math.abs(m) > LIMIT * 0.09;
  return (
    <div className={cls('gd-lean', level >= STEADY ? 'good' : level < 0.3 && 'bad')}>
      <p>
        <b>{words(m)}</b>
        {split && (
          <em>
            , but <T id="twist">long and short</T> do not match
          </em>
        )}
      </p>
      <ul>
        <li>
          <span>Rates up 0.25%</span>
          <b className={q < -0.5 ? 'bad' : q > 0.5 ? 'good' : undefined}>{gbp(q, true)}</b>
        </li>
        <li>
          <span>Rates down 0.25%</span>
          <b className={q > 0.5 ? 'bad' : q < -0.5 ? 'good' : undefined}>{gbp(-q, true)}</b>
        </li>
      </ul>
    </div>
  );
}
function Balance({ d }: { d: Gilt }) {
  const t: Term = d.entry ? 10 : gilt.term;
  return (
    <div className="gd-hedge">
      {d.entry ? (
        <p>Add 10-year bonds, {gbp(LOT[10] * DUR[10] * costOf(d) * d.rank.size)} each time</p>
      ) : (
        <div className="gd-terms" role="radiogroup" aria-label="Bond to trade">
          {TERMS_.map((k, i) => (
            <button key={k} type="button" role="radio" aria-checked={t === k} className={cls(`t${k}`, t === k && 'on')} onClick={() => pickTerm(k)}>
              {YEARS[k]} <kbd>{i + 1}</kbd>
            </button>
          ))}
        </div>
      )}
      <div className="gd-sides">
        <button type="button" className="gd-sell" onClick={() => balance(-1)}>
          <span aria-hidden="true">◀</span>
          <span>
            Sell {lots(d, LOT[t])}
            <small>weight on the left</small>
          </span>
        </button>
        <button type="button" className="gd-buy" onClick={() => balance(1)}>
          <span>
            Buy {lots(d, LOT[t])}
            <small>weight on the right</small>
          </span>
          <span aria-hidden="true">▶</span>
        </button>
      </div>
    </div>
  );
}

function ClientCard({ d, c }: { d: Gilt; c: Client }) {
  const next = nextUp(d);
  const left = d.entry ? 1 : Math.max(0, (c.until - d.t) / PATIENCE);
  return (
    <div className="gd-card gd-client">
      <h2>{c.who}</h2>
      <p>
        wants to <b>{c.side > 0 ? 'sell you' : 'buy from you'}</b> {lots(d, c.lots)} of <b className={`k${c.term}`}>{YEARS[c.term]}</b> bonds
      </p>
      <ul>
        <li className={c.earn < 0 ? 'out' : 'in'}>
          <span>{c.earn < 0 ? 'You lose' : d.entry ? 'You earn' : <T id="spread">You earn</T>}</span>
          <b>{gbp(c.earn, true)}</b>
        </li>
        <li>
          <span>Beam after</span>
          <b>{words(after(d, c))}</b>
        </li>
      </ul>
      <div className="gd-do">
        <button type="button" className="go gd-yes" onClick={() => answerClient(true)}>
          Deal {!d.entry && <kbd>Y</kbd>}
        </button>
        <button type="button" className="gd-no" onClick={() => answerClient(false)}>
          No thanks {!d.entry && <kbd>N</kbd>}
        </button>
      </div>
      {!d.entry && (
        <i className={cls('gd-wait', left < 0.35 && 'bad')}>
          <u style={{ transform: `scaleX(${left})` }} />
        </i>
      )}
      {next && (
        <p className="gd-next">
          Next in line {next.side > 0 ? 'sells' : 'buys'} {lots(d, next.lots)} of {YEARS[next.term]}
        </p>
      )}
    </div>
  );
}
function ReadyCard({ d }: { d: Gilt }) {
  return (
    <div className="gd-card gd-ready">
      <h2>Everyone is served</h2>
      <p>Level the beam, then hear what the Bank says about interest rates.</p>
      <div className="gd-do">
        <button type="button" className="go gd-bank" onClick={callBank}>
          {levelOf(d) >= STEADY ? 'Ready for the Bank' : 'Hear the Bank anyway'}
        </button>
      </div>
    </div>
  );
}
function DoneCard({ d, k }: { d: Gilt; k: Meeting }) {
  const o = k.out!;
  const sum = o.earned - o.hedges + o.swing;
  const row = (label: ReactNode, v: number, sumRow = false) => (
    <li className={cls(v < -0.05 ? 'out' : 'in', sumRow && 'sum')}>
      <span>{label}</span>
      <b>{gbp(v, true)}</b>
    </li>
  );
  return (
    <div className="gd-card gd-done">
      <h2>Rates went {moved(k)}</h2>
      <ul>
        {row('Earned from clients', o.earned)}
        {row(o.tripped ? 'Balancing and closing out' : 'Paid to balance', -o.hedges)}
        {row('Bonds you own', o.owned)}
        {row(d.entry ? 'Bonds you owe' : <T id="short">Bonds you owe</T>, o.owed)}
        {row('This meeting', sum, true)}
      </ul>
      <div className="gd-do">
        <button type="button" className="go gd-on" onClick={onwards}>
          {d.i + 1 < d.meetings.length ? 'Next meeting' : 'See how you did'}
        </button>
      </div>
    </div>
  );
}

export function GiltHud() {
  const [, tick] = useState(0);
  const [term, setTerm] = useState<string | null>(null);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 120);
    const busy = () => isPaused() || !!useFeedback.getState().warning || !gilt.run || !gilt.ready;
    const off = onAction((a) => {
      if (!busy() && a === 'jump') carryOn();
    });
    const keys = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || busy()) return;
      const d = gilt.run!;
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') balance(-1);
      else if (k === 'arrowright' || k === 'd') balance(1);
      else if (k === 'y' && client(d)) answerClient(true);
      else if (k === 'n' && client(d)) answerClient(false);
      else if (['1', '2', '3'].includes(k)) pickTerm(TERMS_[Number(k) - 1]);
      else return;
      if (k.startsWith('arrow')) e.preventDefault();
      tick((v) => v + 1);
    };
    window.addEventListener('keydown', keys);
    return () => {
      clearInterval(id);
      off();
      window.removeEventListener('keydown', keys);
    };
  }, []);
  const d = gilt.run;
  if (!d || !gilt.ready || d.phase === 'over') return null;
  const k = meeting(d);
  const c = client(d);
  const def = term ? TERMS[term] : null;
  const say = performance.now() - gilt.sayAt < 4500 ? gilt.say : '';
  const desk = d.phase === 'desk';
  const left = Math.max(0, Math.ceil(d.rank.clock - d.t));
  return (
    <TermCtx.Provider value={setTerm}>
      <div className="gd" onClick={() => tick((n) => n + 1)} onPointerLeave={() => setTerm(null)}>
        <div className="gd-top">
          <b>
            Meeting {d.i + 1} of {d.meetings.length}
          </b>
          <span className="gd-money">
            Profit <Roll purse className={d.profit < 0 ? 'bad' : 'good'} value={d.profit} show={(v) => gbp(v)} />
          </span>
          {desk && !d.entry && (
            <span className="gd-clock">
              Bank in <b className={left <= 10 ? 'bad' : undefined}>{left}s</b>
            </span>
          )}
          <EdgeBadge edges={d.edges} />
          <SimHelp id={GILT} terms={TERMS} />
          <button type="button" onClick={leaveGilt}>
            Leave
          </button>
          <SimGoal id={GILT} />
        </div>
        {say && (
          <p className={cls('gd-say', gilt.bad && 'bad')} role="status">
            {say}
          </p>
        )}
        {desk && !d.entry && (
          <div className="gd-news">
            <b>{k.headline}</b>
            <span>Rates will probably go {k.hint > 0 ? 'up' : 'down'}</span>
          </div>
        )}
        {desk && (
          <>
            <div className="gd-foot">
              <Balance d={d} />
              <Lean d={d} />
            </div>
            {c ? <ClientCard key={`${d.i}-${c.id}`} d={d} c={c} /> : allServed(d) ? <ReadyCard d={d} /> : null}
          </>
        )}
        {d.phase === 'bank' && (
          <p className="gd-hush" role="status">
            {d.bank < 1.6 ? 'The Bank has decided...' : `Interest rates go ${moved(k)}`}
          </p>
        )}
        {d.phase === 'done' && <DoneCard d={d} k={k} />}
        {def && (
          <p className="gd-def">
            <b>{def[0]}.</b> {def[1]}
          </p>
        )}
      </div>
    </TermCtx.Provider>
  );
}

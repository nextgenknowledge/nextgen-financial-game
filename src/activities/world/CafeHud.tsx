'use client';
/** Corner Café Cash Flow on paper: the cash chart, the offer on the counter, a bill you tapped and the credit line. */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { cls } from '@/ui/format';
import { onAction } from '@/engine/input';
import { isPaused } from '@/store/ui';
import { useFeedback } from './feedback';
import { EARLY, GRADES, LATER, STEP, canCollect, canDelay, choicesOf, forecast, openOffer, pending, plan, room, type Cafe, type Choice, type Flow, type Grade, type Offer } from '@/game/sims/cafeCash';
import { CAFE, cafe, cash, choose, collect, delay, leaveCafe, payLoan, pickFlow, pickedFlow, takeLoan, viewChoice } from './cafeRun';
import { EdgeBadge } from './EdgeBadge';
import { Roll } from './SimFeedback';
import { SimGoal, SimHelp } from './SimTutorial';

const TERMS: Record<string, [string, string]> = {
  profit: ['Profit', 'What you sold minus what it cost, counted when you do the work. It is not the same as money in the tank: a client can owe you a profit for weeks.'],
  receivable: ['Accounts receivable', 'Money clients owe you for work already done. It counts as profit, but you cannot pay wages with it until it arrives.'],
  payable: ['Accounts payable', 'Bills you owe but have not paid yet. Paying a supplier later is a short loan from them, and the late fee is the interest.'],
  line: ['Credit line', 'A loan you can draw and pay back whenever you like, up to a limit. You pay interest every week on what you have drawn.'],
  capital: ['Working capital', 'The cash that covers the wait between paying your costs and being paid. Growing sales need more of it, which is how busy companies go broke.'],
  deposit: ['Deposit', "Asking for part of the price up front. The client's money pays your costs, but some clients will say no."],
  discount: ['Early payment discount', `Taking ${EARLY * 100}% off a bill so a client pays now. Cheap if you were waiting five weeks, expensive if you were waiting one.`],
};
const TermCtx = createContext<(id: string | null) => void>(() => {});
function T({ id, children }: { id: string; children: ReactNode }) {
  const set = useContext(TermCtx);
  return (
    <button type="button" className="cf-term" onPointerEnter={() => set(id)} onFocus={() => set(id)} onClick={() => set(id)}>
      {children}
    </button>
  );
}
const LIGHT: Record<Grade, string> = { prompt: 'green', slow: 'yellow', shaky: 'red' };
const ago = (w: number) => (w < 0.95 ? 'this week' : `in ${Math.round(w)} week${Math.round(w) === 1 ? '' : 's'}`);

/** Six weeks ahead: the solid line is what is coming, the dashed one is with this offer. */
function Chart({ d, o }: { d: Cafe; o: Offer | null }) {
  const now = forecast(d);
  const show = o && d.entry && cafe.view !== 'pass' ? forecast(d, plan(d, o, cafe.view)) : null;
  const all = show ? [...now, ...show] : now;
  const hi = Math.max(8000, ...all) * 1.05;
  const lo = Math.min(-1500, ...all) * 1.1;
  const X = (i: number) => 30 + (i / 60) * 262;
  const Y = (v: number) => 6 + ((hi - v) / (hi - lo)) * 74;
  const line = (a: number[]) => a.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  const dip = Math.min(...(show ?? now));
  const at = (show ?? now).indexOf(dip);
  return (
    <figure className={cls('cf-chart', dip < 0 && 'bad')}>
      <figcaption>
        <b>{show ? 'Your cash if you say yes' : 'Your cash, next 6 weeks'}</b>
        <span>lowest {cash(dip)}</span>
      </figcaption>
      <svg viewBox="0 0 296 94" role="img" aria-label={`Lowest point ${cash(dip)}, ${ago(at / 10)}`}>
        <rect x="30" y={Y(0)} width="262" height={Math.max(0, 80 - Y(0))} className="red" />
        <line x1="30" x2="292" y1={Y(0)} y2={Y(0)} className="zero" />
        <text x="26" y={Y(0) + 3} textAnchor="end">
          $0
        </text>
        {hi > 5000 && Y(5000) < Y(0) - 9 && (
          <text x="26" y={Y(5000) + 3} textAnchor="end">
            $5K
          </text>
        )}
        {[1, 2, 3, 4, 5, 6].map((w) => (
          <text key={w} x={X(w * 10)} y="92" textAnchor={w === 6 ? 'end' : 'middle'}>
            {w === 1 ? '1 wk' : w}
          </text>
        ))}
        <polyline points={line(now)} className={cls('now', show && 'old')} />
        {show && <polyline points={line(show)} className="then" />}
        <circle cx={X(at)} cy={Y(dip)} r="4" className="dip" />
      </svg>
    </figure>
  );
}

const WORDS: Record<Offer['kind'], Partial<Record<Choice, string>>> = {
  job: { take: 'Take the job', half: 'Ask for half up front', pass: 'Say no' },
  machine: { take: 'Buy it', lease: 'Pay in 4 parts' },
  stock: { take: 'Buy the beans', pass: 'Say no' },
};
function OfferCard({ d, o }: { d: Cafe; o: Offer }) {
  const left = 1 - (d.t - o.at) / 1.9;
  const lease = plan(d, o, 'lease').flows;
  return (
    <div className="cf-card cf-offer">
      <h2>{o.title}</h2>
      {o.kind === 'job' && (
        <>
          <p className="cf-client">
            {d.entry && <i className={LIGHT[o.grade]} aria-hidden="true" />}
            <span>
              <b>{o.who}</b> {GRADES[o.grade].says}
            </span>
          </p>
          <ul className="cf-sums">
            <li className="out">
              <span>You pay in 1 week</span>
              <b>{cash(-o.cost)}</b>
            </li>
            <li className="in">
              <span>
                They pay in <strong>{o.payIn} weeks</strong>
              </span>
              <b>{cash(o.amount, true)}</b>
            </li>
            <li className="sum">
              <span>{d.entry ? 'You make' : <T id="profit">Profit</T>}</span>
              <b>{cash(o.amount - o.cost, true)}</b>
            </li>
          </ul>
        </>
      )}
      {o.kind === 'machine' && (
        <>
          <p className="cf-client">You cannot make coffee without one. Buy it outright, or pay 20% more and spread it out.</p>
          <ul className="cf-sums">
            <li className="out">
              <span>Buy it, due in 1 week</span>
              <b>{cash(-o.amount)}</b>
            </li>
            <li className="out">
              <span>Or 4 payments, 2 weeks apart</span>
              <b>4 × {cash(-lease[0]?.amount)}</b>
            </li>
          </ul>
        </>
      )}
      {o.kind === 'stock' && (
        <>
          <p className="cf-client">{o.who} will sell you four weeks of beans and milk in one go, cheaper.</p>
          <ul className="cf-sums">
            <li className="out">
              <span>You pay in 1 week</span>
              <b>{cash(-o.amount)}</b>
            </li>
            <li className="in">
              <span>Your next 4 supply bills</span>
              <b>gone</b>
            </li>
            <li className="sum">
              <span>You save</span>
              <b>{cash(o.cost - o.amount, true)}</b>
            </li>
          </ul>
        </>
      )}
      <div className="cf-do">
        {choicesOf(d, o).map((c, i) => (
          <button key={c} type="button" className={cls(c === 'take' && 'go')} onPointerEnter={() => viewChoice(c)} onFocus={() => viewChoice(c)} onClick={() => choose(c)}>
            {WORDS[o.kind][c]}
            {!d.entry && <kbd>{i + 1}</kbd>}
          </button>
        ))}
      </div>
      {!d.entry && (
        <i className={cls('cf-wait', left < 0.35 && 'bad')}>
          <u style={{ transform: `scaleX(${Math.max(0, left)})` }} />
        </i>
      )}
    </div>
  );
}

const FIXED: Partial<Record<Flow['kind'], string>> = {
  payroll: 'Your staff worked for this. Wages cannot wait.',
  rent: 'The landlord wants it on the day.',
  tax: 'You collected this from customers for the state. It was never yours.',
  lease: 'You agreed to these payments.',
  machine: 'The machine is already here.',
  stock: 'The beans are already here.',
};
function FlowCard({ d, f }: { d: Cafe; f: Flow }) {
  const out = f.dir === 'out';
  return (
    <div className="cf-card cf-flow">
      <button type="button" className="cf-x" aria-label="Close" onClick={() => pickFlow(null)}>
        ×
      </button>
      <h2>{f.label}</h2>
      <p className="cf-client">
        {out ? 'You pay' : 'They pay you'} <b>{cash(f.amount)}</b> {ago(f.at - d.t)}.{' '}
        {out ? (canDelay(f) ? 'This one can wait.' : f.moved ? 'You already put this off once.' : FIXED[f.kind] ?? '') : f.grade && !d.entry ? `${GRADES[f.grade].says}.` : ''}
      </p>
      {canDelay(f) && (
        <button type="button" className="cf-later" onClick={() => delay(f.id)}>
          Pay {LATER.weeks} weeks later, {cash(f.amount * LATER.fee)} extra
        </button>
      )}
      {canCollect(d, f) && (
        <button type="button" className="cf-early" onClick={() => collect(f.id)}>
          Get {cash(f.amount * (1 - EARLY))} now instead
        </button>
      )}
    </div>
  );
}

export function CafeHud() {
  const [, tick] = useState(0);
  const [term, setTerm] = useState<string | null>(null);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 150);
    const busy = () => isPaused() || !!useFeedback.getState().warning || !cafe.run;
    const off = onAction((a) => {
      const o = cafe.run && openOffer(cafe.run);
      if (!busy() && a === 'jump' && o) choose('take');
    });
    const keys = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || busy()) return;
      const o = openOffer(cafe.run!);
      const n = Number(e.key);
      const k = e.key.toLowerCase();
      if (o && n >= 1 && choicesOf(cafe.run!, o)[n - 1]) choose(choicesOf(cafe.run!, o)[n - 1]);
      else if (k === 'b') takeLoan();
      else if (k === 'r') payLoan();
      else return;
      tick((v) => v + 1);
    };
    window.addEventListener('keydown', keys);
    return () => {
      clearInterval(id);
      off();
      window.removeEventListener('keydown', keys);
    };
  }, []);
  const d = cafe.run;
  if (!d || !cafe.ready || d.phase === 'over') return null;
  const o = openOffer(d);
  const f = pickedFlow();
  const next = pending(d).filter((k) => k.at < d.t + 5);
  const list = next.slice(0, 4);
  const def = term ? TERMS[term] : null;
  const say = performance.now() - cafe.sayAt < 6500 ? cafe.say : '';
  return (
    <TermCtx.Provider value={setTerm}>
      <div className="cf" onClick={() => tick((n) => n + 1)} onPointerLeave={() => setTerm(null)}>
        <div className="cf-top">
          <b>
            Week {Math.min(d.weeks, Math.floor(d.t) + 1)} of {d.weeks}
          </b>
          <span className="cf-cash">
            In the tank <Roll purse className={d.cash < 1000 ? 'bad' : 'good'} value={d.cash} show={(v) => cash(v)} />
          </span>
          <span className="cf-profit">
            {d.entry ? 'Profit' : <T id="profit">Profit</T>} <b>{cash(d.profit, true)}</b>
          </span>
          {d.strikes > 0 && (
            <span className="cf-strikes">
              Ran dry <b className="bad">{d.strikes} of {d.maxStrikes}</b>
            </span>
          )}
          <EdgeBadge edges={d.edges} />
          <SimHelp id={CAFE} terms={TERMS} />
          <button type="button" onClick={leaveCafe}>
            Leave
          </button>
          <SimGoal id={CAFE} />
        </div>
        {say && (
          <p className={cls('cf-say', cafe.bad && 'bad')} role="status">
            {say}
          </p>
        )}
        <ul className="cf-next" aria-label="Coming up">
          {list.map((k) => (
            <li key={k.id}>
              <button type="button" className={cls(k.dir, cafe.pick === k.id && 'on')} onClick={() => pickFlow(cafe.pick === k.id ? null : k.id)}>
                <span>
                  {k.label}
                  <small>{ago(k.at - d.t)}</small>
                </span>
                <b>{cash(k.dir === 'in' ? k.amount : -k.amount, true)}</b>
              </button>
            </li>
          ))}
        </ul>
        <div className="cf-foot">
          <div className="cf-bank">
            <span>
              {d.entry ? 'Bank loan' : <T id="line">Credit line</T>}{' '}
              <b>
                {cash(d.loan)} of {cash(d.limit)}
              </b>
              <small>{d.entry ? 'costs a little every week' : `${d.rank.rate * 100}% interest a week`}</small>
            </span>
            <button type="button" className="cf-borrow" disabled={room(d) < STEP - 0.5} onClick={takeLoan}>
              Borrow {cash(STEP)}
            </button>
            <button type="button" className="cf-repay" disabled={d.loan < 0.5 || d.cash < 1} onClick={payLoan}>
              Pay back
            </button>
          </div>
          <Chart d={d} o={o} />
        </div>
        {o ? <OfferCard key={o.id} d={d} o={o} /> : f ? <FlowCard key={f.id} d={d} f={f} /> : null}
        {def && (
          <p className="cf-def">
            <b>{def[0]}.</b> {def[1]}
          </p>
        )}
      </div>
    </TermCtx.Provider>
  );
}

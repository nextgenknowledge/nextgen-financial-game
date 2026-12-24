'use client';
/** IPO Bell on paper: the price bar and who wants shares at it, the company, a buyer you tapped, and day one's result. */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { cls } from '@/ui/format';
import { onAction } from '@/engine/input';
import { isPaused } from '@/store/ui';
import { useFeedback } from './feedback';
import { FIRSTS, RANGE, ROWS, SHOE, allIn, dayPrice, deal, demand, inAt, landed, priceOf, type Deal, type Ipo, type Order } from '@/game/sims/ipoBell';
import { IPO, answerShoe, cents, favour, ipo, leaveIpo, lookUp, mil, nextCompany, nudge, pct, pickOrder, pickedOrder, ringBell, ringing, sh, usd } from './ipoRun';
import { EdgeBadge } from './EdgeBadge';
import { Roll } from './SimFeedback';
import { SimGoal, SimHelp } from './SimTutorial';

const TERMS: Record<string, [string, string]> = {
  ipo: ['IPO', 'Initial public offering: the first time a company sells its shares to the public.'],
  book: ['Order book', 'Every order for shares, with the most each buyer will pay. Setting a price from it is called bookbuilding.'],
  cover: ['Times covered', 'Shares asked for, divided by shares for sale. A deal can be four times covered and still be weak, because buyers ask for more than they want.'],
  long: ['Long-only buyer', 'A pension, mutual fund or insurer that buys shares to keep for years.'],
  flip: ['Flipping', 'Buying in the IPO and selling on the first day. If too many buyers flip, the price drops.'],
  table: ['Money left on the table', 'The first day jump, times the shares sold. The company could have had that money.'],
  shoe: ['Greenshoe', 'The bank sells 15% more shares than there are. If the price falls, it buys them back in the market, which props the price up. If it rises, the company issues them at the deal price.'],
};
const TermCtx = createContext<(id: string | null) => void>(() => {});
function T({ id, children }: { id: string; children: ReactNode }) {
  const set = useContext(TermCtx);
  return (
    <button type="button" className="ib-term" onPointerEnter={() => set(id)} onFocus={() => set(id)} onClick={() => set(id)}>
      {children}
    </button>
  );
}

/** Who wants shares at this price, against how many there are. */
function Meter({ d, k }: { d: Ipo; k: Deal }) {
  const s = demand(landed(d), k.row);
  const all = s.keep + s.flip + s.unknown;
  const max = Math.max(all, k.shares * 1.6);
  const W = (v: number) => `${(v / max) * 100}%`;
  const full = s.keep >= k.shares * 0.995;
  return (
    <div className={cls('ib-meter', full && 'full')}>
      <p>
        {d.entry ? (
          <>
            Keepers want <b>{sh(s.keep)}</b> of {sh(k.shares)} shares
          </>
        ) : (
          <>
            <T id="cover">Covered</T> <b>{(all / k.shares).toFixed(1)}x</b>, known keepers <b>{sh(s.keep)}</b> of {sh(k.shares)}
          </>
        )}
      </p>
      <div className="ib-bar" role="img" aria-label={`Keepers ${sh(s.keep)}, fast traders ${sh(s.flip)}, not checked ${sh(s.unknown)}, for sale ${sh(k.shares)}`}>
        <i className="keep" style={{ width: W(s.keep) }} />
        {!d.entry && <i className="unknown" style={{ width: W(s.unknown) }} />}
        <i className="flip" style={{ width: W(s.flip) }} />
        <u style={{ left: W(k.shares) }}>
          <span>{sh(k.shares)} for sale</span>
        </u>
      </div>
      <p className="ib-key">
        <i className="keep" /> keep {!d.entry && <><i className="unknown" /> not checked </>}<i className="flip" /> sell on day one
      </p>
    </div>
  );
}

/** Looks up the biggest gray order, without hunting for its block. */
function CheckNext({ d, k }: { d: Ipo; k: Deal }) {
  const more = landed(d).some((o) => !o.known);
  return d.entry ? null : (
    <button type="button" className="go ib-next-check" disabled={k.checks < 1 || !more} onClick={() => lookUp()}>
      {k.checks < 1 ? 'No checks left' : `Check the biggest gray order (${k.checks} left)`}
    </button>
  );
}
function CompanyCard({ d, k }: { d: Ipo; k: Deal }) {
  return (
    <div className="ib-card ib-co">
      <h2>{k.co.name}</h2>
      <p>{k.co.does}</p>
      <ul>
        <li>
          <span>For sale</span>
          <b>{sh(k.shares)} shares</b>
        </li>
        <li>
          <span>First guess</span>
          <b>
            {usd(priceOf(k, RANGE[0]))} to {usd(priceOf(k, RANGE[1]))}
          </b>
        </li>
        <li>
          <span>Founder hopes for</span>
          <b>{usd(priceOf(k, k.hope))}</b>
        </li>
      </ul>
      <div className="ib-do">
        <CheckNext d={d} k={k} />
      </div>
    </div>
  );
}
function OrderCard({ d, k, o }: { d: Ipo; k: Deal; o: Order }) {
  const firsts = k.orders.filter((q) => q.first).length;
  return (
    <div className="ib-card ib-order">
      <button type="button" className="ib-x" aria-label="Close" onClick={() => pickOrder(null)}>
        ×
      </button>
      <h2>{o.who}</h2>
      <p>
        {o.type}, will pay up to <b>{usd(priceOf(k, o.row))}</b>
        {!inAt(o, k.row) && <em> (too expensive for them now)</em>}
      </p>
      {o.known ? (
        <p className={cls('ib-record', o.kind)}>
          <b>{o.kind === 'keep' ? 'Keeper' : 'Fast trader'}</b>
          {o.record}
        </p>
      ) : (
        <p className="ib-record">You have not checked how they behaved last time.</p>
      )}
      <ul>
        <li>
          <span>Asked for</span>
          <b>{sh(o.ask)}</b>
        </li>
        {o.known && (
          <li>
            <span>Really wants</span>
            <b>{sh(o.real)}</b>
          </li>
        )}
      </ul>
      {!d.entry && (
        <div className="ib-do">
          {!o.known && (
            <button type="button" className="go ib-check" disabled={k.checks < 1} onClick={() => lookUp(o.id)}>
              Check record ({k.checks} left)
            </button>
          )}
          {o.known && k.checks > 0 && <CheckNext d={d} k={k} />}
          <button type="button" className={cls('ib-first', o.first && 'on')} aria-pressed={o.first} disabled={!o.first && firsts >= FIRSTS} onClick={() => favour(o.id)}>
            {o.first ? '★ First in line' : `Put first in line (${FIRSTS - firsts} left)`}
          </button>
        </div>
      )}
    </div>
  );
}
function ShoeCard({ k }: { k: Deal }) {
  const o = k.out!;
  const n = SHOE * k.shares;
  return (
    <div className="ib-card ib-shoe">
      <h2>You owe {sh(n)} shares</h2>
      <p>
        You sold 15% more than there were, at <b>{usd(o.price)}</b> each. That is the <T id="shoe">greenshoe</T>. Where will you get them?
      </p>
      <div className="ib-do">
        <button type="button" onClick={() => answerShoe('market')}>
          <span>
            Buy in the market<small>{cents(o.mid)} each now, holds the price up</small>
          </span>
          <kbd>1</kbd>
        </button>
        <button type="button" onClick={() => answerShoe('option')}>
          <span>
            Take them from {k.co.name}
            <small>{usd(o.price)} each, new shares</small>
          </span>
          <kbd>2</kbd>
        </button>
      </div>
    </div>
  );
}
function DoneCard({ d, k }: { d: Ipo; k: Deal }) {
  const o = k.out!;
  const gain = (o.close - o.price) * k.shares;
  return (
    <div className="ib-card ib-done">
      <h2>{k.co.name} is public</h2>
      <ul>
        <li>
          <span>Raised for the company</span>
          <b>{mil(o.raised)}</b>
        </li>
        <li className={gain < 0 ? 'out' : 'in'}>
          <span>{gain < 0 ? 'Lost by buyers' : d.entry ? 'Gained by buyers' : <T id="table">Left on the table</T>}</span>
          <b>{mil(gain)}</b>
        </li>
        <li>
          <span>Shares with keepers</span>
          <b>{pct(o.keepers)}</b>
        </li>
        <li className="sum">
          <span>Your fee</span>
          <b>{mil(o.fee)}</b>
        </li>
      </ul>
      <div className="ib-do">
        <button type="button" className="go ib-next" onClick={nextCompany}>
          {d.i + 1 < d.deals.length ? 'Next company' : 'See how you did'}
        </button>
      </div>
    </div>
  );
}

export function IpoHud() {
  const [, tick] = useState(0);
  const [term, setTerm] = useState<string | null>(null);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 120);
    const busy = () => isPaused() || !!useFeedback.getState().warning || !ipo.run || !ipo.ready;
    const go = () => (ipo.run?.phase === 'book' ? ringBell() : ipo.run?.phase === 'done' ? nextCompany() : undefined);
    const off = onAction((a) => {
      if (!busy() && a === 'jump') go();
    });
    const keys = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || busy()) return;
      const d = ipo.run!;
      const k = e.key.toLowerCase();
      if (k === 'arrowup' || k === 'w') nudge(1);
      else if (k === 'arrowdown' || k === 's') nudge(-1);
      else if (e.repeat) return;
      else if (k === 'c') lookUp();
      else if (k === 'f' && !d.entry && pickedOrder()) favour(pickedOrder()!.id);
      else if (d.phase === 'shoe' && (k === '1' || k === '2')) answerShoe(k === '1' ? 'market' : 'option');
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
  const d = ipo.run;
  if (!d || !ipo.ready || d.phase === 'over') return null;
  const k = deal(d);
  const o = pickedOrder();
  const def = term ? TERMS[term] : null;
  const say = performance.now() - ipo.sayAt < 5500 ? ipo.say : '';
  const book = d.phase === 'book';
  const left = Math.max(0, Math.ceil(d.rank.clock - d.t));
  const up = ringing() < 1;
  const now = k.out ? dayPrice(k, d.day) : 0;
  return (
    <TermCtx.Provider value={setTerm}>
      <div className="ib" onClick={() => tick((n) => n + 1)} onPointerLeave={() => setTerm(null)}>
        <div className="ib-top">
          <b>
            Company {d.i + 1} of {d.deals.length}
          </b>
          <span className="ib-fees">
            Your fees <Roll purse className="good" value={d.fees} show={(v) => mil(v)} />
          </span>
          {book && !d.entry && (
            <span className="ib-clock">
              Bell in <b className={left <= 10 ? 'bad' : undefined}>{left}s</b>
            </span>
          )}
          <EdgeBadge edges={d.edges} />
          <SimHelp id={IPO} terms={TERMS} />
          <button type="button" onClick={leaveIpo}>
            Leave
          </button>
          <SimGoal id={IPO} />
        </div>
        {say && (
          <p className={cls('ib-say', ipo.bad && 'bad')} role="status">
            {say}
          </p>
        )}
        {book && (
          <>
            <div className="ib-foot">
              <div className="ib-price">
                <button type="button" aria-label="Lower the price" disabled={k.row <= 0} onClick={() => nudge(-1)}>
                  −
                </button>
                <span>
                  <b>{usd(priceOf(k, k.row))}</b>
                  <small>a share</small>
                </span>
                <button type="button" aria-label="Raise the price" disabled={k.row >= ROWS - 1} onClick={() => nudge(1)}>
                  +
                </button>
              </div>
              <Meter d={d} k={k} />
              <button type="button" className="ib-ring" aria-disabled={d.entry && !allIn(d)} onClick={ringBell}>
                {d.entry && !allIn(d) ? 'Orders coming in' : 'Ring the bell'}
              </button>
            </div>
            {o ? <OrderCard key={o.id} d={d} k={k} o={o} /> : <CompanyCard key={k.co.name} d={d} k={k} />}
          </>
        )}
        {!book && !up && k.out && (
          <div className={cls('ib-foot', 'ib-tape')}>
            <span>
              You sold at <b>{usd(k.out.price)}</b>
            </span>
            <span>
              Now <b className={now >= k.out.price ? 'good' : 'bad'}>{cents(now)}</b>
            </span>
            <span>
              <b className={now >= k.out.price ? 'good' : 'bad'}>{pct(now / k.out.price - 1, true)}</b>
            </span>
          </div>
        )}
        {d.phase === 'shoe' && !up && <ShoeCard k={k} />}
        {d.phase === 'done' && <DoneCard d={d} k={k} />}
        {def && (
          <p className="ib-def">
            <b>{def[0]}.</b> {def[1]}
          </p>
        )}
      </div>
    </TermCtx.Provider>
  );
}

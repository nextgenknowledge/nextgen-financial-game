'use client';
/** Your Startup Offer, the controls: three offers side by side, the job as the years go by, the questions on the way, and what it all came to. */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { cls } from '@/ui/format';
import { onAction } from '@/engine/input';
import { isPaused } from '@/store/ui';
import { useFeedback } from './feedback';
import { MARKET, MONTHS, STAGE, buyCost, chapter, ifBig, knows, mine, odds, offerEv, runway, sliceNow, vested, vestedAt, type Career, type Chapter, type Offer } from '@/game/sims/startupOffer';
import { OFFER, cash, leaveOffer, mil, offer, onwards, pct, question, quit, reply, take, thin } from './offerRun';
import { EdgeBadge } from './EdgeBadge';
import { Roll } from './SimFeedback';
import { SimGoal, SimHelp } from './SimTutorial';

const TERMS: Record<string, [string, string]> = {
  option: ['Stock option', 'The right to buy a share later at today\'s price. It only pays off if the share is worth more by then.'],
  shares: ['Shares in all', 'Divide your options by this to get your slice. 100,000 options out of 800 million shares is almost nothing.'],
  dilute: ['Dilution', 'Each new round creates new shares for investors, so everyone else\'s slice shrinks. It is fine when the whole company grows by more.'],
  vest: ['Vesting', 'You earn your options over four years, month by month.'],
  cliff: ['One-year cliff', 'Nothing vests in the first year. On the day it ends, a quarter vests at once.'],
  strike: ['Strike price', 'What you pay for each share when you use your options. Leave the company and you usually have 90 days to pay it, or you lose them.'],
  first: ['Liquidation preference', 'In a sale, investors take back what they put in before anyone else is paid. In a small sale that can be everything.'],
  runway: ['Runway', 'How many months the company can go on before its cash is gone.'],
  ev: ['Expected value', 'The chance of winning times what you would win. Add the pay you are sure of and you can compare offers.'],
};
const TermCtx = createContext<(id: string | null) => void>(() => {});
function T({ id, children }: { id: string; children: ReactNode }) {
  const set = useContext(TermCtx);
  return (
    <button type="button" className="so-term" onPointerEnter={() => set(id)} onFocus={() => set(id)} onClick={() => set(id)}>
      {children}
    </button>
  );
}
const Row = ({ label, tone, children }: { label: ReactNode; tone?: string; children: ReactNode }) => (
  <li className={tone}>
    <span>{label}</span>
    <b>{children}</b>
  </li>
);

const RANGE = { seed: '10 to 20%', growth: '25 to 40%', late: '50 to 65%' };
function OfferCard({ d, o, i }: { d: Career; o: Offer; i: number }) {
  const shares = knows(d, o, 'shares');
  const sure = knows(d, o, 'odds');
  return (
    <div className="so-offer" onPointerEnter={() => (offer.over = i)} onPointerLeave={() => (offer.over = null)}>
      <h2>
        {o.name}
        <small>{d.entry ? o.does : STAGE[o.stage]}</small>
      </h2>
      <ul>
        {d.entry ? (
          <>
            <Row label="Pay for 4 years" tone="in">
              {cash(o.pay * 4)}
            </Row>
            <Row label="Your slice, if it works">{cash(ifBig(o))}</Row>
            <Row label="Chance it works">{pct(o.odds)}</Row>
          </>
        ) : (
          <>
            <Row label="Pay a year" tone="in">
              {cash(o.pay)}
            </Row>
            <Row label={<T id="option">Options</T>}>{(o.options * 1000).toLocaleString('en-US')}</Row>
            <Row label={shares ? 'Your slice' : <T id="shares">Shares in all</T>}>
              {shares ? (
                thin(o.slice)
              ) : (
                <button type="button" className="so-ask" disabled={d.asks < 1} onClick={() => question(i, 'shares')}>
                  Ask
                </button>
              )}
            </Row>
            <Row label="If it works">{shares ? `you get ${cash(ifBig(o))}` : `worth ${mil(o.goal)}`}</Row>
            <Row label="Chance it works">
              {sure ? (
                pct(o.odds)
              ) : (
                <>
                  {RANGE[o.stage]}{' '}
                  <button type="button" className="so-ask" disabled={d.asks < 1} onClick={() => question(i, 'odds')}>
                    Ask
                  </button>
                </>
              )}
            </Row>
          </>
        )}
      </ul>
      <button type="button" className="go so-take" onClick={() => take(i)}>
        Join {o.name} {!d.entry && <kbd>{i + 1}</kbd>}
      </button>
    </div>
  );
}
function JobCard({ d, o }: { d: Career; o: Offer }) {
  const v = vestedAt(d.month);
  const left = runway(d);
  return (
    <div className="so-card so-job">
      <h2>{o.name}</h2>
      <ul>
        <Row label="Paid so far" tone="in">
          {cash(d.pay)}
        </Row>
        <Row label={d.entry ? 'Slice earned' : <T id="vest">Vested</T>}>{v ? pct(v) : d.entry ? 'after 1 year' : <T id="cliff">cliff at 1 year</T>}</Row>
        {!d.entry && <Row label={<T id="dilute">Your slice now</T>}>{thin(sliceNow(d))}</Row>}
        <Row label="All of it, if it works">{cash(ifBig(o) * (1 + d.more))}</Row>
        <Row label="Chance it works" tone={d.known ? (chapter(d).strong ? 'in' : 'out') : undefined}>
          {pct(odds(d))}
        </Row>
        <Row label={d.entry ? 'Cash left' : <T id="runway">Runway</T>} tone={left <= 7 ? 'out' : undefined}>
          {left >= 18 ? 'plenty' : `${left} ${left === 1 ? 'month' : 'months'}`}
        </Row>
      </ul>
      <button type="button" className="so-quit" onClick={quit}>
        Leave for a safe job
        <small>{cash(MARKET)} a year, no slice</small>
      </button>
    </div>
  );
}
function AskCard({ d, o }: { d: Career; o: Offer }) {
  const a = chapter(d).ask;
  const buy = d.phase === 'buy';
  const v = vested(d);
  const q = pct(odds(d));
  return (
    <div className="so-card so-choice">
      <h2>{buy ? 'Buy your shares?' : a.kind === 'swap' ? 'Swap pay for more slice?' : 'Sell half of what you have earned?'}</h2>
      <p>{buy ? <>You are leaving, so you have 90 days to pay the <T id="strike">strike price</T>.</> : a.kind === 'swap' ? 'The founder wants to save cash.' : 'A big investor wants to buy shares from the team.'}</p>
      <div className="so-two">
        <button type="button" onClick={() => reply(true)}>
          <b>{buy ? `Pay ${cash(buyCost(o, v))}` : a.kind === 'swap' ? `Give up ${cash(a.cost * 4)}` : `Take ${cash(a.cost)}`}</b>
          <small>{buy ? `for a ${q} chance of ${cash(ifBig(o) * v)}` : a.kind === 'swap' ? `for a ${q} chance of ${cash(ifBig(o) * a.extra)}` : 'for sure, today'}</small>
        </button>
        <button type="button" onClick={() => reply(false)}>
          <b>{buy ? 'Let them go' : a.kind === 'swap' ? 'Keep my pay' : 'Keep my slice'}</b>
          <small>{buy ? 'and keep your cash' : a.kind === 'swap' ? 'nothing changes' : `a ${q} chance of ${cash((ifBig(o) * v) / 2)}`}</small>
        </button>
      </div>
    </div>
  );
}
function DoneCard({ d, c }: { d: Career; c: Chapter }) {
  const o = c.out!;
  return (
    <div className="so-card so-done">
      <h2>{c.offers[c.pick!].name} {o.ending === 'big' ? 'made it!' : o.ending === 'meh' ? 'was sold cheaply' : 'shut down'}</h2>
      <ul>
        <Row label="Four years of pay" tone="in">
          {cash(o.pay)}
        </Row>
        <Row label="From your slice" tone={o.slice > 0.5 ? 'in' : undefined}>
          {cash(o.slice, true)}
        </Row>
        {o.spent > 0.5 && (
          <Row label="Paid for your shares" tone="out">
            {cash(-o.spent)}
          </Row>
        )}
        <Row label="In all" tone="sum">
          {cash(o.total)}
        </Row>
      </ul>
      <p className="so-worth">{d.entry ? 'What each offer was worth on average' : <T id="ev">Expected value of each offer</T>}</p>
      <ul>
        {c.offers.map((x, i) => (
          <Row key={x.id} label={<>{x.name}{i === c.pick ? ' (yours)' : ''}</>} tone={i === o.best ? 'in' : undefined}>
            {cash(offerEv(x))}
          </Row>
        ))}
      </ul>
      <button type="button" className="go so-on" onClick={onwards}>
        {d.i + 1 < d.chapters.length ? 'Next offers' : 'See how you did'}
      </button>
    </div>
  );
}

export function OfferHud() {
  const [, tick] = useState(0);
  const [term, setTerm] = useState<string | null>(null);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 120);
    const busy = () => isPaused() || !!useFeedback.getState().warning || !offer.run || !offer.ready;
    const off = onAction((a) => {
      if (!busy() && a === 'jump') onwards();
    });
    const keys = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || busy()) return;
      const d = offer.run!;
      const k = e.key.toLowerCase();
      if (d.phase === 'choose' && ['1', '2', '3'].includes(k)) take(Number(k) - 1);
      else if (d.phase === 'years' && k === 'l') quit();
      else if ((d.phase === 'ask' || d.phase === 'buy') && (k === 'y' || k === 'n')) reply(k === 'y');
    };
    window.addEventListener('keydown', keys);
    return () => {
      clearInterval(id);
      off();
      window.removeEventListener('keydown', keys);
    };
  }, []);
  const d = offer.run;
  if (!d || !offer.ready || d.phase === 'over') return null;
  const c = chapter(d);
  const o = mine(d);
  const def = term ? TERMS[term] : null;
  const say = performance.now() - offer.sayAt < 4800 && d.phase !== 'choose' ? offer.say : '';
  const left = Math.max(0, Math.ceil(d.rank.clock - d.t));
  return (
    <TermCtx.Provider value={setTerm}>
      <div className="so" onClick={() => tick((n) => n + 1)} onPointerLeave={() => setTerm(null)}>
        <div className="so-top">
          <b>
            Job {d.i + 1} of {d.chapters.length}
          </b>
          <span className="so-money">
            Earned <Roll purse className="good" value={d.money} show={(v) => cash(v)} />
          </span>
          {d.phase === 'choose' && !d.entry && (
            <>
              <span>
                <b className={left <= 10 ? 'bad' : undefined}>{left}s</b>
              </span>
              <span>
                Questions <b>{d.asks}</b>
              </span>
            </>
          )}
          {(d.phase === 'years' || d.phase === 'ask') && (
            <span>
              Year <b>{Math.min(4, Math.floor(d.month / 12) + 1)}</b> of {MONTHS / 12}
            </span>
          )}
          <EdgeBadge edges={d.edges} />
          <SimHelp id={OFFER} terms={TERMS} />
          <button type="button" onClick={leaveOffer}>
            Quit
          </button>
          <SimGoal id={OFFER} />
        </div>
        {say && (
          <p className={cls('so-say', offer.tone)} role="status">
            {say}
          </p>
        )}
        {d.phase === 'choose' && (
          <div className="so-offers">
            {c.offers.map((x, i) => (
              <OfferCard key={x.name} d={d} o={x} i={i} />
            ))}
          </div>
        )}
        {o && d.phase === 'years' && <JobCard d={d} o={o} />}
        {o && (d.phase === 'ask' || d.phase === 'buy') && <AskCard d={d} o={o} />}
        {d.phase === 'done' && c.out && <DoneCard d={d} c={c} />}
        {def && (
          <p className="so-def">
            <b>{def[0]}.</b> {def[1]}
          </p>
        )}
      </div>
    </TermCtx.Provider>
  );
}

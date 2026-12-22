'use client';
/** Trade Finance Docks on paper: the deal at the dock, who would pay you back, the money at sea and the exchange rates. */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { cls } from '@/ui/format';
import { onAction } from '@/engine/input';
import { isPaused } from '@/store/ui';
import { useFeedback } from './feedback';
import { CHECK_COST, CURRENCIES, FEES, FEE_IDS, METHODS, METHOD_IDS, RESALE, SAYS, YES, advanceOf, atSea, atSeaMoney, docked, feeOf, foreign, hedgePrice, moved, of, profit, swinging, type Cur, type Dock, type Method, type Ship } from '@/game/sims/tradeDocks';
import { DOCKS, checkPapers, docks, leaveDocks, lockAtSea, openShip, pickFee, pickMethod, picked, sellAtSea, sendShip, toggleLock, trust, turnDown, usd } from './docksRun';
import { Roll } from './SimFeedback';
import { SimGoal, SimHelp } from './SimTutorial';
import { EdgeBadge } from './EdgeBadge';

const TERMS: Record<string, [string, string]> = {
  lc: ['Letter of credit', "The buyer's bank promises to pay you, as long as the shipping papers match the letter exactly. The safest way to be paid, if the bank is sound."],
  invoice: ['Buying an invoice (factoring)', 'You pay the seller 85% of the bill now and collect the whole bill from the buyer later. If the buyer fails, you lose what you paid.'],
  loan: ['Unsecured loan', 'The seller promises to repay you whatever happens to the cargo. Nothing backs the promise, so it earns the biggest fee.'],
  forward: ['Locking the rate (a forward)', "You agree today's exchange rate for money that arrives later. It costs a little and removes the risk that the currency falls."],
  papers: ['Shipping papers', "The bill of lading, invoice and packing list. A bank can refuse a letter of credit over one mistake, and fraudsters forge them for cargo that does not exist."],
  resale: ['Selling the debt', `Another bank takes over what you are owed for ${Math.round(RESALE * 100)}% of what you put in. You lose a little for certain instead of maybe losing a lot.`],
  sea: ['Money at sea', 'What you have paid out and not been paid back yet. It comes back when each ship arrives, and until then you cannot lend it to anyone else.'],
};
const TermCtx = createContext<(id: string | null) => void>(() => {});
function T({ id, children }: { id: string; children: ReactNode }) {
  const set = useContext(TermCtx);
  return (
    <button type="button" className="td-term" onPointerEnter={() => set(id)} onFocus={() => set(id)} onClick={() => set(id)}>
      {children}
    </button>
  );
}
const LIGHT = { green: 'Can pay', yellow: 'Might not pay', red: 'May not pay' };

/** The three people who could owe you, and what their files say. */
const WHO: Record<Method, { name: (s: Ship) => string; says: (s: Ship) => string }> = {
  lc: { name: (s) => `${of(s.buyer)} bank`, says: (s) => SAYS.bank[s.bank] },
  invoice: { name: (s) => s.buyer, says: (s) => SAYS.buyer[s.buyerGrade] },
  loan: { name: (s) => s.seller, says: (s) => SAYS.seller[s.sellerGrade] },
};

function Deal({ d, s }: { d: Dock; s: Ship }) {
  const easy = d.entry;
  const m = docks.method;
  const short = !!m && d.cash < advanceOf(s, m);
  const fee = m ? feeOf(d, m, docks.fee) * s.value - (docks.lock ? hedgePrice(d, s) : 0) : 0;
  const wild = swinging(d, s.cur);
  return (
    <div className="td-card">
      <h2>
        {usd(s.value)} of {s.goods}
      </h2>
      <p className="td-line">
        {s.seller} sold them to {s.buyer} in {s.place}. {easy ? 'The seller wants the money now.' : SAYS.mood[s.mood] || 'The seller wants the money now.'}
      </p>
      {!easy && (
        <div className={cls('td-papers', s.fake && s.checked && 'bad', !s.checked && s.odd && 'odd')}>
          <span>
            <T id="papers">Papers</T> <b>{s.checking > 0 ? 'Checking...' : s.checked ? (s.fake ? 'Fake: no such cargo' : s.flawed ? 'Mistake found and fixed' : 'In order') : (s.odd ?? 'Not checked')}</b>
          </span>
          {!s.checked && (
            <button type="button" onClick={checkPapers} disabled={s.checking > 0 || !d.checks}>
              Check, {usd(CHECK_COST)} ({d.checks} left)
            </button>
          )}
        </div>
      )}
      <h3>Who should pay you back?</h3>
      <div className="td-ways">
        {METHOD_IDS.map((id, i) => (
          <button key={id} type="button" aria-pressed={m === id} className={cls(id, m === id && 'on')} onClick={() => pickMethod(id)}>
            {easy ? <i className={trust(s, id)} role="img" aria-label={LIGHT[trust(s, id)]} /> : <kbd>{i + 1}</kbd>}
            <span>
              <small>{METHODS[id].payer}</small>
              <b>{WHO[id].name(s)}</b>
              {WHO[id].says(s)}
            </span>
            <em>
              <b>+{usd(feeOf(d, id, docks.fee) * s.value)}</b>
              <small>{easy ? METHODS[id].easy : METHODS[id].name}</small>
            </em>
          </button>
        ))}
      </div>
      {!easy && (
        <div className="td-fees" role="group" aria-label="Your fee">
          <span>Your fee</span>
          {FEE_IDS.map((f) => (
            <button key={f} type="button" aria-pressed={docks.fee === f} className={cls(docks.fee === f && 'on')} onClick={() => pickFee(f)}>
              <b>{FEES[f].name}</b>
              <small>{Math.round(YES[s.mood][f] * 100)}% say yes</small>
            </button>
          ))}
        </div>
      )}
      {foreign(s) ? (
        <button type="button" className={cls('td-lock', docks.lock && 'on', wild && 'wild')} aria-pressed={docks.lock} onClick={toggleLock}>
          <i aria-hidden="true">{docks.lock ? '✓' : ''}</i>
          <span>
            <b>
              Lock the exchange rate, {usd(hedgePrice(d, s))}
            </b>
            Paid in {CURRENCIES[s.cur].name}, {wild ? 'which are swinging' : 'which are steady'}
          </span>
        </button>
      ) : (
        <p className="td-line">Paid in US dollars, so there is no exchange rate to worry about.</p>
      )}
      <div className="td-do">
        <button type="button" onClick={turnDown}>
          Turn it down
        </button>
        <button type="button" className="go" disabled={!m || short || s.checking > 0} onClick={sendShip}>
          {!m ? 'Pick who pays' : short ? 'Not enough money yet' : `Pay ${usd(advanceOf(s, m))}, earn ${usd(fee)}`}
        </button>
      </div>
    </div>
  );
}

function AtSea({ d }: { d: Dock }) {
  const list = atSea(d);
  return (
    <ul className="td-sea">
      {list.map((s) => {
        const loose = foreign(s) && !s.hedged;
        const now = s.fee + (loose ? s.value * (d.fx[s.cur].rate / s.rate - 1) : 0);
        return (
          <li key={s.id} className={cls(s.method!, s.troubled && 'trouble')}>
            <span>
              <b>{s.method === 'loan' ? s.seller : s.method === 'invoice' ? s.buyer : `${of(s.buyer)} bank`}</b> owes you {usd(advanceOf(s, s.method!))}
            </span>
            <small className={now < 0 ? 'bad' : ''}>
              {s.troubled ? 'Buyer in trouble' : now < 0 ? `the ${CURRENCIES[s.cur].short.toLowerCase()} fell, ${usd(now)} if paid now` : `${usd(now, true)} if paid now`}
            </small>
            <i>
              <u style={{ transform: `scaleX(${Math.min(1, s.t / s.voyage)})` }} />
            </i>
            {(loose && swinging(d, s.cur)) || s.troubled ? (
              <div>
                {loose && swinging(d, s.cur) && (
                  <button type="button" className="td-relock" onClick={() => lockAtSea(s.id)}>
                    Lock rate, {usd(hedgePrice(d, s))}
                  </button>
                )}
                {s.troubled && (
                  <button type="button" className="td-sell" onClick={() => sellAtSea(s.id)}>
                    Sell for {usd(advanceOf(s, s.method!) * RESALE)}
                  </button>
                )}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function Rates({ d }: { d: Dock }) {
  const list = (d.entry ? ['eur', 'real'] : ['eur', 'yen', 'real']) as Cur[];
  return (
    <ul className="td-fx" aria-label="Exchange rates">
      {list.map((c) => {
        const f = d.fx[c];
        const wild = f.mode !== 'steady';
        const lo = Math.min(...f.trail, f.rate) - 0.01;
        const hi = Math.max(...f.trail, f.rate) + 0.01;
        const pts = [...f.trail, f.rate].map((v, i, a) => `${(i / Math.max(1, a.length - 1)) * 60},${18 - ((v - lo) / (hi - lo)) * 16}`).join(' ');
        const pc = moved(d, c) * 100;
        return (
          <li key={c} className={cls(wild && 'wild')}>
            <span>
              <b>{CURRENCIES[c].short}</b>
              <small>{f.mode === 'crash' ? 'Crashing' : f.mode === 'rumour' ? 'Crash rumour' : wild ? 'Swinging' : 'Steady'}</small>
            </span>
            <svg viewBox="0 0 60 20" aria-hidden="true">
              <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="2" />
            </svg>
            <em className={pc < -0.5 ? 'bad' : pc > 0.5 ? 'good' : ''}>
              {pc > 0 ? '+' : ''}
              {pc.toFixed(1)}%
            </em>
          </li>
        );
      })}
    </ul>
  );
}

export function DocksHud() {
  const [, tick] = useState(0);
  const [term, setTerm] = useState<string | null>(null);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 150);
    const off = onAction((a) => {
      if (isPaused() || useFeedback.getState().warning) return;
      const s = picked();
      if (!s) return;
      if (a === 'jump') sendShip();
    });
    const keys = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || isPaused() || useFeedback.getState().warning || !picked()) return;
      const n = Number(e.key);
      if (n >= 1 && n <= 3) pickMethod(METHOD_IDS[n - 1]);
      else if (e.key.toLowerCase() === 'l') toggleLock();
      else if (e.key.toLowerCase() === 'c' && !docks.run?.entry) checkPapers();
      else if (e.key.toLowerCase() === 'x') turnDown();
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
  const d = docks.run;
  if (!d || !docks.ready || d.phase === 'over') return null;
  const s = picked();
  const waiting = docked(d);
  const made = profit(d);
  const def = term ? TERMS[term] : null;
  const seen = d.ships.filter((k) => k.state !== 'due').length;
  const say = performance.now() - docks.sayAt < 7000 ? docks.say : '';
  return (
    <TermCtx.Provider value={setTerm}>
      <div className="td" onClick={() => tick((n) => n + 1)} onPointerLeave={() => setTerm(null)}>
        <div className="td-top">
          <b>
            Ship {seen} of {d.ships.length}
          </b>
          <span>
            Profit <Roll purse className={made >= 0 ? 'good' : 'bad'} value={made} show={(v) => usd(v, true)} />
          </span>
          <span>
            {d.entry ? 'To lend' : 'Money to lend'} <b>{usd(d.cash)}</b>
          </span>
          <span className="td-out">
            {d.entry ? 'At sea' : <T id="sea">At sea</T>} <b>{usd(atSeaMoney(d))}</b>
          </span>
          <EdgeBadge edges={d.edges} />
          <SimHelp id={DOCKS} terms={TERMS} />
          <button type="button" onClick={leaveDocks}>
            Leave
          </button>
          <SimGoal id={DOCKS} />
        </div>
        <Rates d={d} />
        {(say || (!s && waiting.length > 0)) && (
          <p className={cls('td-say', say && docks.bad && 'bad')} role="status">
            {say || 'A ship is at the dock. Tap it to see the deal.'}
          </p>
        )}
        {waiting.length > 0 && (
          <ul className="td-list">
            {waiting.map((k) => (
              <li key={k.id}>
                <button type="button" className={cls(docks.pick === k.id && 'on')} onClick={() => openShip(k.id)}>
                  <b>{k.seller}</b>
                  <small>
                    {usd(k.value)} to {k.place}
                  </small>
                  {!d.entry && (
                    <i className={k.waited > k.patience * 0.65 ? 'bad' : ''}>
                      <u style={{ transform: `scaleX(${Math.max(0, 1 - k.waited / k.patience)})` }} />
                    </i>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
        {s && <Deal key={s.id} d={d} s={s} />}
        <AtSea d={d} />
        {def && s && (
          <p className="td-def">
            <b>{def[0]}.</b> {def[1]}
          </p>
        )}
      </div>
    </TermCtx.Provider>
  );
}

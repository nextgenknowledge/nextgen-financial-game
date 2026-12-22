'use client';
/** The Auction Room on paper: the catalogue with your valuation before each lot, the bidding itself, and how the deal turned out. */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { cls } from '@/ui/format';
import { onAction } from '@/engine/input';
import { isPaused } from '@/store/ui';
import { EdgeBadge } from './EdgeBadge';
import { CHECKS, CHECK_COST, CHECK_IDS, FEE, HURDLE, LOAN_RATE, YEARS, ask, avgComp, canBid, equityFor, loanOf, lotNow, myIrr, myValue, type Room } from '@/game/sims/auctionRoom';
import { auction, bid, gbp, leaveAuction, letGo, onward, runCheck, startBidding } from './auctionRun';
import { Roll } from './SimFeedback';
import { SimGoal, SimHelp } from './SimTutorial';

const TERMS: Record<string, [string, string]> = {
  ebitda: ['EBITDA', 'Profit before interest, tax and wear on equipment. Buyers use it because it does not depend on how the last owner financed the company.'],
  comps: ['What similar companies sold for', 'Each price divided by that company\'s EBITDA. Multiply your own EBITDA figure by a fair multiple to value the business.'],
  netdebt: ['Net debt', 'What the company already owes, less its cash. You are bidding for the shares, so the debt comes with them and has to come off your price.'],
  business: ['Enterprise value', 'The worth of the whole business, whoever financed it. Take off what it owes and you have the value of the shares.'],
  turns: ['Acquisition loan', `Borrowed against the company itself, at ${LOAN_RATE * 100}% a year (8% with the FX desk edge). Two turns means two years of EBITDA. It shrinks your own cheque, and lenders take over if profit stops covering interest.`],
  irr: ['IRR', `The return per year on your own money over the ${YEARS} years you will own it, if your view is right. The fund needs ${HURDLE * 100}%.`],
  curse: ['Winner\'s curse', 'Everyone bids from an estimate. The winner is often whoever guessed too high, so many buyers stop a little under their own number.'],
};
const TermCtx = createContext<(id: string | null) => void>(() => {});
function T({ id, children }: { id: string; children: ReactNode }) {
  const set = useContext(TermCtx);
  return (
    <button type="button" className="au-term" onPointerEnter={() => set(id)} onFocus={() => set(id)} onClick={() => set(id)}>
      {children}
    </button>
  );
}
const pc = (v: number) => (v <= -0.995 ? 'all lost' : `${(v * 100).toFixed(0)}%`);

function Slide({ label, value, show, min, max, step, set }: { label: ReactNode; value: number; show: string; min: number; max: number; step: number; set: (v: number) => void }) {
  return (
    <label className="au-slide">
      <span>
        {label}
        <b>{show}</b>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => set(+e.target.value)} />
    </label>
  );
}

function Catalogue({ s }: { s: Room }) {
  const l = lotNow(s);
  const v = s.view;
  const worth = myValue(s);
  const loan = loanOf(s);
  const price = Math.max(1, worth);
  const eq = equityFor(s, price);
  return (
    <div className="au-book">
      <section>
        <p className="au-lot">
          Lot {s.at + 1} of {s.lots.length}
        </p>
        <h2>{l.trade.name}</h2>
        <p className="au-line">{l.trade.line}</p>
        <dl>
          <div>
            <dt>
              {s.entry ? 'Profit last year, they say' : <T id="ebitda">EBITDA, last year</T>}
            </dt>
            <dd>{gbp(l.reported)}</dd>
          </div>
          <div>
            <dt>
              {s.entry ? 'What it owes' : <T id="netdebt">Net debt</T>}
            </dt>
            <dd>{gbp(l.netDebt)}</dd>
          </div>
          <div>
            <dt>Usual growth in this trade</dt>
            <dd>{(l.trade.growth * 100).toFixed(1)}% a year</dd>
          </div>
        </dl>
        <h3>
          {s.entry ? 'What others like it sold for' : <T id="comps">Recent sales</T>}
        </h3>
        <ul className="au-comps">
          {l.comps.map((c, i) => (
            <li key={i}>
              <span>{l.trade.comps[i]}</span>
              <b>{c.toFixed(1)}{s.entry ? ' years of profit' : 'x'}</b>
            </li>
          ))}
        </ul>
        <h3>Ask your advisers, {gbp(CHECK_COST)} each{s.edges.includes('shop-floor') && !s.checked.length ? ' (your first is free)' : ''}</h3>
        <div className="au-checks">
          {CHECK_IDS.map((id) => {
            const f = s.checked.includes(id) ? l.findings.find((k) => k.id === id)! : null;
            return f ? (
              <p key={id} className={f.bad ? 'bad' : 'fine'}>
                <b>{s.entry ? EASY_CHECKS[id] : CHECKS[id].name}.</b> {f.text}
              </p>
            ) : (
              <button key={id} type="button" onClick={() => runCheck(id)}>
                <b>{s.entry ? EASY_CHECKS[id] : CHECKS[id].name}</b>
                <span>{CHECKS[id].asks}</span>
              </button>
            );
          })}
        </div>
      </section>
      {s.entry ? <EasyValue s={s} /> : <section className="au-sheet">
        <h3>Your valuation</h3>
        <Slide label="EBITDA you believe" value={v.ebitda} show={gbp(v.ebitda)} min={Math.round(l.reported * 6) / 10} max={Math.round(l.reported * 11) / 10} step={0.1} set={(n) => (v.ebitda = n)} />
        <Slide label={`Multiple you would pay (average ${avgComp(l).toFixed(1)}x)`} value={v.multiple} show={`${v.multiple.toFixed(1)}x`} min={3} max={16} step={0.1} set={(n) => (v.multiple = n)} />
        <Slide label="Other debts you found" value={v.extra} show={gbp(v.extra)} min={0} max={12} step={0.1} set={(n) => (v.extra = n)} />
        {s.rank.debt && <Slide label={<T id="turns">Loan to buy it</T>} value={v.turns} show={v.turns ? `${v.turns.toFixed(1)} turns, ${gbp(loan)}` : 'None'} min={0} max={6} step={0.5} set={(n) => (v.turns = n)} />}
        <table>
          <tbody>
            <tr>
              <th scope="row">
                <T id="business">The whole business</T>
              </th>
              <td>{gbp(v.ebitda * v.multiple)}</td>
            </tr>
            <tr>
              <th scope="row">Less what it owes</th>
              <td>-{gbp(l.netDebt + v.extra)}</td>
            </tr>
            <tr className="sum">
              <th scope="row">Your walk-away price</th>
              <td>{gbp(worth)}</td>
            </tr>
          </tbody>
        </table>
        <p className="au-note">
          Paying that takes {gbp(eq)} of the fund&apos;s {gbp(s.cash)}, with {FEE * 100}% fees, and should return <b>{pc(myIrr(s, price))}</b> a year (<T id="irr">IRR</T>). Pay a tenth less and it is <b>{pc(myIrr(s, price * 0.9))}</b>.
        </p>
        <button type="button" className="au-go" onClick={startBidding}>
          Open the bidding
        </button>
      </section>}
    </div>
  );
}

const EASY_CHECKS = { earnings: 'Check the profits', customers: 'Talk to customers', liabilities: 'Look for hidden debts' } as const;
/** Entry: the valuation worked out for you, with what each problem took off. */
function EasyValue({ s }: { s: Room }) {
  const l = lotNow(s);
  const v = s.view;
  const worth = myValue(s);
  const plain = Math.max(0, l.reported * avgComp(l) - l.netDebt);
  const found = s.checked.filter((id) => l.findings.find((f) => f.id === id)!.bad).length;
  return (
    <section className="au-sheet">
      <h3>What is it worth?</h3>
      <table>
        <tbody>
          <tr>
            <th scope="row">Yearly profit</th>
            <td>{gbp(v.ebitda)}</td>
          </tr>
          <tr>
            <th scope="row">Companies like it sell for</th>
            <td>{v.multiple.toFixed(1)} years of profit</td>
          </tr>
          <tr>
            <th scope="row">Less what it owes</th>
            <td>-{gbp(l.netDebt + v.extra)}</td>
          </tr>
        </tbody>
      </table>
      <div className={cls('au-most', found > 0 && 'down')}>
        <span>The most you should pay</span>
        <b>
          {found > 0 && <s>{gbp(plain)}</s>} {gbp(worth)}
        </b>
        <small>{found ? `${found} ${found === 1 ? 'problem' : 'problems'} found, so it is worth less` : s.checked.length === 3 ? 'Every check came back clean' : 'Checks may bring this down'}</small>
      </div>
      <button type="button" className="au-go" onClick={startBidding}>
        Open the bidding
      </button>
    </section>
  );
}

function Bidding({ s }: { s: Room }) {
  const l = lotNow(s);
  const next = ask(s);
  const worth = myValue(s);
  const over = next > worth;
  const mine = s.holder === -1;
  const can = canBid(s);
  return (
    <div className="au-bar">
      <div className="au-now">
        <span>{s.holder === null ? 'Asking' : mine ? 'Your bid' : l.rivals[s.holder].name}</span>
        <b>{gbp(s.bid)}</b>
      </div>
      <div className="au-track" aria-hidden="true">
        <i>
          <em style={{ width: `${Math.min(100, (s.bid / (worth * 1.5 || 1)) * 100)}%` }} className={cls(s.bid > worth && 'over')} />
          <u />
        </i>
        <span>
          Your walk-away price, <b>{gbp(worth)}</b>
        </span>
        <span className={cls(over && 'bad')}>
          {over ? 'Past your number. ' : ''}{s.entry ? (over ? 'You would be overpaying.' : <>The next bid is <b>{gbp(worth - next)}</b> under it</>) : <>At {gbp(next)} you expect <b>{pc(myIrr(s, next))}</b> a year</>}
        </span>
      </div>
      <button type="button" className={cls('au-bid', over && 'over')} disabled={!can} onPointerDown={(e) => e.preventDefault()} onClick={bid}>
        <b>{mine ? 'You lead' : s.passed ? 'You are out' : `Bid ${gbp(next)}`}</b>
        <small>{mine ? 'Wait for the hammer' : s.passed ? '' : can ? 'Space' : 'Not enough cash'}</small>
      </button>
      <button type="button" className="au-pass" disabled={mine || s.passed} onClick={letGo}>
        Let it go
      </button>
    </div>
  );
}

const BRIDGE = [
  ['growth', 'Profit growth'],
  ['multiple', 'Price multiple'],
  ['cash', 'Cash paid into debt'],
] as const;

function Result({ s }: { s: Room }) {
  const d = s.deals[s.deals.length - 1];
  const l = d.lot;
  const missed = l.findings.filter((f) => f.bad && !s.checked.includes(f.id));
  const top = Math.max(0.1, ...BRIDGE.map(([k]) => Math.abs(d.bridge[k])));
  const last = s.at + 1 >= s.lots.length;
  return (
    <div className="au-book au-result">
      <section>
        <p className="au-lot">{d.won ? `You bought it for ${gbp(d.price)}` : `${d.rival} paid ${gbp(d.price)}`}</p>
        <h2>{l.trade.name}</h2>
        <p className="au-line">
          The shares were worth about <b>{gbp(l.worth)}</b> that day, so {d.price > l.worth * 1.02 ? `${d.won ? 'you' : 'they'} overpaid by ${gbp(d.price - l.worth)}. That is the ` : d.price < l.worth * 0.98 ? `${d.won ? 'you got' : 'they got'} a bargain.` : 'the price was about right.'}
          {d.price > l.worth * 1.02 && <T id="curse">winner&apos;s curse</T>}
          {d.price > l.worth * 1.02 && '.'}
        </p>
        <p className={cls('au-verdict', d.good ? 'good' : 'bad')}>{d.won ? (d.good ? `Good call. It beat the ${HURDLE * 100}% a year target.` : `It fell short of the ${HURDLE * 100}% a year target.`) : d.good ? 'Good call. At that price it would not have paid.' : 'One that got away. It would have paid, even at that price.'}</p>
        {missed.length > 0 && <h3>What a check would have found</h3>}
        {missed.map((f) => (
          <p key={f.id} className="au-missed">
            <b>{s.entry ? EASY_CHECKS[f.id] : CHECKS[f.id].name}.</b> {f.text}
          </p>
        ))}
      </section>
      <section className="au-sheet">
        <h3>
          {d.won ? 'Five years later' : 'If you had bought it at that price, without a loan'}
        </h3>
        <div className="au-big">
          <div>
            <span>{d.won ? 'You put in' : 'Put in'}</span>
            <b>{gbp(d.equity)}</b>
          </div>
          <div>
            <span>You got back</span>
            <b>{gbp(d.proceeds)}</b>
          </div>
          <div>
            {s.entry ? <span>Each year</span> : <T id="irr">IRR</T>}
            <b className={d.irr > HURDLE ? 'good' : 'bad'}>{pc(d.irr)}</b>
          </div>
        </div>
        {d.failed ? (
          <p className="au-note">Profit stopped covering the interest on {gbp(d.loan)} of loans, so the lenders took the company and your money was gone.</p>
        ) : (
          <>
            <h3>Where the return came from</h3>
            <ul className="au-bridge">
              {BRIDGE.map(([k, label]) => (
                <li key={k}>
                  <span>{label}</span>
                  <i>
                    <em className={d.bridge[k] < 0 ? 'bad' : 'good'} style={{ width: `${(Math.abs(d.bridge[k]) / top) * 50}%`, [d.bridge[k] < 0 ? 'right' : 'left']: '50%' }} />
                  </i>
                  <b>{gbp(d.bridge[k], true)}</b>
                </li>
              ))}
            </ul>
          </>
        )}
        <button type="button" className="au-go" onClick={onward}>
          {last ? 'Close the fund' : `Next lot: ${s.lots[s.at + 1].trade.name}`}
        </button>
      </section>
    </div>
  );
}

export function AuctionHud() {
  const [, tick] = useState(0);
  const [term, setTerm] = useState<string | null>(null);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 100);
    const off = onAction((a) => {
      if (a === 'jump' && !isPaused() && auction.run?.phase === 'auction') bid();
    });
    return () => {
      clearInterval(id);
      off();
    };
  }, []);
  const s = auction.run;
  if (!s || s.phase === 'over' || !auction.ready) return null;
  const bump = () => tick((n) => n + 1);
  const def = term ? TERMS[term] : null;
  return (
    <TermCtx.Provider value={setTerm}>
      <div className={cls('au', s.phase)} onClick={bump} onInput={bump} onPointerLeave={() => setTerm(null)}>
        <div className="au-top">
          <b>{s.rank.name}</b>
          <span>
            Fund cash <Roll purse value={s.cash} show={gbp} />
          </span>
          <span>
            Bought <b>{s.deals.filter((d) => d.won).length}</b>
          </span>
          <span>
            Good calls <b>{s.deals.filter((d) => d.good).length}</b>
          </span>
          <EdgeBadge edges={s.edges} />
          <SimHelp id="auction-room" terms={TERMS} />
          <button type="button" onClick={leaveAuction}>
            Leave
          </button>
          <SimGoal id="auction-room" />
        </div>
        {s.phase === 'book' && <Catalogue s={s} />}
        {s.phase === 'auction' && (
          <>
            <p className="au-call" role="status">
              {auction.call}
            </p>
            <Bidding s={s} />
          </>
        )}
        {s.phase === 'result' && <Result s={s} />}
        {def && s.phase !== 'auction' && (
          <p className="au-def">
            <b>{def[0]}.</b> {def[1]}
          </p>
        )}
      </div>
    </TermCtx.Provider>
  );
}

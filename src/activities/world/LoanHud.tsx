'use client';
/** The Loan Desk on paper: the borrower's form and documents, your worksheet, and the ledger five years on. */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { cls } from '@/ui/format';
import { isPaused } from '@/store/ui';
import { EdgeBadge } from './EdgeBadge';
import { ASKS, ASK_IDS, FUNDING, fundingOf, questionsOf, RATE_MAX, RATE_MIN, dti, estimate, expected, lent, light, lossShare, now, payment, profit, soundCalls, usd, type Desk } from '@/game/sims/loanDesk';
import { Roll } from './SimFeedback';
import { ask, callNext, closeBank, copyFigure, decideLoan, earned, forecast, loan, passYear, setRate } from './loanRun';
import { SimGoal, SimHelp } from './SimTutorial';

const TERMS: Record<string, [string, string]> = {
  dti: ['Debt-to-income', 'All monthly debt payments, with this loan, divided by monthly pay. Over about 40%, people start missing payments.'],
  risk: ['Chance they stop paying', 'An estimate from the figures on your worksheet and the answers you have heard. Wrong figures give a wrong estimate.'],
  worth: ['Expected profit', `Interest above what the bank pays savers (${FUNDING * 100}%, or 2.5% with Cheap deposits), less what it loses on average when people stop paying.`],
  score: ['Credit score', 'From 300 to 850, built from how someone has handled debt before. Under about 620, many lenders say no.'],
  backed: ['Collateral', 'Something the bank can take and sell if the loan is not repaid, so it loses less.'],
};
const TermCtx = createContext<(id: string | null) => void>(() => {});
function T({ id, children }: { id: string; children: ReactNode }) {
  const set = useContext(TermCtx);
  return (
    <button type="button" className="ln-term" onPointerEnter={() => set(id)} onFocus={() => set(id)} onClick={() => set(id)}>
      {children}
    </button>
  );
}
const pct = (v: number, d = 0) => `${(v * 100).toFixed(d)}%`;

function Papers({ d }: { d: Desk }) {
  const b = now(d);
  const s = d.sheet;
  return (
    <div className="ln-papers">
      <section className="ln-form">
        <h3>Application</h3>
        <p className="ln-name">{b.name}</p>
        <dl>
          <div>
            <dt>Work</dt>
            <dd>{b.job}</dd>
          </div>
          <div>
            <dt>Asks for</dt>
            <dd>{usd(b.amount)}</dd>
          </div>
          <div>
            <dt>Monthly pay</dt>
            <dd>{usd(b.saidPay)}</dd>
          </div>
          <div>
            <dt>Monthly debts</dt>
            <dd>{usd(b.saidDebts)}</dd>
          </div>
          <div>
            <dt>
              <T id="backed">Collateral</T>
            </dt>
            <dd>{b.backed ?? 'none'}</dd>
          </div>
        </dl>
      </section>
      <section className="ln-stub">
        <h3>Pay record</h3>
        <dl>
          <div>
            <dt>In this job</dt>
            <dd>{b.tenure < 1 ? `${Math.max(1, Math.round(b.tenure * 12))} months` : `${b.tenure.toFixed(1)} years`}</dd>
          </div>
        </dl>
        <button type="button" className={cls('ln-fig', s.paySeen && 'used')} onClick={() => copyFigure('pay')}>
          <span>Paid each month</span>
          <b>{usd(b.pay)}</b>
          <small>{s.paySeen ? 'On your worksheet' : 'Tap to use'}</small>
        </button>
      </section>
      <section className="ln-report">
        <h3>Credit report</h3>
        <dl>
          <div>
            <dt>
              <T id="score">Score</T>
            </dt>
            <dd className={b.score >= 700 ? 'good' : b.score < 620 ? 'bad' : ''}>{b.score}</dd>
          </div>
          <div>
            <dt>Late payments</dt>
            <dd>{b.late || 'none'}</dd>
          </div>
        </dl>
        <button type="button" className={cls('ln-fig', s.debtsSeen && 'used')} onClick={() => copyFigure('debts')}>
          <span>Debts each month</span>
          <b>{usd(b.debts)}</b>
          <small>{s.debtsSeen ? 'On your worksheet' : 'Tap to use'}</small>
        </button>
      </section>
      <section className="ln-bank">
        <h3>Savings account</h3>
        <p className="ln-name">{usd(b.savings)}</p>
        <p>{(b.savings / b.pay).toFixed(1)} months of pay</p>
      </section>
    </div>
  );
}

const LIGHTS = { green: ['Safe enough', 'This loan should earn the bank money.'], yellow: ['Could go either way', 'It might earn a little, or lose a little.'], red: ['Too risky', 'The bank would probably lose money.'] } as const;
/** Entry: the rate is set, so the sheet is the real figures, one light and yes or no. */
function EasySheet({ d }: { d: Desk }) {
  const b = now(d);
  const s = d.sheet;
  const l = light(d);
  const share = dti(s.debts, s.pay, payment(b.amount, s.rate));
  const risk = estimate(d);
  return (
    <div className="ln-sheet easy">
      <h3>Should the bank lend {usd(b.amount)}?</h3>
      <dl>
        <div>
          <dt>They earn each month</dt>
          <dd>
            {usd(s.pay)} <small>{s.paySeen ? 'checked' : 'they say'}</small>
          </dd>
        </div>
        <div>
          <dt>They already owe each month</dt>
          <dd>
            {usd(s.debts)} <small>{s.debtsSeen ? 'checked' : 'they say'}</small>
          </dd>
        </div>
        <div>
          <dt>Pay that would go to debts</dt>
          <dd className={share > 0.43 ? 'bad' : share < 0.33 ? 'good' : ''}>{pct(share)}</dd>
        </div>
        <div>
          <dt>Chance they stop paying</dt>
          <dd className={risk > 0.22 ? 'bad' : risk < 0.1 ? 'good' : ''}>{Math.max(1, Math.round(risk * 100))} in 100</dd>
        </div>
      </dl>
      <div className={cls('ln-light', l)}>
        <i aria-hidden="true" />
        <span>
          <b>{LIGHTS[l][0]}</b>
          {!s.paySeen || !s.debtsSeen ? 'Check the papers: this may change.' : LIGHTS[l][1]}
        </span>
      </div>
      <div className="ln-do">
        <button type="button" className="go" onClick={() => decideLoan(true)}>
          Lend the money
        </button>
        <button type="button" onClick={() => decideLoan(false)}>
          Say no
        </button>
      </div>
    </div>
  );
}

function Worksheet({ d }: { d: Desk }) {
  const b = now(d);
  const s = d.sheet;
  const monthly = payment(b.amount, s.rate);
  const ratio = dti(s.debts, s.pay, monthly);
  const risk = estimate(d);
  const worth = expected(b, s.rate, risk, fundingOf(d));
  return (
    <div className="ln-sheet">
      <h3>Your worksheet</h3>
      <dl>
        <div>
          <dt>Pay</dt>
          <dd>
            {usd(s.pay)} <small>{s.paySeen ? 'from the pay record' : 'from the form'}</small>
          </dd>
        </div>
        <div>
          <dt>Debts</dt>
          <dd>
            {usd(s.debts)} <small>{s.debtsSeen ? 'from the credit report' : 'from the form'}</small>
          </dd>
        </div>
        <div>
          <dt>This loan</dt>
          <dd>{usd(monthly)} a month</dd>
        </div>
        <div>
          <dt>
            <T id="dti">Debt-to-income</T>
          </dt>
          <dd className={ratio > 0.43 ? 'bad' : ratio < 0.33 ? 'good' : ''}>{pct(ratio)}</dd>
        </div>
        <div>
          <dt>
            <T id="risk">Chance they stop paying</T>
          </dt>
          <dd className={risk > 0.22 ? 'bad' : risk < 0.1 ? 'good' : ''}>{pct(risk)}</dd>
        </div>
        <div>
          <dt>
            <T id="worth">Expected profit</T>
          </dt>
          <dd className={worth > 0 ? 'good' : 'bad'}>{usd(worth)}</dd>
        </div>
      </dl>
      <label className="ln-rate">
        <span>
          Interest rate <b>{pct(s.rate, 1)}</b>
        </span>
        <input type="range" min={RATE_MIN} max={RATE_MAX} step={0.005} value={s.rate} onChange={(e) => setRate(+e.target.value)} />
      </label>
      <p className="ln-note">
        If they stop paying, the bank loses about {pct(lossShare(b))} of what is left. Ask too much and they may go to another bank.
      </p>
      <div className="ln-do">
        <button type="button" className="go" onClick={() => decideLoan(true)}>
          Offer {pct(s.rate, 1)}
        </button>
        <button type="button" onClick={() => decideLoan(false)}>
          Turn down
        </button>
      </div>
    </div>
  );
}

function Reply({ d }: { d: Desk }) {
  const k = d.rulings[d.rulings.length - 1];
  const b = k.b;
  const hid = [b.saidPay > b.pay && `pay was ${usd(b.pay)}, not ${usd(b.saidPay)}`, b.saidDebts < b.debts && `debts were ${usd(b.debts)}, not ${usd(b.saidDebts)}`].filter(Boolean);
  return (
    <div className="ln-sheet">
      <h3>{k.kind === 'lent' ? `Lent ${usd(b.amount)} at ${pct(k.rate, 1)}` : k.kind === 'walked' ? `${b.name} walked out` : 'Turned down'}</h3>
      <p className={cls('ln-verdict', k.sound ? 'good' : 'bad')}>
        {k.sound ? 'A sound decision.' : k.kind === 'lent' ? (k.worth > 0 ? 'Worth lending, but at a poor price.' : 'The rate does not cover the risk.') : k.kind === 'walked' ? 'Your rate was too high for them.' : 'This one was worth lending to.'}
      </p>
      {hid.length > 0 && <p>The form was wrong: {hid.join(', and ')}.</p>}
      {k.kind === 'lent' && (
        <p>
          The real chance of not being repaid is about <b>{pct(k.risk)}</b>.
        </p>
      )}
      <p>
        {d.entry ? (
          k.kind === 'lent' ? null : k.ideal.rate === null ? 'At the bank\'s rate, this loan would have lost money on average.' : <>This loan was worth about {usd(k.ideal.worth)} to the bank on average.</>
        ) : k.ideal.rate === null ? 'No rate they would accept covers the risk.' : (
          <>
            The best rate was about <b>{pct(k.ideal.rate, 1)}</b>, worth {usd(k.ideal.worth)} to the bank on average.
          </>
        )}
      </p>
      <div className="ln-do">
        <button type="button" className="go" onClick={callNext}>
          {d.at + 1 >= d.people.length ? 'Close for the day' : 'Call the next person'}
        </button>
      </div>
    </div>
  );
}

function Ledger({ d }: { d: Desk }) {
  // One year a second, so you watch the loans pay or stop
  const year = loan.year;
  useEffect(() => {
    if (year >= 5) return;
    const t = setInterval(() => !isPaused() && passYear(), 1300);
    return () => clearInterval(t);
  }, [year]);
  const p = profit(d);
  const loans = lent(d);
  return (
    <div className="ln-ledger">
      <h2>{year < 5 ? `Year ${Math.max(1, year)}` : 'Five years later'}</h2>
      {d.rank.slump > 0 && year >= 2 && <p>{d.recession ? 'A recession came in the second year, and more people lost work.' : 'The economy stayed steady.'}</p>}
      <table>
        <thead>
          <tr>
            <th scope="col">Borrower</th>
            <th scope="col">Loan</th>
            <th scope="col">Risk</th>
            <th scope="col">What happened</th>
            <th scope="col">Bank&apos;s result</th>
          </tr>
        </thead>
        <tbody>
          {loans.map((k) => {
            const bad = k.failed > 0 && year >= k.failed;
            return (
              <tr key={k.b.name} className={cls(bad && 'bad')}>
                <th scope="row">{k.b.name}</th>
                <td>
                  {usd(k.b.amount)} at {pct(k.rate, 1)}
                </td>
                <td>{pct(k.risk)}</td>
                <td>{bad ? `Stopped paying in year ${k.failed}` : year >= 5 ? 'Paid in full' : 'Paying'}</td>
                <td>{bad || year >= 5 ? <b className={k.profit >= 0 ? 'good' : 'bad'}>{usd(k.profit)}</b> : ''}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!loans.length && <p>You made no loans.</p>}
      {year >= 5 && (
        <div className="ln-total">
          <p>
            The bank {p >= 0 ? 'made' : 'lost'} <b className={p >= 0 ? 'good' : 'bad'}>{usd(Math.abs(p))}</b>. {soundCalls(d)} of your {d.people.length} decisions were sound.
          </p>
          <button type="button" onClick={closeBank}>
            Finish
          </button>
        </div>
      )}
    </div>
  );
}

export function LoanHud() {
  const [, tick] = useState(0);
  const [term, setTerm] = useState<string | null>(null);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 120);
    return () => clearInterval(id);
  }, []);
  const d = loan.run;
  if (!d || !loan.ready || d.phase === 'over') return null;
  const def = term ? TERMS[term] : null;
  const left = questionsOf(d) - d.asked.length;
  return (
    <TermCtx.Provider value={setTerm}>
      <div className="ln" onClick={() => tick((n) => n + 1)} onInput={() => tick((n) => n + 1)} onPointerLeave={() => setTerm(null)}>
        <div className="ln-top">
          <b>{d.rank.name}</b>
          <EdgeBadge edges={d.edges} />
          <span>
            Borrower <b>{Math.min(d.at + 1, d.people.length)}</b> of {d.people.length}
          </span>
          <span>
            Loans made <b>{lent(d).length}</b>
          </span>
          <span>
            {d.phase === 'years' ? 'Profit' : 'Expected profit'} <Roll purse value={d.phase === 'years' ? earned(d, loan.year) : forecast(d)} show={usd} />
          </span>
          <SimHelp id="loan-desk" terms={TERMS} />
          <button type="button" onClick={closeBank}>
            Leave
          </button>
          <SimGoal id="loan-desk" />
        </div>
        {loan.says && d.phase !== 'years' && (
          <p className="ln-says" role="status">
            {loan.says}
          </p>
        )}
        {d.phase === 'meet' && loan.seated && (
          <>
            <div className="ln-asks">
              <span>
                {left} {left === 1 ? 'question' : 'questions'} left
              </span>
              {ASK_IDS.map((q) => (
                <button key={q} type="button" disabled={d.asked.includes(q) || left < 1} onClick={() => ask(q)}>
                  {ASKS[q]}
                </button>
              ))}
            </div>
            <Papers key={d.at} d={d} />
            {d.entry ? <EasySheet d={d} /> : <Worksheet d={d} />}
          </>
        )}
        {d.phase === 'reply' && <Reply d={d} />}
        {d.phase === 'years' && <Ledger d={d} />}
        {def && d.phase === 'meet' && (
          <p className="ln-def">
            <b>{def[0]}.</b> {def[1]}
          </p>
        )}
      </div>
    </TermCtx.Provider>
  );
}

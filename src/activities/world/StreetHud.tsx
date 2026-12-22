'use client';
/** Seed Street on paper: the startup you are looking at, the year's choices, and the fund so far. */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { cls } from '@/ui/format';
import { ASKS, ASK_IDS, CHEQUES, FUND, YEARS, answer, backed, marks, multiple, payout, pitchLight, pitching, type AskId, type Startup, type Street } from '@/game/sims/ventureFund';
import { askFounder, cheque, choose, endYear, leaveStreet, onNextYear, settleChoice, street, usd } from './streetRun';
import { Roll } from './SimFeedback';
import { SimGoal, SimHelp } from './SimTutorial';
import { EdgeBadge } from './EdgeBadge';

const TERMS: Record<string, [string, string]> = {
  arr: ['Yearly sales', 'Recurring revenue: what current customers will pay over the next year if nothing changes.'],
  post: ['Post-money valuation', 'What the whole company is worth once the new money is in. Your cheque divided by this is the share you own.'],
  dilute: ['Dilution', 'New shares are created for new investors, so your slice gets smaller. Putting in your part (pro rata) keeps it the same size.'],
  pref: ['Liquidation preference', 'Investors get their money back first if a company sells cheaply. In a big sale you take your share instead, because it is worth more.'],
  mood: ['Money market', 'How easily startups can raise. When money is scarce, valuations fall and weak companies cannot find anyone to fund them.'],
  x: ['Fund multiple', 'Cash plus what your shares are worth, divided by what investors gave you. Good venture funds return 3x or more.'],
};
const TermCtx = createContext<(id: string | null) => void>(() => {});
function T({ id, children }: { id: string; children: ReactNode }) {
  const set = useContext(TermCtx);
  return (
    <button type="button" className="ss-term" onPointerEnter={() => set(id)} onFocus={() => set(id)} onClick={() => set(id)}>
      {children}
    </button>
  );
}
const pct = (v: number) => `${(v * 100).toFixed(v < 0.1 ? 1 : 0)}%`;
const moodWord = (m: number) => (m > 1.2 ? 'Easy money' : m < 0.82 ? 'Money is scarce' : 'Normal');

function Spark({ f }: { f: Startup }) {
  const h = f.history;
  if (h.length < 2) return null;
  const top = Math.max(...h) * 1.08;
  const at = (v: number, i: number) => `${(i / (h.length - 1)) * 236 + 2},${58 - (v / top) * 52}`;
  return (
    <svg className="ss-spark" viewBox="0 0 240 62" role="img" aria-label={`Yearly sales: ${h.map((v) => usd(v)).join(', ')}`}>
      <line x1="0" x2="240" y1="59" y2="59" />
      <polyline points={h.map(at).join(' ')} />
      {h.map((v, i) => {
        const [x, y] = at(v, i).split(',');
        return <circle key={i} cx={x} cy={y} r="2.8" />;
      })}
    </svg>
  );
}

const EASY_ASKS: Record<AskId, string> = { unit: 'Do you make money on each customer?', stay: 'Do customers stay with you?', burn: 'How fast are you spending cash?' };
const EASY_ANSWERS: Record<AskId, Record<'good' | 'mid' | 'bad', string>> = {
  unit: { good: 'Yes. Each customer brings in far more than it costs to find them.', mid: 'A little. Finding new customers is expensive.', bad: 'No. Finding a customer costs almost as much as they pay.' },
  stay: { good: 'They stay, and they buy more every year.', mid: 'Some stay and some leave.', bad: 'Many of them leave within a year.' },
  burn: { good: 'Slowly. The money you give will last.', mid: 'At a normal speed for a startup.', bad: 'Very fast. The money may run out soon.' },
};
function Pitch({ s, f }: { s: Street; f: Startup }) {
  return (
    <>
      <dl>
        <div>
          <dt>
            <T id="arr">Yearly sales</T>
          </dt>
          <dd>{usd(f.arr)}</dd>
        </div>
        <div>
          <dt>{s.entry ? 'They say they grew' : 'Growth last year, says the deck'}</dt>
          <dd>{pct(f.shown)}</dd>
        </div>
        <div>
          <dt>Raising</dt>
          <dd>
            {s.entry ? `${usd(f.raise)}, whole company worth ${usd(f.post)}` : <>{usd(f.raise)} at {usd(f.post)} <T id="post">post-money</T></>}
          </dd>
        </div>
      </dl>
      <h3>
        Ask the founder <small>{s.hours} {s.hours === 1 ? 'hour' : 'hours'} left this year</small>
      </h3>
      <div className="ss-asks">
        {ASK_IDS.map((a) => {
          const got = f.asked.includes(a) ? answer(f, a) : null;
          return got ? (
            <p key={a} className={got.tone}>
              {s.entry ? EASY_ANSWERS[a][got.tone] : got.text}
            </p>
          ) : (
            <button key={a} type="button" disabled={s.hours < 1} onClick={() => askFounder(a)}>
              <b>{s.entry ? EASY_ASKS[a] : ASKS[a].name}</b>
              {!s.entry && <span>{ASKS[a].asks}</span>}
            </button>
          );
        })}
      </div>
      {s.entry && pitchLight(f) && (
        <p className={cls('ss-light', pitchLight(f))}>
          <i aria-hidden="true" />
          {{ green: 'Looks promising so far', yellow: 'Mixed answers so far', red: 'Warning signs so far' }[pitchLight(f)!]}
        </p>
      )}
      <h3>Your cheque</h3>
      <div className="ss-cheques" role="group" aria-label="Cheque size">
        {[0, ...CHEQUES].map((c) => (
          <button key={c} type="button" aria-pressed={f.paid === c} className={cls(f.paid === c && 'on')} disabled={c > s.cash + f.paid} onClick={() => cheque(c)}>
            <b>{c ? usd(c) : 'Pass'}</b>
            <small>{c ? `owns ${pct(c / f.post)}` : 'no cheque'}</small>
          </button>
        ))}
      </div>
    </>
  );
}

function Holding({ f }: { f: Startup }) {
  const gone = f.status === 'dead' || f.status === 'sold';
  return (
    <>
      <Spark f={f} />
      <dl>
        <div>
          <dt>
            <T id="arr">Yearly sales</T>
          </dt>
          <dd>
            {usd(f.arr)}, {f.grew >= 0 ? 'up' : 'down'} {pct(Math.abs(f.grew))}
          </dd>
        </div>
        {f.paid > 0 && (
          <div>
            <dt>You put in</dt>
            <dd>{usd(f.paid)}</dd>
          </div>
        )}
        {f.paid > 0 && (
          <div>
            <dt>{gone ? 'You got back' : `Your ${pct(f.own)} is worth`}</dt>
            <dd>{usd(gone ? f.back : payout(f, f.value))}</dd>
          </div>
        )}
        {!gone && (
          <div>
            <dt>Cash left at this pace</dt>
            <dd>{f.cash <= 0 ? 'none' : f.cash / f.burn > 4 ? 'over 4 years' : `${Math.max(1, Math.round((f.cash / f.burn) * 12))} months`}</dd>
          </div>
        )}
      </dl>
      {f.paid === 0 && <p className="ss-note">You passed on this one.</p>}
    </>
  );
}

function Choice({ s, f }: { s: Street; f: Startup }) {
  const d = s.queue[0];
  if (d.kind === 'raise') {
    const post = d.pre + d.raise;
    const can = s.cash >= d.yours;
    return (
      <>
        <Holding f={f} />
        <p className="ss-ask">
          {f.name} is raising {usd(d.raise)} at {usd(d.pre)} before the money. {d.down ? 'That is less than last time, which is a warning.' : ''}
        </p>
        <div className="ss-choice">
          <button type="button" className="go" disabled={!can} onClick={() => settleChoice(true)}>
            <b>Put in {usd(d.yours)}</b>
            <small>{can ? `Keep your ${pct(f.own)}` : 'Not enough cash left'}</small>
          </button>
          <button type="button" onClick={() => settleChoice(false)}>
            <b>Sit this round out</b>
            <small>Your share falls to {pct((f.own * d.pre) / post)}</small>
          </button>
        </div>
        <p className="ss-note">
          Read about <T id="dilute">dilution</T>.
        </p>
      </>
    );
  }
  return (
    <>
      <Holding f={f} />
      <p className="ss-ask">
        A bigger company offers {usd(d.price)} for all of {f.name}. It looks worth about {usd(f.value)} today.
      </p>
      <div className="ss-choice">
        <button type="button" className="go" onClick={() => settleChoice(true)}>
          <b>Sell, take {usd(d.yours)}</b>
          <small>{(d.yours / f.paid).toFixed(1)}x what you put in</small>
        </button>
        <button type="button" onClick={() => settleChoice(false)}>
          <b>Keep it</b>
          <small>It could grow, or run dry</small>
        </button>
      </div>
      <p className="ss-note">
        You are paid by your <T id="pref">preference or your share</T>, whichever is more.
      </p>
    </>
  );
}

export function StreetHud() {
  const [, tick] = useState(0);
  const [term, setTerm] = useState<string | null>(null);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 120);
    return () => clearInterval(id);
  }, []);
  const s = street.run;
  if (!s || !street.ready || s.phase === 'over') return null;
  const f = street.pick === null ? null : s.firms[street.pick];
  const open = pitching(s);
  const x = multiple(s);
  const def = term ? TERMS[term] : null;
  return (
    <TermCtx.Provider value={setTerm}>
      <div className="ss" onClick={() => tick((n) => n + 1)} onPointerLeave={() => setTerm(null)}>
        <div className="ss-top">
          <b>
            Year {s.year} of {YEARS}
          </b>
          <span>
            Cash <Roll purse value={s.cash} show={usd} />
          </span>
          <span>
            Shares worth <b>{usd(marks(s))}</b>
          </span>
          <span>
            {s.entry ? 'Every $1 is now' : <T id="x">Fund</T>} <b className={x >= 1 ? 'good' : 'bad'}>{s.entry ? `$${x.toFixed(2)}` : `${x.toFixed(2)}x`}</b>
          </span>
          {!s.entry && (
            <span>
              <T id="mood">Money market</T> <b className={s.mood > 1.2 ? 'good' : s.mood < 0.82 ? 'bad' : ''}>{moodWord(s.mood)}</b>
            </span>
          )}
          <EdgeBadge edges={s.edges} />
          <SimHelp id="seed-street" terms={TERMS} />
          <button type="button" onClick={leaveStreet}>
            Leave
          </button>
          <SimGoal id="seed-street" />
        </div>

        {f && (
          <div className="ss-card" key={f.id}>
            {!s.queue.length && (
              <button type="button" className="ss-x" aria-label="Close" onClick={() => choose(null)}>
                ×
              </button>
            )}
            <h2>{f.name}</h2>
            <p className="ss-line">{f.line}</p>
            {s.queue.length ? <Choice s={s} f={f} /> : f.status === 'pitch' ? <Pitch s={s} f={f} /> : <Holding f={f} />}
          </div>
        )}

        {s.phase === 'decide' && !s.queue.length && (
          <div className="ss-news">
            <h3>How year {s.year} went</h3>
            {s.news.length ? s.news.map((n, i) => (
              <button key={i} type="button" className={n.tone} onClick={() => choose(n.id)}>
                {n.text}
              </button>
            )) : <p>{backed(s).length ? 'A quiet year.' : 'You hold no startups yet.'}</p>}
          </div>
        )}

        {!s.queue.length && (
          <div className="ss-bottom">
            {s.phase === 'pitch' &&
              open.map((p) => (
                <button key={p.id} type="button" className={cls('ss-tab', street.pick === p.id && 'on', p.paid > 0 && 'in')} onClick={() => choose(p.id)}>
                  <b>{p.name}</b>
                  <small>{p.paid ? `You put in ${usd(p.paid)}` : p.asked.length ? `${p.asked.length} of 3 answered` : 'Not met yet'}</small>
                </button>
              ))}
            <button type="button" className="ss-go" onClick={s.phase === 'pitch' ? endYear : onNextYear}>
              {s.phase === 'pitch' ? `Close year ${s.year}` : s.year >= YEARS ? `Wind up the $${FUND}M fund` : `Start year ${s.year + 1}`}
            </button>
          </div>
        )}
        {def && (
          <p className="ss-def">
            <b>{def[0]}.</b> {def[1]}
          </p>
        )}
      </div>
    </TermCtx.Provider>
  );
}

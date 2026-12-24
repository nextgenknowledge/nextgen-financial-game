'use client';
/** Storm Desk on paper: the port you are quoting, your whole book against your capital, the storm at sea and the season's accounts. */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { cls } from '@/ui/format';
import { onAction } from '@/engine/input';
import { isPaused } from '@/store/ui';
import { ATTACH, CAPITAL, COVER_SHARE, FLOOR, LAYERS, LIMIT, QUOTES, SEASONS, bookOf, combined, coverPrice, insured, netNow, outlook, premiumOf, type Desk, type Risk } from '@/game/sims/stormDesk';
import { lastMinute, leaveStorm, mil, nextUp, openPort, pickLayer, sendQuotes, setQuote, storm } from './stormRun';
import { Roll } from './SimFeedback';
import { SimGoal, SimHelp } from './SimTutorial';
import { EdgeBadge } from './EdgeBadge';

const TERMS: Record<string, [string, string]> = {
  expected: ['Expected loss', 'The average cost per year if you could live this year a thousand times. Charge less than this and you lose money in the long run.'],
  ratio: ['Price against risk', 'The premium divided by the expected loss. You also pay 15% of premiums to run the office, so anything under about 1.2x is a poor deal.'],
  pml: ['1-in-100 year', 'The loss that only one year in a hundred is worse than. Insurers call it the probable maximum loss, and regulators limit it.'],
  re: ['Reinsurance', `Insurance for insurers. It pays the part of your yearly claims above $${ATTACH}M, up to the size you buy.`],
  heat: ['Sea temperature', 'Storms feed on warm water. In a warm year they hit harder than old records suggest.'],
  combined: ['Combined ratio', 'Everything you paid out, divided by premiums. Under 100% means the insurance itself made money.'],
  cover: ['Last-minute cover', `Pays ${COVER_SHARE * 100}% of what this storm still does to you. The price follows the forecast, so it is cheap while the storm looks harmless.`],
};
const TermCtx = createContext<(id: string | null) => void>(() => {});
function T({ id, children }: { id: string; children: ReactNode }) {
  const set = useContext(TermCtx);
  return (
    <button type="button" className="st-term" onPointerEnter={() => set(id)} onFocus={() => set(id)} onClick={() => set(id)}>
      {children}
    </button>
  );
}

function PortCard({ k, easy }: { k: Risk; easy: boolean }) {
  return (
    <div className="st-card">
      <button type="button" className="st-x" aria-label="Close" onClick={() => openPort(null)}>
        ×
      </button>
      <h2>{k.port.name}</h2>
      <p className="st-line">{k.port.trade}</p>
      <dl>
        <div>
          <dt>Property to insure</dt>
          <dd>${k.value}M</dd>
        </div>
        <div>
          <dt>
            {easy ? 'Storms usually cost' : <T id="expected">Expected loss</T>}
          </dt>
          <dd>{mil(k.expected)} a year</dd>
        </div>
        <div>
          <dt>Damaged in the last 20 years</dt>
          <dd>{k.hits ? `${k.hits} ${k.hits === 1 ? 'year' : 'years'}` : 'never'}</dd>
        </div>
        <div>
          <dt>Other insurers charge</dt>
          <dd>{mil(k.market)}</dd>
        </div>
      </dl>
      <h3>Your quote</h3>
      <div className="st-quotes">
        {QUOTES.filter((q) => !easy || q.id === 'match' || q.id === 'ask').map((q) => {
          const r = (k.market * q.by) / k.expected;
          return (
            <button key={q.id} type="button" aria-pressed={k.quote === q.id} className={cls(k.quote === q.id && 'on')} onClick={() => setQuote(k.port.id, q.id)}>
              <b>
                {easy ? (q.id === 'match' ? 'Normal price' : 'Higher price') : q.name}, {mil(k.market * q.by)}
              </b>
              <span>
                <i className={r >= 1.4 ? 'good' : r < 1.15 ? 'bad' : ''}>{easy ? (r >= 1.4 ? 'Pays well for the risk' : r < 1.15 ? 'Pays too little' : 'Only just pays') : `${r > 9.9 ? '10x+' : `${r.toFixed(1)}x`} the risk`}</i>, {easy ? (q.id === 'match' ? 'most ports say yes' : 'half say yes') : `${Math.round(q.yes * 100)}% say yes`}
              </span>
            </button>
          );
        })}
      </div>
      <p className="st-note">
        {!easy && <>See <T id="ratio">price against risk</T>. </>}Tap your quote again to withdraw it.
      </p>
    </div>
  );
}

function Book({ d }: { d: Desk }) {
  const b = bookOf(d);
  const n = d.risks.filter((k) => k.quote).length;
  const cap = d.capital * LIMIT;
  const top = Math.max(cap * 1.35, b.badGross);
  return (
    <div className="st-book">
      <div className="st-sums">
        <div>
          <span>Quoted</span>
          <b>
            {n} {n === 1 ? 'port' : 'ports'}
          </b>
        </div>
        <div>
          <span>{d.entry ? 'Ports pay you' : 'Premium if all sign'}</span>
          <b>{mil(b.premium)}</b>
        </div>
        <div>
          <span>
            {d.entry ? 'Storms usually cost' : <T id="expected">Expected loss</T>}
          </span>
          <b>{mil(b.expected)}</b>
        </div>
      </div>
      <div className={cls('st-gauge', !b.allowed && 'bad')}>
        <span>
          {d.entry ? 'A terrible year' : <T id="pml">1-in-100 year</T>} {d.entry ? 'would cost' : 'costs'} you <b>{mil(b.bad)}</b>
          <small>{b.allowed ? `the regulator allows ${mil(cap)}` : `over the ${mil(cap)} the regulator allows`}</small>
        </span>
        <i>
          <s style={{ width: `${(b.badGross / top) * 100}%` }} />
          <em style={{ width: `${(b.bad / top) * 100}%` }} />
          <u style={{ left: `${(cap / top) * 100}%` }} />
        </i>
      </div>
      {d.entry ? n > 0 && d.layer > 0 && <p className="st-auto">Backup insurance bought for you, {mil(b.prices[LAYERS.indexOf(d.layer as (typeof LAYERS)[number])])}. It pays the worst of a bad year.</p> : <div className="st-re">
        <span>
          <T id="re">Reinsurance</T> above ${ATTACH}M
        </span>
        <div role="group" aria-label="Reinsurance">
          {LAYERS.map((l, i) => (
            <button key={l} type="button" aria-pressed={d.layer === l} className={cls(d.layer === l && 'on')} onClick={() => pickLayer(l)}>
              <b>{l ? `$${l}M` : 'None'}</b>
              <small>{l ? mil(b.prices[i]) : 'free'}</small>
            </button>
          ))}
        </div>
      </div>}
      <button type="button" className="st-go" disabled={!b.allowed} onClick={sendQuotes}>
        {!b.allowed ? 'Too risky to send' : n ? 'Send quotes' : 'Sit this one out'}
        {!b.allowed && <small>{d.entry || d.layer === LAYERS[LAYERS.length - 1] ? 'Take back a quote' : 'Buy reinsurance or take back a quote'}</small>}
      </button>
    </div>
  );
}

function AtSea({ d }: { d: Desk }) {
  const s = d.storm;
  const risk = s ? outlook(d) : 0;
  const net = netNow(d);
  return (
    <div className="st-book st-sea">
      <div className="st-sums">
        <div>
          <span>Claims so far</span>
          <b>{mil(d.live.claims)}</b>
        </div>
        <div>
          <span>Season result</span>
          <b className={net >= 0 ? 'good' : 'bad'}>{mil(net, true)}</b>
        </div>
        <div>
          <span>Forecast, this storm</span>
          <b>{s ? mil(risk) : 'clear'}</b>
        </div>
      </div>
      <button type="button" className="st-cover" disabled={!s || d.covered || !insured(d)} onClick={lastMinute}>
        <b>{!insured(d) ? 'Nothing to cover' : d.covered ? 'Covered for this storm' : s ? `Buy last-minute cover, ${mil(coverPrice(d))}` : 'No storm to cover'}</b>
        <small>{!insured(d) ? 'You insure no ports this season' : d.covered ? `It pays ${COVER_SHARE * 100}% of new damage` : s ? 'Space' : 'Waiting on the weather'}</small>
      </button>
      <button type="button" className="st-fast" aria-pressed={storm.fast} onClick={() => (storm.fast = !storm.fast)}>
        {storm.fast ? 'Normal speed' : 'Faster'}
      </button>
    </div>
  );
}

function Report({ d }: { d: Desk }) {
  const s = d.seasons[d.seasons.length - 1];
  const c = combined(s);
  const rows: [string, number][] = [
    ['Premiums', s.premium],
    ['Claims', -s.claims],
    ['Paid by your reinsurer', s.recovered],
    ['Cost of reinsurance', -s.reinsurance],
    [s.cover > 0 ? 'Last-minute cover' : 'Last-minute cover, net of payouts', -s.cover],
    ['Running the office', -s.expenses],
  ];
  return (
    <div className="st-report">
      <p className="st-line">Season {d.season}</p>
      <h2>{s.premium < 0.1 ? 'No insurance written' : s.profit >= 0 ? 'A profitable season' : 'A costly season'}</h2>
      <table>
        <tbody>
          {rows
            .filter(([, v]) => Math.abs(v) > 0.04)
            .map(([n, v]) => (
              <tr key={n}>
                <th scope="row">{n}</th>
                <td>{mil(v, true)}</td>
              </tr>
            ))}
          <tr className="sum">
            <th scope="row">Result</th>
            <td className={s.profit >= 0 ? 'good' : 'bad'}>{mil(s.profit, true)}</td>
          </tr>
        </tbody>
      </table>
      <p>
        {s.premium > 0.1 && !d.entry && (
          <>
            <T id="combined">Combined ratio</T> <b>{(c * 100).toFixed(0)}%</b>.{' '}
          </>
        )}
        Capital is now <b>{mil(d.capital)}</b>.{d.closed && ` That is under the $${FLOOR}M the law requires, so the regulator is closing you.`}
      </p>
      <button type="button" className="st-go" onClick={nextUp}>
        {d.closed ? 'Hand over the keys' : d.season >= SEASONS ? 'Close the books' : `Start season ${d.season + 1}`}
      </button>
    </div>
  );
}

export function StormHud() {
  const [, tick] = useState(0);
  const [term, setTerm] = useState<string | null>(null);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 150);
    const off = onAction((a) => {
      if (a === 'jump' && !isPaused() && storm.run?.phase === 'sea') lastMinute();
    });
    return () => {
      clearInterval(id);
      off();
    };
  }, []);
  const d = storm.run;
  if (!d || !storm.ready || d.phase === 'over') return null;
  const k = d.phase === 'price' && storm.pick !== null ? d.risks.find((r) => r.port.id === storm.pick) : null;
  const def = term ? TERMS[term] : null;
  return (
    <TermCtx.Provider value={setTerm}>
      <div className="st" onClick={() => tick((n) => n + 1)} onPointerLeave={() => setTerm(null)}>
        <div className="st-top">
          <b>
            Season {d.season} of {SEASONS}
          </b>
          <span>
            {d.entry ? 'Money' : 'Capital'} <Roll purse className={d.capital >= CAPITAL ? 'good' : 'bad'} value={d.capital} show={mil} />
          </span>
          {d.rank.heat > 0 && (
            <span>
              <T id="heat">Sea</T> <b className={d.heat > 1.2 ? 'bad' : ''}>{d.heat > 1.3 ? 'Very warm' : d.heat > 1.12 ? 'Warm' : 'Normal'}</b>
            </span>
          )}
          <EdgeBadge edges={d.edges} />
          <SimHelp id="storm-desk" terms={TERMS} />
          <button type="button" onClick={leaveStorm}>
            Leave
          </button>
          <SimGoal id="storm-desk" />
        </div>
        {d.phase === 'price' && !d.risks.some((r) => r.quote) && !k && <p className="st-say">Tap a port to quote it. Taller stacks mean more property.</p>}
        {d.phase === 'sea' && storm.say && (
          <p className="st-say" role="status">
            {storm.say}
          </p>
        )}
        {k && <PortCard key={k.port.id} k={k} easy={d.entry} />}
        {d.phase === 'price' && <Book d={d} />}
        {d.phase === 'sea' && <AtSea d={d} />}
        {d.phase === 'report' && <Report d={d} />}
        {d.phase === 'price' && (
          <ul className="st-list">
            {d.risks.map((r) => (
              <li key={r.port.id}>
                <button type="button" className={cls(storm.pick === r.port.id && 'on', r.quote && 'in')} onClick={() => openPort(r.port.id)}>
                  <b>{r.port.name}</b>
                  <small>{r.quote ? `${mil(premiumOf(r))} quoted` : 'No quote'}</small>
                </button>
              </li>
            ))}
          </ul>
        )}
        {def && d.phase !== 'sea' && (
          <p className="st-def">
            <b>{def[0]}.</b> {def[1]}
          </p>
        )}
      </div>
    </TermCtx.Provider>
  );
}

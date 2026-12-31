'use client';
/**
 * The Fin City trading competition page (fincity.dev/compete). No 3D world here, so it loads
 * fast on phones and school laptops. Until the team sets the dates on the server it shows the
 * trading screen itself, blurred and playing a pretend market, behind a Coming soon card;
 * the team can test everything with their admin code (Team access), and those runs and entries
 * only ever go on the test leaderboard.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, PRIZES, api, money, pct, type PublicAsset, type Status, type Summary } from './api';
import { demoMarket } from './demo';
import { Trading } from './Trading';
import { EntryFlow } from './EntryFlow';
import './compete.css';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const HOWTO_KEY = 'fc-compete-howto';

type View = { k: 'home' } | { k: 'howto' } | { k: 'play' } | { k: 'results'; s: Summary } | { k: 'enter'; s: Summary } | { k: 'saved'; s: Summary };

export function CompeteApp() {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>({ k: 'home' });
  const [team, setTeam] = useState(false);

  const load = useCallback(() => {
    api
      .status()
      .then((s) => {
        setStatus(s);
        setError(null);
      })
      .catch(() => setError('Could not reach the contest. Check your connection and try again.'));
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(() => view.k === 'home' && load(), 30_000);
    return () => clearInterval(id);
  }, [load, view.k]);

  // A run already going on this browser (say after a refresh): go straight back to it
  useEffect(() => {
    if (status?.me.activeRun && view.k === 'home') setView({ k: 'play' });
  }, [status?.me.activeRun]); // eslint-disable-line react-hooks/exhaustive-deps

  const canPlay = !!status && (status.me.admin || status.state === 'open');

  const play = () => {
    let seen = false;
    try {
      seen = localStorage.getItem(HOWTO_KEY) === '1';
    } catch {}
    setView(seen ? { k: 'play' } : { k: 'howto' });
  };

  const home = () => {
    setView({ k: 'home' });
    load();
  };

  const onError = useCallback((msg: string) => {
    setError(msg);
    setView({ k: 'home' });
    load();
  }, [load]);

  if (view.k === 'play' && status)
    return (
      <main className="ct-page ct-page-play">
        <Trading assets={status.assets} test={!!status.me.admin} onDone={(s) => setView({ k: 'results', s })} onQuit={home} onError={onError} />
      </main>
    );

  const teamAccess = team && (
    <TeamAccess
      onClose={() => setTeam(false)}
      onOk={() => {
        setTeam(false);
        load();
      }}
    />
  );

  if (status?.state === 'soon' && !status.me.admin)
    return (
      <main className="ct-page ct-page-play ct-page-soon">
        <SoonGame assets={status.assets} />
        <div className="ct-soon-veil">
          <section className="ct-panel ct-soon" aria-labelledby="ct-soon-title">
            <img src={`${BASE}/brand/fin-city-logo-cut.webp`} alt="Fin City" />
            <p className="ct-soon-name">Trading Competition</p>
            <h1 id="ct-soon-title" className="ct-pixel">
              Coming soon
            </h1>
            <p>
              Trade five one-minute days of made-up stocks, coins and news with $10,000 of pretend money. The three highest returns
              win <b>${PRIZES[0]}</b>, <b>${PRIZES[1]}</b> and <b>${PRIZES[2]}</b>.
            </p>
            <p className="ct-muted">Free to play. Ages 13 and up can win, with a parent&apos;s OK if under 18.</p>
            {error && (
              <p className="ct-error" role="alert">
                {error}
              </p>
            )}
            <div className="ct-row-btns">
              <a className="ct-btn" href={`${BASE}/`}>
                Back to Fin City
              </a>
              <button className="ct-btn" onClick={() => setTeam(true)}>
                Team access
              </button>
            </div>
            <p className="ct-soon-links">
              <a href={`${BASE}/compete/rules/`}>Contest rules</a> · <a href={`${BASE}/privacy/`}>Privacy</a>
            </p>
          </section>
        </div>
        {teamAccess}
      </main>
    );

  return (
    <main className="ct-page">
      <div className="ct-wrap">
        <header className="ct-head">
          <a href={`${BASE}/`} className="ct-logo" aria-label="Back to Fin City">
            <img src={`${BASE}/brand/fin-city-logo.webp`} alt="Fin City" width={120} height={60} />
          </a>
          <div>
            <h1 className="ct-pixel">Trading Competition</h1>
            <p className="ct-sub">Win a share of $300</p>
          </div>
        </header>

        {error && (
          <p className="ct-error" role="alert">
            {error}
          </p>
        )}

        {!status && !error && <p className="ct-muted">Loading...</p>}

        {status?.me.admin && (
          <div className="ct-banner ct-panel">
            <b>Team test mode.</b> Runs and entries go on the test leaderboard only, never the real one.{' '}
            <button className="ct-link" onClick={() => api.signOut().then(load)}>
              Sign out
            </button>
          </div>
        )}

        {view.k === 'howto' && (
          <HowTo
            onStart={() => {
              try {
                localStorage.setItem(HOWTO_KEY, '1');
              } catch {}
              setView({ k: 'play' });
            }}
          />
        )}

        {view.k === 'results' && status && <Results s={view.s} status={status} onEnter={() => setView({ k: 'enter', s: view.s })} onAgain={() => setView({ k: 'play' })} />}

        {view.k === 'enter' && status && (
          <EntryFlow
            status={status}
            onDone={(s) => {
              load();
              setView({ k: 'saved', s });
            }}
            onCancel={() => setView({ k: 'results', s: view.s })}
          />
        )}

        {view.k === 'saved' && <Saved s={view.s} onAgain={() => setView({ k: 'play' })} />}

        {view.k === 'home' && status && (
          <>
            <Prizes />
            <Countdown status={status} />
            {canPlay && (
              <section className="ct-play">
                <button className="ct-btn ct-btn-big" onClick={play}>
                  Play
                </button>
                <p className="ct-muted">5 minutes of trading. No sign-up needed to play.</p>
                {status.me.entered && status.me.best !== null && status.me.best !== undefined && (
                  <p>
                    Your best: <b>{pct(status.me.best)}</b>
                    {status.me.rank ? `, rank ${status.me.rank}` : ''}
                  </p>
                )}
              </section>
            )}
            {status.state === 'closed' && !status.me.admin && (
              <section className="ct-panel">
                <h2 className="ct-pixel">The contest has ended</h2>
                <p>Thanks for playing. Winners are contacted within a few days and announced by nickname.</p>
              </section>
            )}
            <Board status={status} />
          </>
        )}

        <footer className="ct-foot">
          <a href={`${BASE}/compete/rules/`}>Contest rules</a> · <a href={`${BASE}/privacy/`}>Privacy</a> · <a href={`${BASE}/`}>Back to Fin City</a>
          {status && !status.me.admin && (
            <>
              {' '}
              ·{' '}
              <button className="ct-link" onClick={() => setTeam(true)}>
                Team access
              </button>
            </>
          )}
        </footer>
      </div>

      {teamAccess}
    </main>
  );
}

/** The real trading screen on a pretend market, for show: it can't be clicked, tabbed to or read out. */
function SoonGame({ assets }: { assets: PublicAsset[] }) {
  const [round, setRound] = useState(0);
  // Status is asked for again every 30 seconds; the assets never change, so keep the first list
  const [list] = useState(assets);
  const demo = useMemo(() => demoMarket(list, matchMedia('(prefers-reduced-motion: reduce)').matches), [list, round]); // eslint-disable-line react-hooks/exhaustive-deps
  const again = useCallback(() => setRound((r) => r + 1), []);
  return (
    <div className="ct-soon-game" inert aria-hidden>
      <Trading key={round} assets={list} test={false} demo={demo} onDone={again} onQuit={again} onError={again} />
    </div>
  );
}

function Prizes() {
  return (
    <section className="ct-prizes" aria-label="Prizes">
      {PRIZES.map((p, i) => (
        <div key={p} className={`ct-prize ct-panel ct-prize-${i + 1}`}>
          <span>{['1st', '2nd', '3rd'][i]}</span>
          <b className="ct-pixel">${p}</b>
        </div>
      ))}
    </section>
  );
}

function left(ms: number) {
  if (ms <= 0) return '0m';
  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
}

function Countdown({ status }: { status: Status }) {
  const [now, setNow] = useState(status.now);
  useEffect(() => {
    const off = status.now - Date.now();
    const id = setInterval(() => setNow(Date.now() + off), 30_000);
    return () => clearInterval(id);
  }, [status.now]);
  const fmt = (t: number) => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZoneName: 'short' });
  if (!status.start || !status.end) return status.me.admin ? <p className="ct-muted ct-center">No contest dates set yet: the contest shows as Coming soon to everyone else.</p> : null;
  return (
    <p className="ct-center ct-when">
      {status.state === 'open' && (
        <>
          <b>{left(status.end - now)}</b> left · ends {fmt(status.end)}
        </>
      )}
      {status.state === 'soon' && <>Starts {fmt(status.start)}</>}
      {status.state === 'closed' && <>Ended {fmt(status.end)}</>}
    </p>
  );
}

function Board({ status }: { status: Status }) {
  return (
    <section className="ct-panel ct-board">
      <h2 className="ct-pixel">{status.test ? 'Test leaderboard' : 'Top 20'}</h2>
      <p className="ct-muted">Unofficial until winners are confirmed.</p>
      {status.board.length === 0 ? (
        <p>No scores yet. Be the first.</p>
      ) : (
        <ol>
          {status.board.map((r) => (
            <li key={r.rank} className={status.me.nickname === r.nickname && status.me.rank === r.rank ? 'me' : ''}>
              <span className="ct-rank">{r.rank}</span>
              <span className="ct-nick">{r.nickname}</span>
              <b className={r.ret >= 0 ? 'good' : 'bad'}>{pct(r.ret)}</b>
            </li>
          ))}
        </ol>
      )}
      {status.me.entered && status.me.rank && status.me.rank > 20 && (
        <p>
          You are <b>{status.me.rank}</b> with {pct(status.me.best ?? 0)}.
        </p>
      )}
    </section>
  );
}

function HowTo({ onStart }: { onStart: () => void }) {
  return (
    <section className="ct-panel ct-howto" aria-label="How to play">
      <h2 className="ct-pixel">How to play</h2>
      <ol>
        <li>
          You start with <b>$10,000</b> of pretend money and trade for <b>five days</b>. Each day lasts one minute.
        </li>
        <li>
          Tap a stock or coin, then <b>Buy</b> with 25%, 50% or all of your cash. <b>Sell</b> sells all of it. Every trade costs
          0.4%, so think before you click.
        </li>
        <li>
          Read the news. <b>Confirmed</b> news is usually right. A <b>Rumor</b> often isn&apos;t. Check that the price agrees
          before you buy.
        </li>
        <li>
          News about one company can move others. <i>A storm closes the port: Bluewave Shipping falls, but ZoomRail Transit can
          rise as cargo moves to trains.</i> Each asset shows what else affects it.
        </li>
        <li>Everything is sold at the end of each day. Your score is your total return after Friday.</li>
      </ol>
      <p className="ct-muted">Keys: arrows pick, 1 2 3 buy, S sells.</p>
      <button className="ct-btn ct-btn-big" onClick={onStart} autoFocus>
        Start trading
      </button>
    </section>
  );
}

function Results({ s, status, onEnter, onAgain }: { s: Summary; status: Status; onEnter: () => void; onAgain: () => void }) {
  const r = s.results;
  const name = (id?: string) => status.assets.find((a) => a.id === id)?.name ?? id;
  const can = s.counts && !s.entered && !s.under13 && (status.me.admin || status.state === 'open');
  return (
    <section className="ct-panel ct-results" aria-label="Results">
      <h2 className="ct-pixel">Friday close</h2>
      <p className={`ct-big ${r.ret >= 0 ? 'good' : 'bad'}`}>{pct(r.ret)}</p>
      <p className="ct-center">
        You finished with <b>{money(r.final)}</b>
        {s.test && <span className="ct-test">Test run</span>}
      </p>
      <dl className="ct-facts">
        <div>
          <dt>Best trade</dt>
          <dd>{r.best ? `${name(r.best.asset)}, ${r.best.pnl >= 0 ? '+' : ''}${money(r.best.pnl)}` : 'No trades'}</dd>
        </div>
        <div>
          <dt>Worst trade</dt>
          <dd>{r.worst ? `${name(r.worst.asset)}, ${r.worst.pnl >= 0 ? '+' : ''}${money(r.worst.pnl)}` : r.best ? 'Only one trade' : 'No trades'}</dd>
        </div>
        <div>
          <dt>Fees paid</dt>
          <dd>
            {money(r.fees)} on {r.trades} {r.trades === 1 ? 'trade' : 'trades'}
          </dd>
        </div>
      </dl>
      {r.missed && (
        <div className="ct-lesson">
          <b>A link you missed</b>
          <p>{r.missed}</p>
        </div>
      )}
      {!s.counts && !s.test && <p className="ct-muted">This run finished after the contest closed, so it doesn&apos;t count.</p>}
      {s.under13 && <p className="ct-muted">You&apos;re playing for fun. Prizes are for ages 13 and up, so this score stays off the leaderboard.</p>}
      {s.entered && s.me && (
        <p className="ct-center">
          Saved. Your best is <b>{s.me.best !== null ? pct(s.me.best) : '--'}</b>
          {s.me.rank ? `, rank ${s.me.rank}` : ''}.
        </p>
      )}
      <div className="ct-row-btns">
        {can && (
          <button className="ct-btn ct-btn-big" onClick={onEnter} autoFocus>
            Put me on the leaderboard
          </button>
        )}
        <button className="ct-btn" onClick={onAgain} autoFocus={!can}>
          Play again
        </button>
        <a className="ct-btn" href={`${BASE}/`}>
          Back to Fin City
        </a>
      </div>
    </section>
  );
}

function Saved({ s, onAgain }: { s: Summary; onAgain: () => void }) {
  return (
    <section className="ct-panel ct-results">
      <h2 className="ct-pixel">You&apos;re on the board</h2>
      {s.me?.rank ? (
        <p className="ct-big">#{s.me.rank}</p>
      ) : (
        <p className="ct-center">Your entry is saved.</p>
      )}
      <p className="ct-center">
        {s.me?.nickname}, your best run is <b>{s.me?.best !== null && s.me?.best !== undefined ? pct(s.me.best) : '--'}</b>. Later runs save by themselves on this
        browser, and only your best one counts.
      </p>
      <div className="ct-row-btns">
        <button className="ct-btn ct-btn-big" onClick={onAgain} autoFocus>
          Play again
        </button>
        <a className="ct-btn" href={`${BASE}/`}>
          Back to Fin City
        </a>
      </div>
    </section>
  );
}

function TeamAccess({ onClose, onOk }: { onClose: () => void; onOk: () => void }) {
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await api.admin(code);
      onOk();
    } catch (x) {
      setErr(x instanceof ApiError ? x.message : 'Could not check the code.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="ct-card-wrap" role="dialog" aria-modal="true" aria-label="Team access" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <form className="ct-card ct-panel" onSubmit={submit}>
        <h2 className="ct-pixel">Team access</h2>
        <p>For the Fin City team: enter the contest admin code to test before launch.</p>
        <input className="ct-input" value={code} onChange={(e) => setCode(e.target.value)} autoFocus autoComplete="off" aria-label="Admin code" maxLength={64} />
        {err && <p className="ct-error">{err}</p>}
        <div className="ct-row-btns">
          <button type="button" className="ct-btn" onClick={onClose}>
            Cancel
          </button>
          <button className="ct-btn ct-btn-buy" disabled={busy || !code.trim()}>
            Sign in
          </button>
        </div>
      </form>
    </div>
  );
}

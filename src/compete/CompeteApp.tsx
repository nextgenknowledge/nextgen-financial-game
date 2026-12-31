'use client';
/**
 * The Fin City trading competition page (fincity.dev/compete). The trading screen is always on
 * the page, and everything else (start card, how to play, leaderboard, rules, privacy, results,
 * the entry form, team access) opens as a pop-up over it, so players never leave the tab. Before a
 * run starts, a pretend market plays behind the start card. Until the team sets the dates on the
 * server that screen is blurred behind a Coming soon card; the team can test everything with their
 * admin code (Team access), and those runs and entries only ever go on the test leaderboard.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, PRIZES, START_CASH, api, money, pct, type PublicAsset, type Status, type Summary } from './api';
import { demoMarket } from './demo';
import { Trading } from './Trading';
import { EntryFlow } from './EntryFlow';
import { RulesText } from './RulesText';
import { ContestPrivacy } from './ContestPrivacy';
import './compete.css';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const HOWTO_KEY = 'fc-compete-howto-2';

/** What the page is doing: waiting to start, in a run, or looking at one that has finished. */
type Mode = { k: 'home' } | { k: 'run' } | { k: 'done'; s: Summary; saved?: boolean };
/** A pop-up opened from a button. 'start' is how to play with a Start trading button, shown before a first run. */
type Open = 'start' | 'howto' | 'board' | 'rules' | 'privacy' | 'quit' | 'team' | 'enter';

export function CompeteApp() {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>({ k: 'home' });
  /** Open pop-ups, the last on top: closing one goes back to the one before. */
  const [pops, setPops] = useState<Open[]>([]);
  const [game, setGame] = useState(0);
  const runId = useRef('');
  const top = pops.at(-1);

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
    const id = setInterval(() => mode.k === 'home' && load(), 30_000);
    return () => clearInterval(id);
  }, [load, mode.k]);

  // A run already going on this browser (say after a refresh): go straight back to it
  useEffect(() => {
    if (status?.me.activeRun && mode.k === 'home') setMode({ k: 'run' });
  }, [status?.me.activeRun]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = useCallback((p: Open) => {
    if (p === 'board') load();
    setPops((old) => [...old.filter((x) => x !== p), p]);
  }, [load]);
  const close = useCallback(() => setPops((old) => old.slice(0, -1)), []);

  const begin = () => {
    try {
      localStorage.setItem(HOWTO_KEY, '1');
    } catch {}
    setPops([]);
    setError(null);
    setGame((g) => g + 1);
    setMode({ k: 'run' });
  };
  const play = () => {
    let seen = false;
    try {
      seen = localStorage.getItem(HOWTO_KEY) === '1';
    } catch {}
    if (seen) begin();
    else open('start');
  };
  const home = useCallback(() => {
    setPops([]);
    setMode({ k: 'home' });
    // Forget the finished run first, or the page would try to rejoin it
    setStatus((s) => s && { ...s, me: { ...s.me, activeRun: undefined } });
    load();
  }, [load]);

  const onDone = useCallback((s: Summary) => {
    setPops([]);
    setStatus((old) => old && { ...old, me: { ...old.me, activeRun: undefined } });
    setMode({ k: 'done', s });
    load();
  }, [load]);
  const onError = useCallback((msg: string) => {
    home();
    setError(msg);
  }, [home]);
  const onRun = useCallback((id: string) => {
    runId.current = id;
  }, []);

  const soon = status?.state === 'soon' && !status.me.admin;
  const canPlay = !!status && (status.me.admin || status.state === 'open');
  const covered = mode.k !== 'run' || pops.length > 0;

  let card: React.ReactNode = null;
  if (top === 'howto' || top === 'start')
    card = (
      <Pop key="howto" title="How to play" onClose={close}>
        <HowTo asOf={status?.pricesAsOf} />
        {top === 'start' && (
          <div className="ct-row-btns">
            <button className="ct-btn ct-btn-main ct-btn-big" onClick={begin} autoFocus>
              Start trading
            </button>
          </div>
        )}
      </Pop>
    );
  else if (top === 'board' && status)
    card = (
      <Pop key="board" title={status.test ? 'Test leaderboard' : 'Leaderboard'} onClose={close}>
        <Board status={status} />
      </Pop>
    );
  else if (top === 'rules')
    card = (
      <Pop key="rules" title="Contest rules" onClose={close} wide>
        <div className="ct-text">
          <RulesText />
        </div>
      </Pop>
    );
  else if (top === 'privacy')
    card = (
      <Pop key="privacy" title="Your information" onClose={close} wide>
        <div className="ct-text">
          <ContestPrivacy />
          <p>
            The rest of our <a href={`${BASE}/privacy/`} target="_blank" rel="noreferrer">privacy policy</a> covers the Fin City game.
          </p>
        </div>
      </Pop>
    );
  else if (top === 'quit')
    card = (
      <Pop key="quit" title="Quit this run?" onClose={close}>
        <p>Quitting ends the run with no score. If you only need a break, pause it instead: it waits for you.</p>
        <div className="ct-row-btns">
          <button className="ct-btn ct-btn-main" onClick={close} autoFocus>
            Keep trading
          </button>
          <button
            className="ct-btn ct-btn-bad"
            onClick={async () => {
              if (runId.current) await api.finish(runId.current, true).catch(() => {});
              home();
            }}
          >
            Quit
          </button>
        </div>
      </Pop>
    );
  else if (top === 'team')
    card = (
      <TeamAccess
        onClose={close}
        onOk={() => {
          close();
          load();
        }}
      />
    );
  else if (top !== 'enter' && mode.k === 'done' && status)
    card = <Results s={mode.s} saved={mode.saved} status={status} onEnter={() => open('enter')} onAgain={begin} onBoard={() => open('board')} onHome={home} />;
  else if (top !== 'enter' && mode.k === 'home')
    card = soon ? (
      <Soon error={error} open={open} />
    ) : (
      <Pop key="home" title="Trading Competition" logo>
        {error && (
          <p className="ct-error" role="alert">
            {error}
          </p>
        )}
        {!status && !error && <p className="ct-dim">Loading...</p>}
        {status && (
          <>
            <p>
              Trade Apple, Nvidia, Bitcoin and ten more with {money(START_CASH).replace('.00', '')} of pretend money. You have 100 market days. The three highest returns win.
            </p>
            <Prizes />
            <Countdown status={status} />
            {status.state === 'closed' && !status.me.admin && <p>The contest has ended. Thanks for playing. Winners are contacted within a few days and announced by nickname.</p>}
            {canPlay && (
              <>
                <div className="ct-row-btns">
                  <button className="ct-btn ct-btn-main ct-btn-big" onClick={play} autoFocus>
                    Start trading
                  </button>
                </div>
                <p className="ct-dim ct-center">Free, about 5 minutes, and you can pause. No sign-up needed to play.</p>
              </>
            )}
            {status.me.entered && typeof status.me.best === 'number' && (
              <p className="ct-center">
                Your best: <b>{pct(status.me.best)}</b>
                {status.me.rank ? `, rank ${status.me.rank}` : ''}
              </p>
            )}
            {status.me.admin && (
              <p className="ct-note-box">
                <b>Team test mode.</b> Runs and entries go on the test leaderboard only.{' '}
                <button className="ct-link" onClick={() => api.signOut().then(load)}>
                  Sign out
                </button>
              </p>
            )}
          </>
        )}
        <Links open={open} team={!!status && !status.me.admin} play />
      </Pop>
    );

  return (
    <main className={`ct-page${soon ? ' ct-page-soon' : ''}`}>
      <h1 className="ct-sr">Fin City Trading Competition</h1>
      <div className="ct-stage" inert={covered} aria-hidden={covered}>
        {status &&
          (mode.k === 'home' ? (
            <Preview assets={status.assets} />
          ) : (
            <Trading key={game} assets={status.assets} test={!!status.me.admin} hold={mode.k === 'run' && pops.length > 0} onOpen={open} onDone={onDone} onError={onError} onRun={onRun} />
          ))}
      </div>
      {card}
      {/* Stays on the page behind the rules and privacy pop-ups, so nothing typed is lost */}
      {pops.includes('enter') && status && mode.k === 'done' && (
        <div hidden={top !== 'enter'}>
          <Pop title="Join the leaderboard" onClose={close}>
            <EntryFlow
              status={status}
              onDone={(s) => {
                load();
                setPops([]);
                setMode({ k: 'done', s: { ...mode.s, me: s.me, entered: true }, saved: true });
              }}
              onCancel={close}
              onRules={() => open('rules')}
              onPrivacy={() => open('privacy')}
            />
          </Pop>
        </div>
      )}
    </main>
  );
}

/** A pop-up over the trading screen. Escape or the X closes it, unless it's the start card. */
function Pop({ title, onClose, children, wide, logo }: { title: string; onClose?: () => void; children: React.ReactNode; wide?: boolean; logo?: boolean }) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!box.current?.contains(document.activeElement)) box.current?.focus();
  }, []);
  return (
    <div className="ct-veil" onClick={(e) => e.target === e.currentTarget && onClose?.()} onKeyDown={(e) => e.key === 'Escape' && onClose?.()}>
      <section ref={box} className={`ct-pop${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <header>
          {logo && <img src={`${BASE}/brand/fin-city-logo-cut.webp`} alt="Fin City" />}
          <h2>{title}</h2>
          {onClose && (
            <button className="ct-x" onClick={onClose} aria-label="Close">
              <svg viewBox="0 0 16 16" aria-hidden>
                <path d="M3 3l10 10M13 3L3 13" />
              </svg>
            </button>
          )}
        </header>
        <div className="ct-pop-body">{children}</div>
      </section>
    </div>
  );
}

function Links({ open, team, play }: { open: (p: Open) => void; team: boolean; play?: boolean }) {
  return (
    <p className="ct-links">
      {play && (
        <>
          <button className="ct-link" onClick={() => open('howto')}>
            How to play
          </button>
          <button className="ct-link" onClick={() => open('board')}>
            Leaderboard
          </button>
        </>
      )}
      <button className="ct-link" onClick={() => open('rules')}>
        Rules
      </button>
      <button className="ct-link" onClick={() => open('privacy')}>
        Privacy
      </button>
      {team && (
        <button className="ct-link" onClick={() => open('team')}>
          Team access
        </button>
      )}
      <a className="ct-link" href={`${BASE}/`}>
        Back to Fin City
      </a>
    </p>
  );
}

function Soon({ error, open }: { error: string | null; open: (p: Open) => void }) {
  return (
    <Pop key="soon" title="Trading Competition" logo>
      <p className="ct-soon">Coming soon</p>
      <p>
        Trade Apple, Nvidia, Bitcoin and ten more with $10,000 of pretend money for 100 market days. The three highest returns win{' '}
        <b>${PRIZES[0]}</b>, <b>${PRIZES[1]}</b> and <b>${PRIZES[2]}</b>.
      </p>
      <p className="ct-dim">Free to play. Ages 13 and up can win, with a parent&apos;s OK if under 18.</p>
      {error && (
        <p className="ct-error" role="alert">
          {error}
        </p>
      )}
      <Links open={open} team />
    </Pop>
  );
}

/** The real trading screen on a pretend market, for show: it can't be clicked, tabbed to or read out. */
function Preview({ assets }: { assets: PublicAsset[] }) {
  const [round, setRound] = useState(0);
  // Status is asked for again every 30 seconds; the assets never change, so keep the first list
  const [list] = useState(assets);
  const demo = useMemo(() => demoMarket(list, matchMedia('(prefers-reduced-motion: reduce)').matches), [list, round]); // eslint-disable-line react-hooks/exhaustive-deps
  const again = useCallback(() => setRound((r) => r + 1), []);
  return <Trading key={round} assets={list} test={false} hold={false} demo={demo} onOpen={again} onDone={again} onError={again} />;
}

function Prizes() {
  return (
    <ul className="ct-prizes" aria-label="Prizes">
      {PRIZES.map((p, i) => (
        <li key={p}>
          <span>{['1st', '2nd', '3rd'][i]}</span>
          <b>${p}</b>
        </li>
      ))}
    </ul>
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
  const fmt = (t: number) => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
  if (!status.start || !status.end) return status.me.admin ? <p className="ct-dim ct-center">No contest dates set yet: the contest shows as Coming soon to everyone else.</p> : null;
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
    <div className="ct-board">
      <p className="ct-dim">The top 20, by each player&apos;s best run. Unofficial until winners are confirmed.</p>
      {status.board.length === 0 ? (
        <p>No scores yet. Be the first.</p>
      ) : (
        <ol>
          {status.board.map((r) => (
            <li key={r.rank} className={status.me.nickname === r.nickname && status.me.rank === r.rank ? 'me' : ''}>
              <span className="ct-dim">{r.rank}</span>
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
    </div>
  );
}

function HowTo({ asOf }: { asOf?: string }) {
  const date = asOf ? new Date(`${asOf}T12:00:00`).toLocaleDateString('en-US', { dateStyle: 'long' }) : '';
  return (
    <div className="ct-howto">
      <ol>
        <li>
          <b>You have $10,000 and 100 days.</b> A day takes about 3 seconds. Pause whenever you like; everything stops until you&apos;re back.
        </li>
        <li>
          <b>Pick a stock or coin along the top,</b> choose how much money to put in, then buy. What you buy stays yours until you sell it. Each buy or sell costs 0.4%.
        </li>
        <li>
          <b>Each candle is one day.</b> <Key up /> Green closed higher than it opened. <Key /> Red closed lower. The thin line shows how high and low it went.
        </li>
        <li>
          <b>Watch the news,</b> every 5 to 10 days. Confirmed news is usually right. A rumor often isn&apos;t. Check that the price agrees.
        </li>
        <li>
          <b>One headline can move other things too.</b> If AI spending jumps, Nvidia and Microsoft may both rise. Big moves often settle back later, and some moves have no news at all.
        </li>
        <li>
          <b>Your score is your total return on day 100,</b> counting what you still own.
        </li>
      </ol>
      <p className="ct-dim">
        Names are real and starting prices are within 10% of real ones{date && ` from ${date}`}. Every price move and headline after that is made up.
      </p>
      <p className="ct-dim ct-keys">Keys: arrows pick, B buy, S sell, 1 to 5 set the amount, Enter places the order, P pauses.</p>
    </div>
  );
}

const Key = ({ up }: { up?: boolean }) => (
  <svg className={`ct-key ${up ? 'good' : 'bad'}`} viewBox="0 0 8 18" aria-hidden>
    <path d="M4 0v18" />
    <rect x="1" y="4" width="6" height="9" />
  </svg>
);

function Results({ s, saved, status, onEnter, onAgain, onBoard, onHome }: { s: Summary; saved?: boolean; status: Status; onEnter: () => void; onAgain: () => void; onBoard: () => void; onHome: () => void }) {
  const r = s.results;
  const trade = (t: { asset: string; pnl: number }) => `${status.assets.find((a) => a.id === t.asset)?.name ?? t.asset}, ${t.pnl >= 0 ? '+' : ''}${money(t.pnl)}`;
  const can = s.counts && !s.entered && !s.under13 && (status.me.admin || status.state === 'open');
  return (
    <Pop key="results" title={saved ? "You're on the board" : 'Day 100 is over'}>
      <p className={`ct-big ${r.ret >= 0 ? 'good' : 'bad'}`}>{pct(r.ret)}</p>
      <p className="ct-center">
        You finished with <b>{money(r.final)}</b>
        {s.test && <span className="ct-test">Test run</span>}
      </p>
      <dl className="ct-facts">
        <div>
          <dt>Best trade</dt>
          <dd>{r.best ? trade(r.best) : 'No trades'}</dd>
        </div>
        <div>
          <dt>Worst trade</dt>
          <dd>{r.worst ? trade(r.worst) : r.best ? 'Only one trade' : 'No trades'}</dd>
        </div>
        <div>
          <dt>Fees paid</dt>
          <dd>{money(r.fees)}</dd>
        </div>
      </dl>
      {r.missed && (
        <p className="ct-note-box">
          <b>A link you missed.</b> {r.missed}
        </p>
      )}
      {!s.counts && !s.test && <p className="ct-dim">This run finished after the contest closed, so it doesn&apos;t count.</p>}
      {s.under13 && <p className="ct-dim">You&apos;re playing for fun. Prizes are for ages 13 and up, so this score stays off the leaderboard.</p>}
      {s.entered && s.me && (
        <p className="ct-center">
          Saved as {s.me.nickname}. Your best is <b>{s.me.best !== null ? pct(s.me.best) : '--'}</b>
          {s.me.rank ? `, rank ${s.me.rank}` : ''}.{saved && ' Later runs save by themselves on this browser, and only your best one counts.'}
        </p>
      )}
      <div className="ct-row-btns">
        {can && (
          <button className="ct-btn ct-btn-main ct-btn-big" onClick={onEnter} autoFocus>
            Put me on the leaderboard
          </button>
        )}
        <button className={`ct-btn ct-btn-big${can ? '' : ' ct-btn-main'}`} onClick={onAgain} autoFocus={!can}>
          Play again
        </button>
      </div>
      <p className="ct-links">
        <button className="ct-link" onClick={onBoard}>
          Leaderboard
        </button>
        <button className="ct-link" onClick={onHome}>
          Start screen
        </button>
        <a className="ct-link" href={`${BASE}/`}>
          Back to Fin City
        </a>
      </p>
    </Pop>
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
    <Pop title="Team access" onClose={onClose}>
      <form className="ct-entry" onSubmit={submit}>
        <p>For the Fin City team: enter the contest admin code to test before launch.</p>
        <input className="ct-input" value={code} onChange={(e) => setCode(e.target.value)} autoFocus autoComplete="off" aria-label="Admin code" maxLength={64} />
        {err && <p className="ct-error">{err}</p>}
        <div className="ct-row-btns">
          <button type="button" className="ct-btn" onClick={onClose}>
            Cancel
          </button>
          <button className="ct-btn ct-btn-main" disabled={busy || !code.trim()}>
            Sign in
          </button>
        </div>
      </form>
    </Pop>
  );
}

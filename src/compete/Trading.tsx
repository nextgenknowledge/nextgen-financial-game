'use client';
/**
 * The trading screen: 100 days of ten stocks and three coins. All 13 are always in one row along
 * the top; the chosen one gets the big candlestick chart and the order ticket. Orders are in
 * dollars (a preset or a typed amount), holdings carry over, and the player can pause for as long
 * as they like. Everything shown comes from the server once it has happened; Buy and Sell only
 * send what to do, and the server fills it at its own price. If the connection drops it shows
 * Reconnecting and picks the same run back up.
 * Keys: left and right pick an asset, B and S switch buy and sell, 1 to 5 set the amount, Enter
 * places the order, P pauses.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, DAYS, DAY_STEPS, FEE, START_CASH, api, money, pct, price, type BookView, type Candle, type Headline, type Market, type PublicAsset, type Summary } from './api';
import { CandleChart, MiniCandles } from './Candles';

export type Popup = 'howto' | 'board' | 'rules' | 'quit';

interface Props {
  assets: PublicAsset[];
  test: boolean;
  /** A pop-up is open over the screen: the market waits until it's closed. */
  hold: boolean;
  onOpen: (p: Popup) => void;
  onDone: (s: Summary) => void;
  onError: (msg: string) => void;
  /** Tells the page which run is on, so it can be quit from the pop-up. */
  onRun?: (id: string) => void;
  /** The pretend market behind the Coming soon and start cards: no keys, nothing saved. */
  demo?: Market;
}

const TAG_LABEL = { confirmed: 'Confirmed', rumor: 'Rumor', world: 'World' } as const;
const PRESETS = [500, 1000, 2500, 5000];
const RANGES = [
  [20, '20 days'],
  [50, '50 days'],
  [160, 'All'],
] as const;

const toCandle = (p: number[]): Candle => [p[0], Math.max(...p), Math.min(...p), p[p.length - 1]];
const dayOf = (step: number) => Math.floor(step / DAY_STEPS);
const amountOf = (s: string) => Math.round(Number(s.replace(/[$,\s]/g, '')) * 100) / 100;
const whole = (x: number) => `$${Math.round(x).toLocaleString('en-US')}`;
/** The cards along the top are narrow, so big prices leave off the cents. */
const tilePrice = (x: number) => (x >= 10_000 ? whole(x) : price(x));
const qtyText = (q: number) => q.toLocaleString('en-US', { maximumFractionDigits: q < 1 ? 5 : 2 });

export function Trading({ assets, test, hold, onOpen, onDone, onError, onRun, demo }: Props) {
  const client = demo ?? api;
  const [run, setRun] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState<'wait' | 'open' | 'done'>('wait');
  const [paused, setPaused] = useState(false);
  const [history, setHistory] = useState<Candle[][]>(() => assets.map(() => []));
  const [prices, setPrices] = useState<number[][]>(() => assets.map(() => []));
  const [feed, setFeed] = useState<Headline[]>([]);
  const [book, setBook] = useState<BookView>({ cash: START_CASH, value: START_CASH, fees: 0, pos: [] });
  const [sel, setSel] = useState(assets[0]?.id ?? '');
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [amount, setAmount] = useState('1000');
  const [show, setShow] = useState<number>(50);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [offline, setOffline] = useState(false);
  const have = useRef(0);
  const finished = useRef(false);
  /** Goes up with every order and pause, so an answer already on its way can't undo what they changed. */
  const changes = useRef(0);
  const askNow = useRef(() => {});
  const strip = useRef<HTMLDivElement>(null);

  // Start a run, or rejoin the one already going
  useEffect(() => {
    let off = false;
    client
      .start()
      .then((r) => {
        if (off) return;
        setRun(r.run);
        onRun?.(r.run);
      })
      .catch((e: Error) => !off && onError(e.message));
    return () => {
      off = true;
    };
  }, [onError, onRun, client]);

  const finish = useCallback(
    async (id: string) => {
      if (finished.current) return;
      finished.current = true;
      for (let i = 0; i < 20; i++) {
        try {
          return onDone(await client.finish(id));
        } catch (e) {
          if (e instanceof ApiError && e.status === 404) return onError('This run could not be found.');
          setOffline(true);
          await new Promise((r) => setTimeout(r, 1500));
        }
      }
      onError('Could not reach the server. Your score is saved: open this page again to see it.');
    },
    [onDone, onError, client],
  );

  // Ask the server what has happened, once a second (now and then while paused)
  useEffect(() => {
    if (!run) return;
    let timer: ReturnType<typeof setTimeout>;
    let stop = false;
    let fails = 0;
    let asking = false;
    const tick = async () => {
      if (asking) return;
      asking = true;
      clearTimeout(timer);
      const seen = changes.current;
      let wait = 1000;
      try {
        const t = await client.tick(run, have.current);
        if (stop) return;
        fails = 0;
        setOffline(false);
        if (seen === changes.current) {
          setBook(t.book);
          setPaused(t.paused);
        }
        if (t.paused) wait = 10_000;
        if (t.phase === 'done') {
          setPhase('done');
          return void finish(run);
        }
        setPhase('open');
        setStep(t.step);
        if (t.history) setHistory(t.history);
        if (t.prices && t.from !== undefined) {
          const { from, prices: add } = t;
          setPrices((old) => old.map((p, i) => [...p.slice(0, from), ...add[i]]));
          have.current = from + (add[0]?.length ?? 0);
        }
        if (t.headlines) setFeed((old) => (t.headlines!.length === old.length ? old : [...t.headlines!].reverse()));
      } catch (e) {
        if (stop) return;
        if (e instanceof ApiError && e.status === 404) return onError('This run has ended.');
        fails++;
        setOffline(true);
        wait = Math.min(5000, 1000 * fails);
      } finally {
        asking = false;
      }
      if (!stop) timer = setTimeout(tick, wait);
    };
    askNow.current = tick;
    tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [run, finish, onError, client]);

  const pause = useCallback(
    async (on: boolean) => {
      if (!run || demo) return;
      changes.current++;
      setPaused(on);
      try {
        await client.pause(run, on);
      } catch (e) {
        setPaused(!on);
        if (!(e instanceof ApiError && /over/.test(e.message))) setNote({ text: on ? 'Could not pause. Check your connection.' : 'Could not resume. Check your connection.', bad: true });
      }
      changes.current++;
      askNow.current();
    },
    [run, client, demo],
  );

  // The market waits while a pop-up is open, and carries on after it (unless the player had paused)
  const heldByPopup = useRef(false);
  useEffect(() => {
    if (phase !== 'open') return;
    if (hold && !paused && !heldByPopup.current) {
      heldByPopup.current = true;
      pause(true);
    } else if (!hold && heldByPopup.current) {
      heldByPopup.current = false;
      pause(false);
    }
  }, [hold, paused, phase, pause]);

  const idx = useMemo(() => Object.fromEntries(assets.map((a, i) => [a.id, i])), [assets]);
  const candles = useMemo(
    () =>
      prices.map((p, i) => {
        const days: Candle[] = [];
        for (let s = 0; s < p.length; s += DAY_STEPS) days.push(toCandle(p.slice(s, s + DAY_STEPS)));
        return [...(history[i] ?? []), ...days];
      }),
    [prices, history],
  );
  const last = (id: string) => candles[idx[id]]?.at(-1)?.[3];
  /** Change since the day before closed. */
  const change = (id: string) => {
    const c = candles[idx[id]];
    return c && c.length > 1 ? c[c.length - 1][3] / c[c.length - 2][3] - 1 : 0;
  };
  const worth = (id: string) => (book.pos.find((x) => x.asset === id)?.qty ?? 0) * (last(id) ?? 0);

  const asset = assets[idx[sel]];
  const held = book.pos.find((p) => p.asset === sel);
  const value = book.cash + book.pos.reduce((s, p) => s + worth(p.asset), 0);
  const ret = value / START_CASH - 1;
  const day = dayOf(step);
  const live = phase === 'open' && !paused;
  const newest = feed[0];

  const news = useMemo(() => {
    const m = new Map<number, boolean>();
    for (const h of feed) if (!h.asset || h.asset === sel) m.set(dayOf(h.step), h.asset === sel);
    return m;
  }, [feed, sel]);

  const limit = side === 'buy' ? book.cash : worth(sel);
  const typed = amountOf(amount);
  const problem = !(typed >= 1)
    ? 'Type an amount of $1 or more.'
    : side === 'sell' && !held
      ? `You don't own any ${asset?.name}.`
      : typed > limit + 0.005 && side === 'buy'
        ? `You have ${money(book.cash)} in cash.`
        : null;

  const order = useCallback(
    async (id: string, what: 'buy' | 'sell', dollars: number | 'all') => {
      if (!run || busy || !live) return;
      setBusy(true);
      try {
        const r = await client.order(run, id, what, dollars);
        changes.current++;
        setBook(r.book);
        setNote({ text: `${what === 'buy' ? 'Bought' : 'Sold'} ${qtyText(r.fill.qty)} ${assets[idx[id]].name} at ${price(r.fill.price)} for ${money(r.fill.total)}` });
      } catch (e) {
        const msg = e instanceof ApiError ? e.message : 'Could not reach the server.';
        setNote({ text: msg === 'not enough cash' ? "You don't have that much cash." : msg === 'nothing to sell' ? "You don't own any of this." : msg === 'bad amount' ? 'Type an amount of $1 or more.' : msg, bad: true });
      } finally {
        setBusy(false);
      }
    },
    [run, busy, live, client, assets, idx],
  );

  const max = () => setAmount((Math.floor(limit * 100) / 100).toFixed(2));
  // Selling everything it's worth sells all of it, even if the price moves on the way
  const submit = () => !problem && order(sel, side, side === 'sell' && typed >= limit - 1 ? 'all' : typed);

  const choose = useCallback((id: string) => {
    setSel(id);
    strip.current?.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, []);

  useEffect(() => {
    if (demo) return;
    const onKey = (e: KeyboardEvent) => {
      if (hold || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement;
      if (el?.closest?.('input, textarea, select')) return;
      const k = e.key.toLowerCase();
      if (k === 'arrowright' || k === 'arrowleft') {
        e.preventDefault();
        choose(assets[(idx[sel] + (k === 'arrowright' ? 1 : assets.length - 1)) % assets.length].id);
      } else if (k === 'b') setSide('buy');
      else if (k === 's') setSide('sell');
      else if (k === 'p') pause(!paused);
      else if ('1234'.includes(k)) setAmount(String(PRESETS[+k - 1]));
      else if (k === '5') max();
      else if (k === 'enter' && !el?.closest?.('button, a')) submit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setNote(null), 4000);
    return () => clearTimeout(id);
  }, [note]);

  const tone = (x: number) => (x > 0.00005 ? 'good' : x < -0.00005 ? 'bad' : undefined);

  return (
    <div className="ct-trade">
      <header className="ct-bar">
        <div className="ct-day">
          <b>
            Day {day + 1} <span>of {DAYS}</span>
          </b>
          <i aria-hidden>
            <i style={{ width: `${((step + 1) / (DAYS * DAY_STEPS)) * 100}%` }} />
          </i>
        </div>
        <Stat label="Account value" value={money(value)} />
        <Stat label="Total return" value={pct(ret)} tone={tone(ret)} />
        <Stat label="Cash" value={money(book.cash)} />
        {test && <span className="ct-test">Test run</span>}
        <nav className="ct-menu" aria-label="Contest">
          <button className="ct-btn ct-btn-main" onClick={() => pause(!paused)} disabled={phase !== 'open'}>
            {paused && !hold ? 'Resume' : 'Pause'}
          </button>
          <button className="ct-btn" onClick={() => onOpen('howto')}>
            How to play
          </button>
          <button className="ct-btn" onClick={() => onOpen('board')}>
            Leaderboard
          </button>
          <button className="ct-btn" onClick={() => onOpen('rules')}>
            Rules
          </button>
          <button className="ct-btn" onClick={() => onOpen('quit')}>
            Quit
          </button>
        </nav>
      </header>

      <div className="ct-strip" ref={strip} role="group" aria-label="Stocks and coins">
        {assets.map((a) => {
          const c = change(a.id);
          const own = worth(a.id);
          return (
            <button key={a.id} data-id={a.id} className={`ct-tile${a.id === sel ? ' on' : ''}`} onClick={() => choose(a.id)} aria-pressed={a.id === sel}>
              <b>{a.name}</b>
              <span className="ct-tile-px">{last(a.id) !== undefined ? tilePrice(last(a.id)!) : '--'}</span>
              <span className={`ct-tile-chg ${tone(c) ?? ''}`}>{pct(c)}</span>
              <MiniCandles candles={(candles[idx[a.id]] ?? []).slice(-14)} />
              <span className="ct-tile-own">{own > 0 ? `Own ${whole(own)}` : a.kind === 'coin' ? 'Crypto' : a.id}</span>
            </button>
          );
        })}
      </div>

      <div className="ct-flash" aria-live="polite">
        {offline ? (
          <b className="bad">Reconnecting...</b>
        ) : newest ? (
          <>
            <span className={`ct-tag ct-tag-${newest.tag}`}>{TAG_LABEL[newest.tag]}</span>
            <b>{newest.text}</b>
            <span className="ct-dim">Day {dayOf(newest.step) + 1}</span>
          </>
        ) : (
          <span className="ct-dim">Headlines show up here every 5 to 10 days.</span>
        )}
      </div>

      <div className="ct-body">
        <section className="ct-panel ct-main" aria-label={asset?.name}>
          {asset && (
            <>
              <div className="ct-main-head">
                <div>
                  <h2>
                    {asset.name} <span className="ct-dim">{asset.id}</span>
                  </h2>
                  <p className="ct-dim">{asset.what}</p>
                </div>
                <div className="ct-main-px">
                  <b>{last(sel) !== undefined ? price(last(sel)!) : '--'}</b>
                  <span className={tone(change(sel))}>{pct(change(sel))} today</span>
                </div>
                <div className="ct-ranges" role="group" aria-label="Chart range">
                  {RANGES.map(([n, label]) => (
                    <button key={n} className={show === n ? 'on' : ''} aria-pressed={show === n} onClick={() => setShow(n)}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <CandleChart name={asset.name} candles={candles[idx[sel]] ?? []} before={history[idx[sel]]?.length ?? 0} show={show} paidAt={held ? held.paid / held.qty : undefined} news={news} />
              <p className="ct-also">
                <b>Also moves with:</b> {asset.alsoAffectedBy}
              </p>
            </>
          )}
        </section>

        <section className="ct-panel ct-ticket" aria-label="Order">
          <div className="ct-sides" role="group" aria-label="Buy or sell">
            <button className={side === 'buy' ? 'on buy' : ''} aria-pressed={side === 'buy'} onClick={() => setSide('buy')}>
              Buy
            </button>
            <button className={side === 'sell' ? 'on sell' : ''} aria-pressed={side === 'sell'} onClick={() => setSide('sell')}>
              Sell
            </button>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <label className="ct-amount">
              <span>
                {side === 'buy' ? 'How much to put in' : 'How much to sell'}
                <em>
                  {side === 'buy' ? 'Cash' : 'You own'} {money(limit)}
                </em>
              </span>
              <span className="ct-amount-box">
                <i>$</i>
                <input value={amount} inputMode="decimal" autoComplete="off" onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, '').slice(0, 12))} onFocus={(e) => e.target.select()} aria-describedby="ct-order-info" />
              </span>
            </label>
            <div className="ct-presets">
              {PRESETS.map((p) => (
                <button type="button" key={p} className={typed === p ? 'on' : ''} disabled={p > limit} onClick={() => setAmount(String(p))}>
                  ${p.toLocaleString('en-US')}
                </button>
              ))}
              <button type="button" disabled={limit < 1} onClick={max}>
                {side === 'buy' ? 'All cash' : 'All of it'}
              </button>
            </div>
            <p id="ct-order-info" className={`ct-info${problem ? ' warn' : ''}`}>
              {problem ?? `About ${qtyText((Math.min(typed, side === 'sell' ? limit : typed) * (side === 'buy' ? 1 - FEE : 1)) / (last(sel) || 1))} ${asset?.kind === 'coin' ? 'coins' : 'shares'}, with a ${money(Math.min(typed, limit || typed) * FEE)} fee (0.4%)`}
            </p>
            <button className={`ct-btn ct-go ${side}`} disabled={busy || !live || !!problem}>
              {paused ? 'Paused' : `${side === 'buy' ? 'Buy' : 'Sell'} ${asset?.name}`}
            </button>
          </form>
          <p className={`ct-note${note?.bad ? ' bad' : ''}`} role="status">
            {note?.text}
          </p>
        </section>

        <section className="ct-panel ct-pos" aria-label="What you own">
          <h3>What you own</h3>
          {book.pos.length === 0 ? (
            <p className="ct-dim">Nothing yet. What you buy stays yours until you sell it or day {DAYS} ends.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Worth now</th>
                  <th className="ct-hide-s">Paid</th>
                  <th>Gain or loss</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {book.pos.map((p) => {
                  const now = worth(p.asset);
                  const gain = now - p.paid;
                  return (
                    <tr key={p.asset}>
                      <td>
                        <button className="ct-link" onClick={() => choose(p.asset)}>
                          {assets[idx[p.asset]]?.name}
                        </button>
                      </td>
                      <td>{money(now)}</td>
                      <td className="ct-hide-s">{money(p.paid)}</td>
                      <td className={tone(gain)}>
                        {gain >= 0 ? '+' : ''}
                        {money(gain)} ({pct(now / p.paid - 1, 1)})
                      </td>
                      <td>
                        <button className="ct-btn ct-btn-s" disabled={busy || !live} onClick={() => order(p.asset, 'sell', 'all')}>
                          Sell all
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>

        <section className="ct-panel ct-news" aria-label="News">
          <h3>
            News <span className="ct-dim">all made up</span>
          </h3>
          {feed.length === 0 && <p className="ct-dim">No headlines yet.</p>}
          <ul>
            {feed.map((h) => (
              <li key={h.id}>
                <span className="ct-dim">Day {dayOf(h.step) + 1}</span>
                <span className={`ct-tag ct-tag-${h.tag}`}>{TAG_LABEL[h.tag]}</span>
                {h.asset ? (
                  <button className="ct-link" onClick={() => choose(h.asset!)}>
                    {h.text}
                  </button>
                ) : (
                  <span>{h.text}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
      <p className="ct-fine">A game with pretend money. Company names are real, but every price move and headline is made up. Not investing advice.</p>

      {paused && !hold && (
        <div className="ct-paused" role="dialog" aria-label="Paused">
          <div>
            <h2>Paused on day {day + 1}</h2>
            <p>Prices, news and days are all stopped. Take as long as you need.</p>
            <button className="ct-btn ct-btn-main ct-btn-big" onClick={() => pause(false)} autoFocus>
              Resume
            </button>
          </div>
        </div>
      )}
      {phase === 'wait' && !demo && (
        <div className="ct-paused">
          <div>
            <p>Opening the market...</p>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="ct-stat">
      <span>{label}</span>
      <b className={tone}>{value}</b>
    </div>
  );
}

'use client';
/**
 * The trading screen: five one-minute days of 15 made-up assets. Everything shown comes from the
 * server once it has happened; Buy and Sell only send what to do, and the server fills it at its
 * own price. Works by touch, mouse and keyboard (arrows pick an asset, 1, 2, 3 buy 25%, 50% or
 * all, S sells, left and right switch Stocks and Crypto). If the connection drops it shows
 * Reconnecting and picks the same run back up.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, CARD_MS, DAY_MS, DAY_NAMES, START_CASH, STEP_MS, api, money, pct, price, type Api, type BookView, type Headline, type PublicAsset, type Summary } from './api';

interface Props {
  assets: PublicAsset[];
  test: boolean;
  onDone: (s: Summary) => void;
  onQuit: () => void;
  onError: (msg: string) => void;
  /** The Coming soon page's pretend market. The screen only plays along: no keys, nothing saved. */
  demo?: Pick<Api, 'start' | 'tick' | 'order' | 'finish'>;
}

interface FeedItem extends Headline {
  day: number;
}

const RUN_KEY = 'fc-compete-run';
const TAG_LABEL = { confirmed: 'Confirmed', rumor: 'Rumor', world: 'World' } as const;

export function Trading({ assets, test, onDone, onQuit, onError, demo }: Props) {
  const client = demo ?? api;
  const [run, setRun] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const [day, setDay] = useState(0);
  const [phase, setPhase] = useState<'card' | 'open' | 'done'>('card');
  const [prices, setPrices] = useState<number[][]>(() => assets.map(() => []));
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [book, setBook] = useState<BookView>({ cash: START_CASH, value: START_CASH, fees: 0, pos: [] });
  const [tab, setTab] = useState<'stock' | 'coin'>('stock');
  const [sel, setSel] = useState(assets[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [offline, setOffline] = useState(false);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [nowLocal, setNowLocal] = useState(Date.now());
  const offset = useRef(0);
  const state = useRef({ day: 0, have: 0 });
  const finished = useRef(false);

  // Start a run, or rejoin the one already going
  useEffect(() => {
    let off = false;
    client
      .start()
      .then((r) => {
        if (off) return;
        offset.current = r.now - Date.now();
        setRun(r.run);
        setStartedAt(r.startedAt);
        try {
          if (!demo) localStorage.setItem(RUN_KEY, r.run);
        } catch {}
      })
      .catch((e: Error) => onError(e.message));
    return () => {
      off = true;
    };
  }, [onError, client, demo]);

  const finish = useCallback(
    async (id: string) => {
      if (finished.current) return;
      finished.current = true;
      for (let i = 0; i < 20; i++) {
        try {
          const s = await client.finish(id);
          try {
            if (!demo) localStorage.removeItem(RUN_KEY);
          } catch {}
          onDone(s);
          return;
        } catch (e) {
          if (e instanceof ApiError && e.status === 404) return onError('This run could not be found.');
          setOffline(true);
          await new Promise((r) => setTimeout(r, 1500));
        }
      }
      onError('Could not reach the server. Your score is saved: open the contest page again to see it.');
    },
    [onDone, onError, client, demo],
  );

  // Ask the server what has happened, once a second
  useEffect(() => {
    if (!run) return;
    let timer: ReturnType<typeof setTimeout>;
    let stop = false;
    let fails = 0;
    const tick = async () => {
      try {
        const t = await client.tick(run, state.current.day, state.current.have);
        if (stop) return;
        fails = 0;
        setOffline(false);
        offset.current = t.now - Date.now();
        setBook(t.book);
        setPhase(t.phase);
        if (t.phase === 'done') return finish(run);
        if (t.day !== state.current.day) {
          state.current = { day: t.day, have: 0 };
          setPrices(assets.map(() => []));
        }
        setDay(t.day);
        if (t.prices && t.from !== undefined) {
          const from = t.from;
          const add = t.prices;
          setPrices((old) => old.map((p, i) => [...p.slice(0, from), ...add[i]]));
          state.current.have = from + (add[0]?.length ?? 0);
        }
        if (t.headlines?.length) {
          const hs = t.headlines;
          setFeed((old) => {
            const seen = new Set(old.map((h) => `${h.day}:${h.id}`));
            const fresh = hs.filter((h) => !seen.has(`${t.day}:${h.id}`)).map((h) => ({ ...h, day: t.day }));
            return fresh.length ? [...fresh.reverse(), ...old] : old;
          });
        }
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return onError('This run has ended.');
        fails++;
        setOffline(true);
      }
      if (!stop) timer = setTimeout(tick, fails ? Math.min(5000, 1000 * fails) : 1000);
    };
    tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [run, assets, finish, onError, client]);

  // A smooth countdown between ticks
  useEffect(() => {
    const id = setInterval(() => setNowLocal(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  const serverNow = nowLocal + offset.current;
  const into = startedAt ? serverNow - startedAt - day * (CARD_MS + DAY_MS) : 0;
  const cardLeft = Math.max(0, Math.ceil((CARD_MS - into) / 1000));
  const dayLeft = Math.max(0, Math.ceil((CARD_MS + DAY_MS - into) / 1000));

  const idx = useMemo(() => Object.fromEntries(assets.map((a, i) => [a.id, i])), [assets]);
  const last = (id: string) => {
    const p = prices[idx[id]];
    return p?.length ? p[p.length - 1] : undefined;
  };
  const change = (id: string) => {
    const p = prices[idx[id]];
    return p?.length > 1 ? p[p.length - 1] / p[0] - 1 : 0;
  };
  const shown = assets.filter((a) => a.kind === tab);
  const asset = assets[idx[sel]];
  const held = book.pos.find((p) => p.asset === sel);
  const heldValue = (id: string) => {
    const p = book.pos.find((x) => x.asset === id);
    const px = last(id);
    return p && px !== undefined ? p.qty * px : 0;
  };
  const value = book.cash + book.pos.reduce((s, p) => s + heldValue(p.asset), 0);
  const ret = value / START_CASH - 1;

  const order = useCallback(
    async (side: 'buy' | 'sell', share?: number) => {
      if (!run || busy || phase !== 'open') return;
      setBusy(true);
      try {
        const r = await client.order(run, sel, side, share);
        setBook(r.book);
        const name = assets[idx[sel]]?.name;
        setNote({ text: side === 'buy' ? `Bought ${name} at ${price(r.fill.price)} (fee ${money(r.fill.fee)})` : `Sold ${name} at ${price(r.fill.price)} (fee ${money(r.fill.fee)})` });
      } catch (e) {
        const msg = e instanceof ApiError ? e.message : 'Could not reach the server.';
        setNote({ text: msg === 'no cash' ? 'No cash left to spend. Sell something first.' : msg === 'nothing to sell' ? "You don't own any of this." : msg, bad: true });
      } finally {
        setBusy(false);
      }
    },
    [run, busy, phase, sel, assets, idx, client],
  );

  // Keyboard: arrows to pick, 1 2 3 to buy, S to sell
  useEffect(() => {
    if (demo) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input, textarea, select') || confirmQuit) return;
      const list = assets.filter((a) => a.kind === tab);
      const i = list.findIndex((a) => a.id === sel);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const n = list[(i + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length];
        if (n) setSel(n.id);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const t = tab === 'stock' ? 'coin' : 'stock';
        setTab(t);
        setSel(assets.find((a) => a.kind === t)!.id);
      } else if (e.key === '1') order('buy', 0.25);
      else if (e.key === '2') order('buy', 0.5);
      else if (e.key === '3') order('buy', 1);
      else if (e.key === 's' || e.key === 'S' || e.key === '0') order('sell');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [assets, tab, sel, order, confirmQuit, demo]);

  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setNote(null), 3500);
    return () => clearTimeout(id);
  }, [note]);

  const quit = async () => {
    if (run) await client.finish(run, true).catch(() => {});
    try {
      localStorage.removeItem(RUN_KEY);
    } catch {}
    finished.current = true;
    onQuit();
  };

  const series = prices[idx[sel]] ?? [];

  return (
    <div className="ct-trade">
      <header className="ct-bar">
        <div className="ct-bar-day">
          <b className="ct-pixel">{DAY_NAMES[day]}</b>
          <span>Day {day + 1} of 5</span>
        </div>
        <Stat label="Time left" value={phase === 'open' ? `0:${String(Math.min(60, dayLeft)).padStart(2, '0')}` : '--'} warn={phase === 'open' && dayLeft <= 10} />
        <Stat label="Cash" value={money(book.cash)} />
        <Stat label="Total value" value={money(value)} />
        <Stat label="Total return" value={pct(ret)} tone={ret > 0.00005 ? 'good' : ret < -0.00005 ? 'bad' : undefined} />
        {test && <span className="ct-test">Test run</span>}
        <button className="ct-link ct-quit" onClick={() => setConfirmQuit(true)}>
          Quit
        </button>
      </header>

      {offline && (
        <div className="ct-offline" role="status">
          Reconnecting...
        </div>
      )}

      <div className="ct-body">
        <section className="ct-list ct-panel" aria-label="Assets">
          <div className="ct-tabs" role="tablist">
            {(['stock', 'coin'] as const).map((k) => (
              <button
                key={k}
                role="tab"
                aria-selected={tab === k}
                className={tab === k ? 'on' : ''}
                onClick={() => {
                  setTab(k);
                  if (asset?.kind !== k) setSel(assets.find((a) => a.kind === k)!.id);
                }}
              >
                {k === 'stock' ? 'Stocks' : 'Crypto'}
              </button>
            ))}
          </div>
          <ul>
            {shown.map((a) => {
              const c = change(a.id);
              const own = heldValue(a.id);
              return (
                <li key={a.id}>
                  <button className={`ct-row${a.id === sel ? ' on' : ''}`} onClick={() => setSel(a.id)} aria-pressed={a.id === sel}>
                    <span className="ct-row-name">
                      <b>{a.name}</b>
                      {own > 0 && <i className="ct-own">You own {money(own)}</i>}
                    </span>
                    <span className="ct-row-px">{last(a.id) !== undefined ? price(last(a.id)!) : '--'}</span>
                    <span className={`ct-row-chg ${c > 0 ? 'good' : c < 0 ? 'bad' : ''}`}>{last(a.id) !== undefined ? pct(c) : ''}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="ct-detail ct-panel" aria-label={asset?.name}>
          {asset && (
            <>
              <div className="ct-detail-head">
                <div>
                  <h2 className="ct-pixel">{asset.name}</h2>
                  <p className="ct-what">
                    {asset.kind === 'coin' ? 'Coin' : 'Stock'} · {asset.what}
                  </p>
                </div>
                <div className="ct-detail-px">
                  <b>{last(asset.id) !== undefined ? price(last(asset.id)!) : '--'}</b>
                  <span className={change(asset.id) > 0 ? 'good' : change(asset.id) < 0 ? 'bad' : ''}>{pct(change(asset.id))} today</span>
                </div>
              </div>
              <Chart series={series} paidAt={held ? held.paid / held.qty : undefined} />
              <p className="ct-also">
                <b>Also affected by:</b> {asset.alsoAffectedBy}
              </p>
              <div className="ct-hold">
                {held ? (
                  <>
                    You own {money(heldValue(asset.id))} ({held.qty < 1 ? held.qty.toFixed(4) : held.qty.toFixed(2)} {asset.kind === 'coin' ? 'coins' : 'shares'}), paid {money(held.paid)}:{' '}
                    <b className={heldValue(asset.id) >= held.paid ? 'good' : 'bad'}>{money(heldValue(asset.id) - held.paid)}</b>
                  </>
                ) : (
                  <>You don&apos;t own any {asset.name}.</>
                )}
              </div>
              <div className="ct-actions">
                <div className="ct-buy">
                  <span>Buy with</span>
                  {[
                    [0.25, '25%', '1'],
                    [0.5, '50%', '2'],
                    [1, 'All', '3'],
                  ].map(([s, label, key]) => (
                    <button key={label} className="ct-btn ct-btn-buy" disabled={busy || phase !== 'open' || book.cash < 1} onClick={() => order('buy', s as number)}>
                      {label}
                      <kbd className="ct-key">{key}</kbd>
                    </button>
                  ))}
                </div>
                <button className="ct-btn ct-btn-sell" disabled={busy || phase !== 'open' || !held} onClick={() => order('sell')}>
                  Sell all
                  <kbd className="ct-key">S</kbd>
                </button>
              </div>
              <p className="ct-fee">Every buy and every sell costs 0.4%. Everything is sold at the end of each day.</p>
              {note && (
                <p className={`ct-note${note.bad ? ' bad' : ''}`} role="status">
                  {note.text}
                </p>
              )}
            </>
          )}
        </section>

        <section className="ct-news ct-panel" aria-label="News" aria-live="polite">
          <h3 className="ct-pixel">News</h3>
          {feed.length === 0 && <p className="ct-muted">Headlines appear here as they happen.</p>}
          <ul>
            {feed.map((h) => (
              <li key={`${h.day}:${h.id}`} className={h.day !== day ? 'old' : ''}>
                <span className={`ct-tag ct-tag-${h.tag}`}>{TAG_LABEL[h.tag]}</span>
                <span className="ct-news-text">
                  {h.asset ? (
                    <button className="ct-news-link" onClick={() => {
                      const a = assets[idx[h.asset!]];
                      setTab(a.kind);
                      setSel(a.id);
                    }}>
                      {h.text}
                    </button>
                  ) : (
                    h.text
                  )}
                </span>
                <span className="ct-news-time">
                  {h.day !== day ? DAY_NAMES[h.day].slice(0, 3) : `0:${String(Math.floor((h.step * STEP_MS) / 1000)).padStart(2, '0')}`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {phase === 'card' && run && (
        <div className="ct-card-wrap">
          <div className="ct-card ct-panel" role="status">
            <h2 className="ct-pixel">{DAY_NAMES[day]}</h2>
            {day === 0 ? <p>You have {money(START_CASH)} of pretend money. Get ready.</p> : <p>Everything was sold at yesterday&apos;s close. You have {money(book.cash)} ({pct(book.cash / START_CASH - 1)}).</p>}
            <p className="ct-card-count">Trading starts in {cardLeft || 1}</p>
          </div>
        </div>
      )}

      {!run && (
        <div className="ct-card-wrap">
          <div className="ct-card ct-panel">
            <p>Opening the market...</p>
          </div>
        </div>
      )}

      {confirmQuit && (
        <div className="ct-card-wrap" role="dialog" aria-modal="true" aria-label="Quit this run?">
          <div className="ct-card ct-panel">
            <h2 className="ct-pixel">Quit this run?</h2>
            <p>Quitting ends the run with no score. You can start a new one right away.</p>
            <div className="ct-row-btns">
              <button className="ct-btn" onClick={() => setConfirmQuit(false)} autoFocus>
                Keep trading
              </button>
              <button className="ct-btn ct-btn-sell" onClick={quit}>
                Quit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, tone, warn }: { label: string; value: string; tone?: 'good' | 'bad'; warn?: boolean }) {
  return (
    <div className={`ct-stat${warn ? ' warn' : ''}`}>
      <span>{label}</span>
      <b className={tone}>{value}</b>
    </div>
  );
}

/** A small live chart of today's prices, with the price you paid as a dashed line. */
function Chart({ series, paidAt }: { series: number[]; paidAt?: number }) {
  const W = 240;
  const H = 90;
  if (series.length < 2) return <div className="ct-chart ct-chart-empty">The chart starts at the opening bell.</div>;
  const all = paidAt ? [...series, paidAt] : series;
  let lo = Math.min(...all);
  let hi = Math.max(...all);
  const pad = (hi - lo) * 0.12 || hi * 0.004;
  lo -= pad;
  hi += pad;
  const y = (p: number) => H - ((p - lo) / (hi - lo)) * H;
  const x = (i: number) => (i / 119) * W;
  const pts = series.map((p, i) => `${x(i).toFixed(1)},${y(p).toFixed(1)}`).join(' ');
  const up = series[series.length - 1] >= series[0];
  return (
    <svg className="ct-chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Price today, ${up ? 'up' : 'down'} ${pct(series[series.length - 1] / series[0] - 1)}`}>
      <line x1="0" x2={W} y1={y(series[0])} y2={y(series[0])} className="ct-chart-open" />
      {paidAt && <line x1="0" x2={W} y1={y(paidAt)} y2={y(paidAt)} className="ct-chart-paid" />}
      <polyline points={pts} className={up ? 'ct-chart-up' : 'ct-chart-down'} />
    </svg>
  );
}

'use client';
/**
 * Earnings Desk's terminal: the page on the middle monitor. The scene lays it over the glass, so it
 * sizes itself to its own box (container units in globals.css). Four screens: research before the
 * report, the report, the live session, and what the day showed.
 */
import { SimGoal, SimHelp } from './SimTutorial';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { cls } from '@/ui/format';
import { isPaused } from '@/store/ui';
import {
  BOOK, DISCOUNT, OPTION_COST, PICKS, SESSION_SECONDS, TICKS, bookNow, clues, company, dayPnl, dcf, exposure, flatten, impliedGrowth, openPrice, optionsNow, payoff, premiumLimit, priceNow, setLeg, skipToClose, stockLimit, totalPnl,
  type Company, type Desk, type Leg, type Row,
} from '@/game/sims/earningsDesk';
import { desk, leaveDesk, money, next, onDesk, release, ring } from './deskRun';
import { Roll } from './SimFeedback';
import { EdgeBadge } from './EdgeBadge';

const AMBER = '#eaa53a';
const UP = '#5fb873';
const DOWN = '#e3684f';
const INK = '#e8e4da';
const DIM = '#98a09e';
const LINE = '#2c3134';
const BLUE = '#86b4dc';
const MONO = "ui-monospace, 'SF Mono', Menlo, Consolas, monospace";
const pct = (v: number, d = 1) => `${v > 0 ? '+' : ''}${(v * 100).toFixed(d)}%`;
const usd = (v: number) => `$${v.toFixed(2)}`;
const tone = (v: number) => (v > 0.5 ? 'up' : v < -0.5 ? 'down' : '');

/* ───────── Terms: point at any underlined word for a plain definition ───────── */

const TERMS: Record<string, [string, string]> = {
  consensus: ['Consensus', 'The average of what Wall Street analysts forecast. A stock reacts to results against this number, not to whether they were good.'],
  implied: ['Expected move', 'How far options prices say the stock will move on the report, up or down. About two reports in three land inside it.'],
  receivables: ['Receivable days', 'How long customers take to pay. When it climbs, the company may be booking sales early on easy terms.'],
  inventory: ['Inventory days', 'How long goods sit before they sell. When it climbs, demand is slowing and markdowns may follow.'],
  ocf: ['Operating cash flow', 'Cash the business actually brought in. Healthy companies collect at least as much cash as they report in net income.'],
  deferred: ['Deferred revenue', 'Cash already collected for service not yet delivered. It becomes revenue later, so its growth points to future sales.'],
  data: ['Outside data', 'Card receipts, foot traffic and app use, sold to funds. It hints at sales before the company reports them.'],
  margin: ['Gross margin', 'What is left from each dollar of sales after the direct cost of making the product.'],
  dcf: ['Discounted cash flow', `Adds up the cash a company should produce over time, marked down ${DISCOUNT * 100}% a year because money later is worth less than money now.`],
  reverse: ['Growth in the price', 'A discounted cash flow run backwards: how fast sales must grow for today\'s price to be fair. If that looks too fast, good news may already be paid for.'],
  long: ['Long', 'You own the stock and gain if it rises.'],
  short: ['Short', 'You sell borrowed shares and gain if the price falls. Losses have no ceiling, because a price can keep rising.'],
  call: ['Call option', 'The right to buy at today\'s price until Friday. It gains if the stock jumps. The most you can lose is what you paid.'],
  put: ['Put option', 'The right to sell at today\'s price until Friday. It gains if the stock drops. The most you can lose is what you paid.'],
  crush: ['Volatility crush', 'Options are expensive before a report because nobody knows the result. Once it is out that extra value disappears, even if you guessed the direction.'],
  beta: ['Beta', 'How much the stock tends to move when the whole market moves 1%. A beta of 1.4 means about 1.4%.'],
  hedge: ['Index hedge', 'Shorting the whole market against your stock. If the market drops, the hedge gains what your stock loses, which leaves only the company\'s own move.'],
  shortint: ['Short interest', 'The share of stock that has been sold short. Above about 15%, good news forces short sellers to buy back at once, and the price can jump further: a squeeze.'],
  oneoff: ['One-time gain', 'Income that will not repeat, such as selling a building. It lifts earnings per share this quarter and says nothing about the business.'],
  guidance: ['Guidance', 'What the company now says about coming quarters. Prices look ahead, so this often matters more than the results.'],
  alpha: ['Stock move', 'What the company did beyond what the market and its beta explain. Investors call it alpha, and it is what research is paid for.'],
  drawdown: ['Risk limits', 'Real trading firms cut a book\'s limits after a loss of around 5% and close it at around 10%. Surviving comes first.'],
};
const TermCtx = createContext<(id: string | null) => void>(() => {});
function T({ id, children }: { id: string; children: ReactNode }) {
  const set = useContext(TermCtx);
  return (
    <button type="button" className="dk-term" onPointerEnter={() => set(id)} onFocus={() => set(id)} onClick={() => set(id)}>
      {children}
    </button>
  );
}

/* ───────── Charts ───────── */

function Plot({ draw, deps, label, className }: { draw: (c: CanvasRenderingContext2D, w: number, h: number, fs: number) => void; deps: unknown[]; label: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState([0, 0]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize([el.clientWidth, el.clientHeight]));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const el = ref.current;
    const [w, h] = size;
    if (!el || w < 4 || h < 4) return;
    const k = Math.min(2, window.devicePixelRatio || 1);
    el.width = Math.round(w * k);
    el.height = Math.round(h * k);
    const c = el.getContext('2d')!;
    c.scale(k, k);
    c.clearRect(0, 0, w, h);
    draw(c, w, h, Math.max(10, Math.min(13, w / 42)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, ...deps]);
  return <canvas ref={ref} className={cls('dk-plot', className)} role="img" aria-label={label} />;
}
function write(c: CanvasRenderingContext2D, t: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left') {
  c.font = `600 ${size}px ${MONO}`;
  c.fillStyle = color;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillText(t, x, y);
}
/** A label that never runs off the chart. */
function tagAt(c: CanvasRenderingContext2D, t: string, x: number, y: number, size: number, color: string, w: number) {
  c.font = `600 ${size}px ${MONO}`;
  const tw = c.measureText(t).width;
  const left = Math.max(2, Math.min(w - tw - 8, x - tw / 2));
  c.fillStyle = '#101213';
  c.fillRect(left - 3, y - size * 0.75, tw + 6, size * 1.5);
  write(c, t, left, y, size, color);
}

/** Three months of closes, then the range options expect. */
function PastChart({ c }: { c: Company }) {
  return (
    <Plot
      label={`Price over three months, now ${usd(c.price)}`}
      deps={[c]}
      draw={(g, w, h, fs) => {
        const hi = Math.max(...c.past, c.price * (1 + c.implied)) * 1.01;
        const lo = Math.min(...c.past, c.price * (1 - c.implied)) * 0.99;
        const end = w * 0.8;
        const X = (i: number) => (i / (c.past.length - 1)) * end;
        const Y = (v: number) => fs + (1 - (v - lo) / (hi - lo)) * (h - fs * 2.4);
        for (let i = 0; i < 4; i++) {
          const v = lo + ((hi - lo) * (i + 0.5)) / 4;
          g.strokeStyle = LINE;
          g.beginPath();
          g.moveTo(0, Y(v));
          g.lineTo(w, Y(v));
          g.stroke();
          write(g, v.toFixed(0), 2, Y(v) - fs * 0.6, fs * 0.9, DIM);
        }
        g.fillStyle = 'rgba(134,180,220,0.16)';
        g.beginPath();
        g.moveTo(end, Y(c.price));
        g.lineTo(w, Y(c.price * (1 + c.implied)));
        g.lineTo(w, Y(c.price * (1 - c.implied)));
        g.fill();
        write(g, pct(c.implied), w - 2, Y(c.price * (1 + c.implied)) + fs * 0.8, fs, BLUE, 'right');
        write(g, pct(-c.implied), w - 2, Y(c.price * (1 - c.implied)) - fs * 0.8, fs, BLUE, 'right');
        g.strokeStyle = AMBER;
        g.lineWidth = 1.6;
        g.beginPath();
        c.past.forEach((v, i) => (i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v))));
        g.stroke();
        g.fillStyle = AMBER;
        g.beginPath();
        g.arc(end, Y(c.price), 3.4, 0, 7);
        g.fill();
        write(g, '3 months ago', 2, h - fs * 0.6, fs * 0.9, DIM);
        write(g, 'Today', end, h - fs * 0.6, fs * 0.9, DIM, 'center');
        write(g, 'After report', w - 2, h - fs * 0.6, fs * 0.9, DIM, 'right');
      }}
    />
  );
}

/** Fair value for every growth rate, with the market's assumption, last year and your guess marked. */
function ValueChart({ c, guess }: { c: Company; guess: number }) {
  const implied = impliedGrowth(c);
  return (
    <Plot
      className="tall"
      label={`Worth ${usd(dcf(c, guess))} a share at ${pct(guess)} growth. The price assumes ${pct(implied)}.`}
      deps={[c, guess]}
      draw={(g, w, h, fs) => {
        const G0 = 0;
        const G1 = Math.max(0.45, implied + 0.08);
        const top = dcf(c, G1);
        const X = (v: number) => fs * 3 + ((v - G0) / (G1 - G0)) * (w - fs * 4);
        const Y = (v: number) => fs + (1 - v / top) * (h - fs * 3.4);
        g.strokeStyle = LINE;
        for (let v = 0; v <= G1; v += 0.1) {
          g.beginPath();
          g.moveTo(X(v), fs);
          g.lineTo(X(v), h - fs * 2.2);
          g.stroke();
          write(g, `${Math.round(v * 100)}%`, X(v), h - fs * 1.4, fs * 0.9, DIM, 'center');
        }
        write(g, 'Sales growth for the next four years', w / 2, h - fs * 0.4, fs * 0.85, DIM, 'center');
        // Today's price across
        g.setLineDash([4, 4]);
        g.strokeStyle = INK;
        g.beginPath();
        g.moveTo(X(G0), Y(c.price));
        g.lineTo(w, Y(c.price));
        g.stroke();
        g.setLineDash([]);
        g.strokeStyle = AMBER;
        g.lineWidth = 2;
        g.beginPath();
        for (let i = 0; i <= 60; i++) {
          const v = G0 + ((G1 - G0) * i) / 60;
          if (i) g.lineTo(X(v), Y(dcf(c, v)));
          else g.moveTo(X(v), Y(dcf(c, v)));
        }
        g.stroke();
        const dot = (v: number, color: string, r: number) => {
          g.fillStyle = color;
          g.beginPath();
          g.arc(X(v), Y(dcf(c, v)), r, 0, 7);
          g.fill();
        };
        dot(implied, INK, 4.5);
        dot(c.growth, BLUE, 4.5);
        g.strokeStyle = AMBER;
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(X(guess), h - fs * 2.2);
        g.lineTo(X(guess), Y(dcf(c, guess)));
        g.stroke();
        dot(guess, AMBER, 6);
        tagAt(g, `Price ${usd(c.price)}`, X(G0) + fs * 4, Y(c.price) - fs * 0.9, fs, INK, w);
      }}
    />
  );
}

/** Profit and loss across the moves the report could bring. */
function PayoffChart({ s }: { s: Desk }) {
  const c = company(s);
  const b = bookNow(s);
  return (
    <Plot
      className="pay"
      label="Your profit or loss for each possible opening move"
      deps={[c, b.shares, b.calls, b.puts, s.phase]}
      draw={(g, w, h, fs) => {
        const R = c.implied * 2.2;
        const n = 60;
        const v = Array.from({ length: n + 1 }, (_, i) => payoff(s, -R + (2 * R * i) / n));
        const top = Math.max(60_000, ...v.map(Math.abs)) * 1.15;
        const X = (m: number) => ((m + R) / (2 * R)) * w;
        const Y = (p: number) => (h - fs * 1.4) / 2 - (p / top) * ((h - fs * 1.4) / 2 - 2);
        g.fillStyle = 'rgba(134,180,220,0.1)';
        g.fillRect(X(-c.implied), 0, X(c.implied) - X(-c.implied), h - fs * 1.4);
        const area = (good: boolean) => {
          g.fillStyle = good ? 'rgba(95,184,115,0.35)' : 'rgba(227,104,79,0.35)';
          g.beginPath();
          g.moveTo(0, Y(0));
          v.forEach((p, i) => g.lineTo((i / n) * w, Y(good ? Math.max(0, p) : Math.min(0, p))));
          g.lineTo(w, Y(0));
          g.fill();
        };
        area(true);
        area(false);
        g.strokeStyle = DIM;
        g.beginPath();
        g.moveTo(0, Y(0));
        g.lineTo(w, Y(0));
        g.stroke();
        g.strokeStyle = INK;
        g.lineWidth = 1.6;
        g.beginPath();
        v.forEach((p, i) => (i ? g.lineTo((i / n) * w, Y(p)) : g.moveTo(0, Y(p))));
        g.stroke();
        for (const m of [-c.implied, 0, c.implied]) write(g, m ? pct(m) : 'No move', X(m), h - fs * 0.6, fs * 0.9, DIM, 'center');
      }}
    />
  );
}

function LiveChart({ s }: { s: Desk }) {
  const c = company(s);
  return (
    <Plot
      className="tall"
      label={`Live price ${usd(priceNow(s))}`}
      deps={[c, s.tick, s.phase]}
      draw={(g, w, h, fs) => {
        const o = openPrice(c);
        const seen = c.path.slice(0, s.tick + 1).map((v) => v * o);
        const idx = c.index.slice(0, s.tick + 1).map((v) => v * o);
        const pad = c.price * 0.012;
        const hi = Math.max(...seen, c.price, o) + pad;
        const lo = Math.min(...seen, c.price, o) - pad;
        const L = w * 0.1;
        const X = (i: number) => L + (i / TICKS) * (w - L - fs * 5);
        const Y = (v: number) => fs + (1 - (v - lo) / (hi - lo)) * (h - fs * 2.8);
        for (let i = 0; i <= 4; i++) {
          const v = lo + ((hi - lo) * i) / 4;
          g.strokeStyle = LINE;
          g.beginPath();
          g.moveTo(0, Y(v));
          g.lineTo(w - fs * 5, Y(v));
          g.stroke();
          write(g, v.toFixed(2), w - 2, Y(v), fs, DIM, 'right');
        }
        ['9:30', '11:00', '12:30', '2:00', '4:00'].forEach((t, i) => write(g, t, X((i / 4) * TICKS), h - fs * 0.7, fs * 0.9, DIM, i ? 'center' : 'left'));
        // Yesterday's close, then the gap
        g.setLineDash([3, 4]);
        g.strokeStyle = DIM;
        g.beginPath();
        g.moveTo(0, Y(c.price));
        g.lineTo(w - fs * 5, Y(c.price));
        g.stroke();
        g.setLineDash([]);
        write(g, 'Yesterday', 2, Y(c.price) - fs * 0.8, fs * 0.9, DIM);
        g.strokeStyle = BLUE;
        g.globalAlpha = 0.75;
        g.lineWidth = 1.2;
        g.beginPath();
        idx.forEach((v, i) => (i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(0), Y(v))));
        g.stroke();
        g.globalAlpha = 1;
        // Bars of six ticks: open, high, low, close
        const bw = X(6) - X(0);
        for (let i = 0; i < seen.length - 1; i += 6) {
          const k = seen.slice(i, i + 7);
          const a = k[0];
          const z = k[k.length - 1];
          g.strokeStyle = g.fillStyle = z >= a ? UP : DOWN;
          g.lineWidth = 1;
          const x = X(i) + bw / 2;
          g.beginPath();
          g.moveTo(x, Y(Math.max(...k)));
          g.lineTo(x, Y(Math.min(...k)));
          g.stroke();
          g.fillRect(X(i) + bw * 0.18, Math.min(Y(a), Y(z)), bw * 0.64, Math.max(1.5, Math.abs(Y(a) - Y(z))));
        }
        if (s.tick >= c.headline.at) {
          g.strokeStyle = AMBER;
          g.setLineDash([2, 3]);
          g.beginPath();
          g.moveTo(X(c.headline.at), fs);
          g.lineTo(X(c.headline.at), h - fs * 1.8);
          g.stroke();
          g.setLineDash([]);
          write(g, 'News', X(c.headline.at) + 3, fs * 1.2, fs * 0.9, AMBER);
        }
        const now = seen[seen.length - 1];
        g.fillStyle = now >= c.price ? UP : DOWN;
        g.fillRect(w - fs * 5, Y(now) - fs * 0.8, fs * 5, fs * 1.6);
        write(g, now.toFixed(2), w - 3, Y(now), fs, '#101213', 'right');
      }}
    />
  );
}

/* ───────── Pieces ───────── */

const ROW_TERM: Record<string, string> = { 'Gross margin': 'margin', 'Operating cash flow': 'ocf', 'Receivable days': 'receivables', 'Inventory days': 'inventory', 'Deferred revenue': 'deferred' };
/** Change since a year ago: percent for dollars, plain difference for the rest. */
const change = (r: Row) => {
  const a = r.values[0];
  const b = r.values[4];
  if (r.unit === 'm') return pct(b / a - 1, 0);
  const d = r.unit === 'pct' ? (b - a) * 100 : b - a;
  return `${d > 0 ? '+' : ''}${d.toFixed(r.unit === 'pct' ? 1 : 0)}${r.unit === 'pct' ? ' pts' : ''}`;
};
const show = (r: Row, v: number) => (r.unit === 'm' ? v.toLocaleString('en-US') : r.unit === 'pct' ? `${(v * 100).toFixed(1)}%` : v.toFixed(0));

function Accounts({ c, tip }: { c: Company; tip: boolean }) {
  // Analyst network: the line whose reading is strongest, either way
  const key = tip ? [...c.tells].sort((a, b) => Math.abs(b.x) - Math.abs(a.x))[0]?.kind : undefined;
  return (
    <div className="dk-accounts">
      <table className="dk-table tall">
        <thead>
          <tr>
            <th scope="col">$ millions</th>
            {['A year ago', '', '', '', 'Last quarter'].map((t, i) => (
              <th key={i} scope="col">
                {t || `Q${i + 1}`}
              </th>
            ))}
            <th scope="col">Change</th>
          </tr>
        </thead>
        <tbody>
          {c.rows.map((r) => (
            <tr key={r.label} className={cls(key && r.tell === key && 'dk-tip')}>
              <th scope="row">
                {ROW_TERM[r.label] ? <T id={ROW_TERM[r.label]}>{r.label}</T> : r.tell === 'data' ? <T id="data">{r.label}</T> : r.label}
                {key && r.tell === key && <small className="dk-tip-tag">Your contact: watch this</small>}
              </th>
              {r.values.map((v, i) => (
                <td key={i} className={i === 4 ? 'last' : ''}>
                  {show(r, v)}
                </td>
              ))}
              <td className="chg">{change(r)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="dk-facts">
        <div>
          <dt>
            <T id="consensus">Consensus EPS</T>
          </dt>
          <dd>{usd(c.epsExpected)}</dd>
        </div>
        <div>
          <dt>Price / earnings</dt>
          <dd>{(c.price / c.eps).toFixed(1)}x</dd>
        </div>
        <div>
          <dt>
            <T id="implied">Expected move</T>
          </dt>
          <dd>±{(c.implied * 100).toFixed(1)}%</dd>
        </div>
        <div>
          <dt>
            <T id="beta">Beta</T>
          </dt>
          <dd>{c.firm.beta.toFixed(1)}</dd>
        </div>
        <div>
          <dt>
            <T id="shortint">Short interest</T>
          </dt>
          <dd className={c.shortInterest > 0.15 ? 'warn' : ''}>{(c.shortInterest * 100).toFixed(0)}%</dd>
        </div>
      </dl>
    </div>
  );
}

function Valuation({ s }: { s: Desk }) {
  const c = company(s);
  const worth = dcf(c, s.guess);
  const gap = worth / c.price - 1;
  const implied = impliedGrowth(c);
  return (
    <div className="dk-value">
      <div className="dk-vals">
        <div className="ink">
          <T id="reverse">Growth in the price</T>
          <b>{(implied * 100).toFixed(1)}%</b>
        </div>
        <div className="blue">
          <span>Growth last year</span>
          <b>{(c.growth * 100).toFixed(1)}%</b>
        </div>
        <div className="amber">
          <T id="dcf">Worth at your growth</T>
          <b>
            {usd(worth)} <small className={tone(gap * 100)}>{pct(gap, 0)}</small>
          </b>
        </div>
      </div>
      <ValueChart c={c} guess={s.guess} />
      <label className="dk-slide">
        <span>
          Your growth <b>{(s.guess * 100).toFixed(1)}%</b>
        </span>
        <input type="range" min={0} max={0.45} step={0.005} value={s.guess} onChange={(e) => (s.guess = +e.target.value)} />
      </label>
    </div>
  );
}

function LegSlider({ s, leg, label, min, max, step }: { s: Desk; leg: Leg; label: ReactNode; min: number; max: number; step: number }) {
  const v = bookNow(s)[leg];
  const signed = leg === 'shares';
  return (
    <label className={cls('dk-slide', signed && 'mid')}>
      <span>
        {label}
        <b className={signed ? tone(v) : ''}>{Math.abs(v) < 1 ? 'None' : signed ? `${v > 0 ? 'Long' : 'Short'} ${money(Math.abs(v))}` : money(v)}</b>
      </span>
      <input type="range" min={min} max={max} step={step} value={Math.max(min, Math.min(max, v))} onChange={(e) => setLeg(s, leg, +e.target.value)} />
    </label>
  );
}

function Ticket({ s }: { s: Desk }) {
  const c = company(s);
  const b = bookNow(s);
  const o = optionsNow(s);
  const lim = stockLimit(s);
  const prem = premiumLimit(s);
  const up = payoff(s, c.implied);
  const down = payoff(s, -c.implied);
  const bad = Math.min(up, down);
  const ex = exposure(s);
  return (
    <div className="dk-ticket">
      <h3>Position before the report</h3>
      <LegSlider s={s} leg="shares" label={<span><T id="short">Short</T> or <T id="long">long</T></span>} min={-lim} max={lim} step={BOOK / 40} />
      {s.rank.options && (
        <div className="dk-two">
          <LegSlider s={s} leg="calls" label={<T id="call">Calls {usd(o.call)}</T>} min={0} max={prem} step={BOOK / 400} />
          <LegSlider s={s} leg="puts" label={<T id="put">Puts {usd(o.put)}</T>} min={0} max={prem} step={BOOK / 400} />
        </div>
      )}
      {s.rank.hedge && <HedgeRow s={s} ex={ex} hedge={b.hedge} />}
      <PayoffChart s={s} />
      <p className="dk-risk">
        {Math.abs(bad) < 500 ? (
          'No position, so the report cannot hurt you or help you.'
        ) : (
          <>
            An <T id="implied">expected move</T> against you costs <b className={bad < -BOOK * 0.03 ? 'down' : ''}>{money(Math.abs(bad))}</b>, {((Math.abs(bad) / BOOK) * 100).toFixed(1)}% of the book.
            {bad < -BOOK * 0.04 && ' That is big for one report.'}
            {(b.calls > 1 || b.puts > 1) && (
              <>
                {' '}
                Options also face a <T id="crush">volatility crush</T>.
              </>
            )}
          </>
        )}
      </p>
      <button type="button" className="dk-go" onClick={release}>
        {Math.abs(b.shares) + b.calls + b.puts < 1 ? 'Sit this one out and see the report' : 'Lock it in and see the report'}
      </button>
    </div>
  );
}

/** Entry: the accounts as plain clues, and five bets to choose from. */
function EasyResearch({ s }: { s: Desk }) {
  const c = company(s);
  const at = bookNow(s).shares / BOOK;
  const picked = PICKS.reduce((a, p) => (Math.abs(p.at - at) < Math.abs(a.at - at) ? p : a));
  const swing = Math.abs(payoff(s, c.implied));
  return (
    <div className="dk-research easy">
      <div className="dk-main">
        <h3>Clues from the company&apos;s accounts</h3>
        <ul className="dk-clues">
          {clues(c).map((k, i) => (
            <li key={i} className={k.dir > 0 ? 'up' : k.dir < 0 ? 'down' : ''}>
              <i aria-hidden="true">{k.dir > 0 ? '▲' : k.dir < 0 ? '▼' : '='}</i>
              <span>
                <small>{k.dir > 0 ? 'Good sign' : k.dir < 0 ? 'Warning' : 'No clue'}</small>
                {k.text}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="dk-ticket">
        <h3>What will the stock do after the news?</h3>
        <div className="dk-picks" role="group" aria-label="Your bet">
          {[...PICKS].reverse().map((p) => (
            <button key={p.at} type="button" aria-pressed={picked === p} className={cls(picked === p && 'on', p.at > 0 ? 'up' : p.at < 0 ? 'down' : '')} onClick={() => setLeg(s, 'shares', p.at * BOOK)}>
              <b>{p.name}</b>
              <small>{p.at ? `${money(Math.abs(p.at) * BOOK)} of your fund` : 'No money at risk'}</small>
            </button>
          ))}
        </div>
        <p className="dk-risk">{swing < 500 ? 'Pick a bet, or sit this one out.' : <>If you are right you make about <b className="up">{money(swing)}</b>. If you are wrong you lose about <b className="down">{money(swing)}</b>.</>}</p>
        <button type="button" className="dk-go" onClick={release}>
          See the report
        </button>
      </div>
    </div>
  );
}

function HedgeRow({ s, ex, hedge }: { s: Desk; ex: ReturnType<typeof exposure>; hedge: number }) {
  const want = ex.delta * company(s).firm.beta;
  const done = Math.abs(ex.beta) < BOOK * 0.01;
  return (
    <div className="dk-hedge">
      <span>
        <T id="hedge">Index hedge</T> <b>{Math.abs(hedge) < 1 ? 'None' : `${hedge > 0 ? 'Short' : 'Long'} ${money(Math.abs(hedge))}`}</b>
      </span>
      <button type="button" disabled={done && Math.abs(hedge) < 1} onClick={() => setLeg(s, 'hedge', done ? 0 : want)}>
        {done && Math.abs(hedge) > 1 ? 'Remove' : 'Match beta'}
      </button>
    </div>
  );
}

function ReportView({ s }: { s: Desk }) {
  const c = company(s);
  const r = c.report;
  const p = dayPnl(s);
  const eps = c.epsExpected * (1 + r.eps / 100);
  const line = (v: number) => (v > 0.4 ? 'beat' : v < -0.4 ? 'missed' : 'met');
  return (
    <div className="dk-report">
      <article className="dk-press">
        <p className="dk-dateline">{c.firm.name} reports quarterly results</p>
        <table className="dk-table">
          <tbody>
            <tr>
              <th scope="row">{s.entry ? 'Sales' : 'Revenue'}</th>
              <td className={tone(r.revenue * 10)}>{line(r.revenue)}</td>
              <td>{r.revenue > 0 ? '+' : ''}{r.revenue.toFixed(1)}% vs. {s.entry ? 'what was expected' : <T id="consensus">consensus</T>}</td>
            </tr>
            <tr>
              <th scope="row">{s.entry ? 'Profit for each share' : 'Earnings per share'}</th>
              <td className={tone(r.eps * 10)}>{line(r.eps)}</td>
              <td>
                {usd(eps)} vs. {usd(c.epsExpected)}
              </td>
            </tr>
            <tr>
              <th scope="row">
                {s.entry ? 'What comes next' : <T id="guidance">Guidance</T>}
              </th>
              <td className={r.guide === 'raised' ? 'up' : r.guide === 'cut' ? 'down' : ''}>{r.guide}</td>
              <td>{r.guide === 'raised' ? 'Full-year outlook goes up' : r.guide === 'cut' ? 'Full-year outlook comes down' : 'Full-year outlook unchanged'}</td>
            </tr>
          </tbody>
        </table>
        <blockquote>
          {r.guide === 'raised'
            ? 'Demand has picked up through the quarter, and we now expect a stronger year than we told you in the spring.'
            : r.guide === 'cut'
              ? 'Customers are taking longer to decide. We think it is right to lower our outlook for the year.'
              : 'The quarter went to plan, and our view of the year has not changed.'}
          <cite>Chief financial officer, on the call with investors</cite>
        </blockquote>
        <p className="dk-note">
          {r.oneOff ? (
            <>
              Note 7: earnings include a <T id="oneoff">one-time gain</T> from the sale of an office building.
            </>
          ) : (
            'Notes: no unusual items this quarter.'
          )}
        </p>
      </article>
      <div className="dk-gap">
        <span>Opens at</span>
        <b className={tone(r.gap * 100)}>{usd(openPrice(c))}</b>
        <span className={tone(r.gap * 100)}>
          {pct(r.gap)} from {usd(c.price)}
        </span>
        <span>{s.entry ? 'Your fund' : 'Your book'}</span>
        <b className={tone(p)}>{money(p, true)}</b>
        <p>{r.gap < -0.01 && r.revenue > 0.4 ? s.entry ? 'The news was good and the stock still fell, because investors expected even better.' : `Results beat and the stock still fell. The price assumed ${(impliedGrowth(c) * 100).toFixed(0)}% growth.` : r.gap > 0.01 && r.revenue < -0.4 ? 'Results missed and the stock still rose. Expectations were even lower.' : s.entry ? 'The market opens next. You can keep your bet or close it early.' : 'Prices often keep drifting the way guidance points, and give back one-time gains.'}</p>
        <button type="button" className="dk-go" onClick={ring}>
          Open the market
        </button>
      </div>
    </div>
  );
}

function LiveView({ s }: { s: Desk }) {
  const b = bookNow(s);
  const c = company(s);
  const ex = exposure(s);
  const lim = stockLimit(s);
  const [size, setSize] = useState(1_000_000);
  const step = size;
  const said = desk.said && performance.now() - desk.said.at < 7000 ? desk.said : null;
  const mins = 570 + (s.tick / TICKS) * 390;
  const hour = Math.floor(mins / 60);
  return (
    <div className="dk-live">
      <div className="dk-main">
        <div className={cls('dk-wire', said?.tone)}>
          <b>
            {hour > 12 ? hour - 12 : hour}:{String(Math.floor(mins % 60)).padStart(2, '0')}
          </b>
          <span>{said ? said.text : s.entry ? 'The market is open. The price moves until 4:00.' : `${c.report.guide === 'held' ? 'Guidance unchanged' : `Guidance ${c.report.guide}`}${c.report.oneOff ? '. Earnings include a one-time gain' : ''}`}</span>
        </div>
        <LiveChart s={s} />
      </div>
      <div className="dk-ticket">
        <div className="dk-pnl">
          <span>Today</span>
          <b className={tone(dayPnl(s))}>{money(dayPnl(s), true)}</b>
        </div>
        <div className="dk-legs">
          <span>
            {s.entry ? (Math.abs(b.shares) < 1 ? 'No bet' : b.shares < 0 ? 'Betting it falls' : 'Betting it rises') : b.shares < -1 ? <T id="short">Short</T> : <T id="long">Long</T>} <b>{money(Math.abs(b.shares))}</b>
          </span>
          {b.calls > 1 && (
            <span>
              Calls <b>{money(b.calls)}</b>
              <button type="button" onClick={() => setLeg(s, 'calls', 0)}>
                Sell
              </button>
            </span>
          )}
          {b.puts > 1 && (
            <span>
              Puts <b>{money(b.puts)}</b>
              <button type="button" onClick={() => setLeg(s, 'puts', 0)}>
                Sell
              </button>
            </span>
          )}
        </div>
        {!s.entry && (
          <div className="dk-sizes" role="group" aria-label="Size of each trade">
            <span>Each trade</span>
            {[500_000, 1_000_000, 2_500_000].map((v) => (
              <button key={v} type="button" aria-pressed={size === v} className={size === v ? 'on' : ''} onClick={() => setSize(v)}>
                {v < 1e6 ? '$500k' : `$${v / 1e6}M`}
              </button>
            ))}
          </div>
        )}
        <div className="dk-trade">
          <button type="button" className="sell" disabled={b.shares <= -lim + 1} onClick={() => setLeg(s, 'shares', b.shares - step)}>
            Sell {money(step)}
          </button>
          <button type="button" className="buy" disabled={b.shares >= lim - 1} onClick={() => setLeg(s, 'shares', b.shares + step)}>
            Buy {money(step)}
          </button>
        </div>
        {s.rank.hedge && <HedgeRow s={s} ex={ex} hedge={b.hedge} />}
        <button type="button" className="dk-flat" disabled={Math.abs(b.shares) + b.calls + b.puts + Math.abs(b.hedge) < 1} onClick={() => flatten(s)}>
          Close everything
        </button>
        {!s.entry && <PayoffChart s={s} />}
        <button type="button" className="dk-skip" onClick={() => onDesk(skipToClose(s))}>
          Skip to the close
        </button>
      </div>
    </div>
  );
}

const PARTS = [
  ['stock', 'The stock itself', 'alpha'],
  ['market', 'The market', 'beta'],
  ['options', 'Options', 'crush'],
  ['hedge', 'Index hedge', 'hedge'],
  ['costs', 'Trading costs', ''],
] as const;

function ReviewView({ s }: { s: Desk }) {
  const c = company(s);
  const r = s.results[s.results.length - 1];
  const parts = PARTS.filter(([k]) => Math.abs(r.by[k]) > 400);
  const top = Math.max(1, ...parts.map(([k]) => Math.abs(r.by[k])));
  const implied = impliedGrowth(c);
  const over = implied - c.growth;
  const last = s.closed || s.day + 1 >= s.rank.days;
  return (
    <div className="dk-review">
      <div className="dk-main">
        <h3>What was in the accounts</h3>
        <ul className="dk-tells">
          {s.entry && clues(c).map((k, i) => (
            <li key={i} className={k.dir > 0 ? 'up' : k.dir < 0 ? 'down' : ''}>
              <i aria-hidden="true">{k.dir > 0 ? '▲' : k.dir < 0 ? '▼' : '='}</i>
              <span>{k.text}</span>
            </li>
          ))}
          {!s.entry && c.tells.map((t) => (
            <li key={t.kind} className={t.x > 0.25 ? 'up' : t.x < -0.25 ? 'down' : ''}>
              <i aria-hidden="true">{t.x > 0.25 ? '▲' : t.x < -0.25 ? '▼' : '·'}</i>
              <span>{Math.abs(t.x) <= 0.25 ? `${t.kind === 'data' ? 'Outside data was' : t.kind === 'cash' ? 'Cash conversion was' : t.kind === 'dso' ? 'Receivable days were' : t.kind === 'inventory' ? 'Inventory days were' : 'Deferred revenue was'} about normal, so no signal.` : t.x > 0 ? t.good : t.bad}</span>
            </li>
          ))}
          {!s.entry && <li className={over > 0.02 ? 'down' : over < -0.02 ? 'up' : ''}>
            <i aria-hidden="true">{over > 0.02 ? '▼' : over < -0.02 ? '▲' : '·'}</i>
            <span>
              The price assumed {(implied * 100).toFixed(0)}% growth against {(c.growth * 100).toFixed(0)}% last year: {over > 0.02 ? 'a high bar to clear.' : over < -0.02 ? 'a low bar to clear.' : 'a fair bar.'}
            </span>
          </li>}
        </ul>
        <p className="dk-risk">
          Results came in {c.q > 0.4 ? 'better than expected' : c.q < -0.4 ? 'worse than expected' : 'close to forecasts'}. The stock ended the day {pct(r.move)} from where you started. Signals like these are right more often than not, never every time.
        </p>
        <LiveChart s={s} />
      </div>
      <div className="dk-ticket">
        <div className="dk-pnl">
          <span>Day {s.day + 1}</span>
          <b className={tone(r.pnl)}>{money(r.pnl, true)}</b>
        </div>
        <h3>Where it came from</h3>
        {parts.length ? (
          <ul className="dk-bars">
            {parts.map(([k, label, term]) => (
              <li key={k}>
                <span>{term ? <T id={term}>{label}</T> : label}</span>
                <i>
                  <em className={tone(r.by[k])} style={{ width: `${(Math.abs(r.by[k]) / top) * 50}%`, [r.by[k] < 0 ? 'right' : 'left']: '50%' }} />
                </i>
                <b className={tone(r.by[k])}>{money(r.by[k], true)}</b>
              </li>
            ))}
          </ul>
        ) : (
          <p className="dk-risk">You held nothing, so nothing moved.</p>
        )}
        <button type="button" className="dk-go" onClick={next}>
          {last ? 'Finish the season' : `Next report: ${s.companies[s.day + 1].firm.name}`}
        </button>
      </div>
    </div>
  );
}

/** One line of coaching for the screen you are on. */
function hint(s: Desk, tab: string): string {
  if (s.entry) return s.phase === 'live' ? 'Green bars mean the price went up, red bars mean it went down.' : s.phase === 'review' ? 'Even good clues are wrong sometimes. What counts is following them and not betting too much.' : s.phase === 'report' ? 'Stocks move on surprises: good news that everyone expected may not help.' : 'Count the arrows, then pick a bet. A bigger bet wins or loses more.';
  if (s.phase === 'live') return `The session lasts ${SESSION_SECONDS} seconds and anything you still hold is sold at 4:00. Every trade pays the spread: ${OPTION_COST * 100}% on options, far less on shares.`;
  if (s.phase === 'report') return 'Trading has not opened yet. Read the guidance and the note at the bottom before you decide whether to hold, add or get out.';
  if (s.phase === 'review') return 'A good process can lose money on one report. Judge yourself on whether you read the signals and kept the size sensible.';
  if (tab === 'value') return 'White is the growth today\'s price needs, blue is what the company did last year. The further white sits to the right of blue, the harder it is to impress investors.';
  if (tab === 'price') return 'A stock that has already run up often has good news priced in. The shaded cone is the move options expect on the report.';
  if (tab === 'ticket') return 'Try to keep an expected move against you under 2% of the book. Being unlucky on one report should never end the season.';
  return 'Look for lines that moved differently from revenue over the year. Point at or tap any underlined term to see what it means.';
}

/* ───────── The page ───────── */

export function DeskTerminal() {
  const [, tick] = useState(0);
  const [term, setTerm] = useState<string | null>(null);
  const [tab, setTab] = useState<'accounts' | 'value' | 'price' | 'ticket'>('accounts');
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 100);
    return () => clearInterval(id);
  }, []);
  const s = desk.run;
  if (!s || s.phase === 'over') return <div ref={(el) => void (desk.el = el)} className="dk" hidden />;
  const c = company(s);
  const loss = Math.max(0, 1 - s.equity / BOOK);
  const def = term ? TERMS[term] : null;
  // Moving a slider or pressing a button repaints at once instead of on the next beat
  const bump = () => tick((n) => n + 1);
  const tabs = [
    ['accounts', 'Accounts'],
    ['value', 'Valuation'],
    ['price', 'Price'],
    ['ticket', 'Trade'],
  ] as const;
  return (
    <TermCtx.Provider value={setTerm}>
      <div ref={(el) => void (desk.el = el)} className={cls('dk', desk.seated && 'on', isPaused() && 'paused')} onClick={bump} onInput={bump} data-scroll>
        <header className="dk-top">
          <span className="dk-who">{s.rank.name}</span>
          <EdgeBadge edges={s.edges} className="dk-edges" />
          <span>
            Report {s.day + 1} of {s.rank.days}
          </span>
          <span>
            {s.entry ? 'Your fund' : 'Book'} <Roll purse value={s.equity} show={money} />
          </span>
          <span>
            Season <b className={tone(totalPnl(s))}>{money(totalPnl(s), true)}</b>
          </span>
          <span className={cls('dk-limit', s.entry && 'easy')}>
            {s.entry ? 'Losses' : <T id="drawdown">Risk</T>}
            <i role="meter" aria-label="Loss used of the 10% that closes your book" aria-valuenow={Math.round(loss * 1000) / 10} aria-valuemin={0} aria-valuemax={10}>
              <em className={loss >= 0.05 ? 'down' : loss > 0.03 ? 'warn' : ''} style={{ width: `${Math.min(100, loss * 1000)}%` }} />
            </i>
          </span>
          <SimHelp id="earnings-desk" terms={TERMS} />
          <button type="button" onClick={leaveDesk}>
            Leave desk
          </button>
        </header>
        <SimGoal id="earnings-desk" />
        <div className="dk-name">
          <b>{c.firm.ticker}</b>
          <span>{c.firm.name}</span>
          <small>{c.firm.line}</small>
          {s.phase !== 'report' && (
            <strong className={s.phase === 'research' ? '' : tone((priceNow(s) / c.price - 1) * 100)}>
              {usd(priceNow(s))}
              {s.phase !== 'research' && ` ${pct(priceNow(s) / c.price - 1)}`}
            </strong>
          )}
        </div>
        {s.phase === 'research' && s.entry && <EasyResearch s={s} />}
        {s.phase === 'research' && !s.entry && (
          <div className={cls('dk-research', tab === 'ticket' && 'trading')}>
            <div className="dk-main">
              <nav className="dk-tabs">
                {tabs.map(([id, label]) => (
                  <button key={id} type="button" className={cls(tab === id && 'on', id === 'ticket' && 'narrow')} aria-pressed={tab === id} onClick={() => setTab(id)}>
                    {label}
                  </button>
                ))}
              </nav>
              {tab === 'value' ? <Valuation s={s} /> : tab === 'price' ? <PastChart c={c} /> : <Accounts c={c} tip={s.edges.includes('analyst-network')} />}
            </div>
            <Ticket s={s} />
          </div>
        )}
        {s.phase === 'report' && <ReportView s={s} />}
        {s.phase === 'live' && <LiveView s={s} />}
        {s.phase === 'review' && <ReviewView s={s} />}
        <footer className="dk-def" aria-live="polite">
          {def ? (
            <>
              <b>{def[0]}</b> {def[1]}
            </>
          ) : (
            hint(s, tab)
          )}
        </footer>
      </div>
    </TermCtx.Provider>
  );
}

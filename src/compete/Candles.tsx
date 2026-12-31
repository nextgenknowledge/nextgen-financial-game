'use client';
/**
 * Candlestick charts for the trading contest, drawn on a canvas (no charting library). One candle
 * is one day: the thick part runs from the day's open to its close, the thin line from its low to
 * its high; green closed higher, red closed lower. The big chart has a price scale, day marks, the
 * last price, what the player paid, a mark under each day with news, and a crosshair that reads
 * out any day. MiniCandles is the small one on each asset's card.
 */
import { useEffect, useRef, useState } from 'react';
import { pct, price, type Candle } from './api';

const UP = '#26b38c';
const DOWN = '#f0525f';
const GRID = '#1e242e';
const DIM = '#8f9aad';
const TEXT = '#e6eaf0';
const BLUE = '#5b9bff';
const PANEL = '#12161d';

/** Keeps a canvas as sharp and as large as the box it's in, and calls `draw` when either changes. */
function useCanvas(draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const ref = useRef<HTMLCanvasElement>(null);
  const latest = useRef(draw);
  latest.current = draw;
  const paint = useRef(() => {});
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    paint.current = () => {
      const { width: w, height: h } = el.getBoundingClientRect();
      if (!w || !h) return;
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      const pw = Math.round(w * dpr);
      const ph = Math.round(h * dpr);
      if (el.width !== pw || el.height !== ph) {
        el.width = pw;
        el.height = ph;
      }
      const g = el.getContext('2d');
      if (!g) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      latest.current(g, w, h);
    };
    const ro = new ResizeObserver(() => paint.current());
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => paint.current());
  return ref;
}

function drawCandle(g: CanvasRenderingContext2D, [o, h, l, c]: Candle, x: number, w: number, y: (p: number) => number) {
  g.fillStyle = c >= o ? UP : DOWN;
  const mid = Math.round(x + w / 2);
  g.fillRect(mid - 0.5, y(h), 1, Math.max(1, y(l) - y(h)));
  const top = y(Math.max(o, c));
  g.fillRect(x, top, w, Math.max(1, y(Math.min(o, c)) - top));
}

const range = (cs: Candle[]) => [Math.min(...cs.map((c) => c[2])), Math.max(...cs.map((c) => c[1]))];

export function MiniCandles({ candles }: { candles: Candle[] }) {
  const ref = useCanvas((g, w, h) => {
    if (!candles.length) return;
    const [lo, hi] = range(candles);
    const y = (p: number) => 1 + (1 - (p - lo) / (hi - lo || 1)) * (h - 2);
    const slot = w / candles.length;
    const cw = Math.max(1, Math.floor(slot - 1.5));
    candles.forEach((c, i) => drawCandle(g, c, Math.round(i * slot), cw, y));
  });
  return <canvas ref={ref} className="ct-mini" aria-hidden />;
}

/** Round steps for the price scale: 1, 2, 2.5 or 5 times a power of ten. */
function niceStep(span: number, lines: number) {
  const raw = span / lines;
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= raw)!;
}

interface Props {
  name: string;
  /** Every candle so far; the first `before` of them are from before day 1. */
  candles: Candle[];
  before: number;
  /** How many candles to show. */
  show: number;
  /** Average price paid, if the player owns this. */
  paidAt?: number;
  /** Days (from 0) with a headline about this asset (true) or about the world (false). */
  news: Map<number, boolean>;
}

export function CandleChart({ name, candles, before, show, paidAt, news }: Props) {
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const view = candles.slice(-show);
  const first = candles.length - view.length;
  const last = view[view.length - 1];
  const AXIS = 64;
  const FOOT = 24;
  /** Room for `show` candles even early on, plus a little space on the right. */
  const slots = Math.max(view.length, Math.min(show, candles.length)) + 2;
  const at = (i: number) => first + i - before; // day of a visible candle, below 0 for history
  const box = useRef({ w: 0 });

  const ref = useCanvas((g, w, h) => {
    box.current.w = w;
    if (!last) return;
    const W = w - AXIS;
    const H = h - FOOT;
    let [lo, hi] = range(view);
    if (paidAt && paidAt > lo * 0.8 && paidAt < hi * 1.25) {
      lo = Math.min(lo, paidAt);
      hi = Math.max(hi, paidAt);
    }
    const pad = (hi - lo) * 0.08 || hi * 0.01;
    lo -= pad;
    hi += pad;
    const y = (p: number) => ((hi - p) / (hi - lo)) * H;
    const slot = W / slots;
    g.font = '11px Inter, system-ui, sans-serif';
    g.textBaseline = 'middle';

    // Price scale
    const step = niceStep(hi - lo, Math.max(3, Math.floor(H / 48)));
    const digits = last[3] >= 1000 ? 0 : last[3] >= 10 ? 2 : 4;
    const label = (p: number) => p.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
    for (let p = Math.ceil(lo / step) * step; p < hi; p += step) {
      const yy = Math.round(y(p)) + 0.5;
      g.fillStyle = GRID;
      g.fillRect(0, yy, W, 1);
      g.fillStyle = DIM;
      g.textAlign = 'left';
      g.fillText(label(p), W + 8, yy);
    }

    // Day marks
    const every = [5, 10, 20, 50].find((n) => n * slot > 52) ?? 50;
    g.textAlign = 'center';
    view.forEach((_, i) => {
      const d = at(i);
      const x = (i + 0.5) * slot;
      if (d === 0) {
        g.fillStyle = '#39445a';
        g.fillRect(Math.round(i * slot), 0, 1, H);
      }
      const n = d < 0 ? d : d + 1;
      if (n % every !== 0 && d !== 0) return;
      if (d !== 0) {
        // Leave room around "Day 1"
        if (Math.abs(d) * slot < 44) return;
        g.fillStyle = GRID;
        g.fillRect(Math.round(x), 0, 1, H);
      }
      g.fillStyle = DIM;
      g.fillText(d === 0 ? 'Day 1' : `${n}`, x, H + FOOT - 9);
    });

    const cw = Math.max(1, Math.floor(slot * 0.7));
    view.forEach((c, i) => drawCandle(g, c, Math.round(i * slot + (slot - cw) / 2), cw, y));

    // News marks along the bottom
    view.forEach((_, i) => {
      const own = news.get(at(i));
      if (own === undefined) return;
      const x = (i + 0.5) * slot;
      g.fillStyle = own ? '#f2b84b' : DIM;
      g.beginPath();
      g.moveTo(x, H - 9);
      g.lineTo(x + 5, H - 1);
      g.lineTo(x - 5, H - 1);
      g.fill();
    });

    const tag = (p: number, color: string, text: string, ink = '#fff') => {
      const yy = Math.max(9, Math.min(H - 9, y(p)));
      g.fillStyle = color;
      g.fillRect(W, yy - 9, AXIS, 18);
      g.fillStyle = ink;
      g.textAlign = 'left';
      g.fillText(text, W + 8, yy);
    };
    const dashes = (p: number, color: string) => {
      g.strokeStyle = color;
      g.setLineDash([4, 4]);
      g.beginPath();
      g.moveTo(0, Math.round(y(p)) + 0.5);
      g.lineTo(W, Math.round(y(p)) + 0.5);
      g.stroke();
      g.setLineDash([]);
    };
    if (paidAt && paidAt > lo && paidAt < hi) {
      dashes(paidAt, BLUE);
      g.fillStyle = PANEL;
      g.textAlign = 'left';
      const t = 'You paid';
      const tw = g.measureText(t).width;
      g.fillRect(4, y(paidAt) - 8, tw + 8, 16);
      g.fillStyle = BLUE;
      g.fillText(t, 8, y(paidAt));
    }
    const color = last[3] >= last[0] ? UP : DOWN;
    dashes(last[3], color);
    tag(last[3], color, label(last[3]), '#0c0f14');

    if (hover && hover.x < W && hover.y < H) {
      const i = Math.min(view.length - 1, Math.floor(hover.x / slot));
      const x = Math.round((i + 0.5) * slot) + 0.5;
      g.strokeStyle = '#5a667c';
      g.setLineDash([3, 3]);
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, H);
      g.moveTo(0, Math.round(hover.y) + 0.5);
      g.lineTo(W, Math.round(hover.y) + 0.5);
      g.stroke();
      g.setLineDash([]);
      tag(hi - (hover.y / H) * (hi - lo), '#39445a', label(hi - (hover.y / H) * (hi - lo)), TEXT);
    }
  });

  const W = box.current.w - AXIS;
  const i = hover && hover.x < W ? Math.min(view.length - 1, Math.floor(hover.x / (W / slots))) : view.length - 1;
  const [o, h, l, c] = view[i] ?? last ?? [0, 0, 0, 0];
  const d = at(view[i] ? i : view.length - 1);
  const prev = view[i - 1]?.[3] || o || 1;
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setHover({ x: e.clientX - r.left, y: e.clientY - r.top });
  };
  return (
    <div className="ct-chart">
      <p className="ct-ohlc" style={last ? undefined : { visibility: 'hidden' }}>
        <b>{d < 0 ? `${-d} ${d === -1 ? 'day' : 'days'} before` : `Day ${d + 1}`}</b> <span>Open {price(o)}</span> <span>High {price(h)}</span> <span>Low {price(l)}</span> <span>Close {price(c)}</span>{' '}
        <span className={c >= prev ? 'good' : 'bad'}>{pct(c / prev - 1)}</span>
      </p>
      <canvas ref={ref} role="img" aria-label={`Candlestick chart of ${name}. Latest price ${price(c)}.`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)} />
    </div>
  );
}

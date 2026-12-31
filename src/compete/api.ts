/**
 * The browser side of the Fin City trading competition: thin calls to /api/compete. The browser
 * only shows the game; the server makes the market, fills trades and keeps the score
 * (functions/_lib/compete, never imported here). Nothing personal is kept in the browser: the
 * server remembers this browser with an HttpOnly cookie.
 */

export type Tag = 'confirmed' | 'rumor' | 'world';
export type ContestState = 'soon' | 'open' | 'closed';

export interface PublicAsset {
  id: string;
  name: string;
  kind: 'stock' | 'coin';
  what: string;
  alsoAffectedBy: string;
  /** Its real price on Status.pricesAsOf. */
  base: number;
}

/** Open, high, low, close. */
export type Candle = [number, number, number, number];

export interface Headline {
  id: number;
  step: number;
  text: string;
  tag: Tag;
  asset?: string;
}

export interface BoardRow {
  rank: number;
  nickname: string;
  ret: number;
}

export interface Me {
  admin: boolean;
  under13?: boolean;
  entered?: boolean;
  nickname?: string;
  best?: number | null;
  rank?: number | null;
  activeRun?: string;
}

export interface Status {
  state: ContestState;
  start: number | null;
  end: number | null;
  now: number;
  board: BoardRow[];
  test?: boolean;
  me: Me;
  assets: PublicAsset[];
  /** YYYY-MM-DD */
  pricesAsOf: string;
  turnstileSiteKey?: string | null;
}

export interface BookView {
  cash: number;
  value: number;
  fees: number;
  pos: { asset: string; qty: number; paid: number }[];
}

export interface Tick {
  run: string;
  now: number;
  /** From 0; steps count from the start of the run, DAY_STEPS to a day. */
  day: number;
  step: number;
  phase: 'open' | 'done';
  paused: boolean;
  status?: string;
  test: boolean;
  from?: number;
  prices?: number[][];
  /** Daily candles from before day 1, sent with the first answer only. */
  history?: Candle[][];
  headlines?: Headline[];
  book: BookView;
}

export interface Fill {
  side: 'buy' | 'sell';
  asset: string;
  qty: number;
  price: number;
  fee: number;
  total: number;
  cash: number;
}

export interface Trade {
  asset: string;
  paid: number;
  got: number;
  pnl: number;
}

export interface Summary {
  status: 'finished' | 'quit';
  run: string;
  test: boolean;
  counts: boolean;
  entered: boolean;
  under13: boolean;
  me: { nickname: string; best: number | null; rank: number | null } | null;
  results: { final: number; ret: number; fees: number; trades: number; best?: Trade; worst?: Trade; missed?: string };
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public field?: string,
  ) {
    super(message);
  }
}

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

async function call<T>(method: 'GET' | 'POST', route: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}/api/compete/${route}`, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; field?: string };
  if (!res.ok) throw new ApiError(data.error ?? 'Something went wrong. Try again.', res.status, data.field);
  return data;
}

export const api = {
  status: () => call<Status>('GET', 'status'),
  admin: (code: string) => call<{ ok: true }>('POST', 'admin', { code }),
  signOut: () => call<{ ok: true }>('POST', 'admin', { logout: true }),
  start: () => call<{ run: string; now: number; rejoined?: boolean; test?: boolean }>('POST', 'run', {}),
  tick: (run: string, have: number) => call<Tick>('GET', `tick?run=${encodeURIComponent(run)}&have=${have}`),
  pause: (run: string, on: boolean) => call<{ ok: true; paused: boolean }>('POST', 'pause', { run, on }),
  order: (run: string, asset: string, side: 'buy' | 'sell', amount: number | 'all') => call<{ ok: true; fill: Fill; book: BookView }>('POST', 'order', { run, asset, side, amount }),
  finish: (run: string, quit = false) => call<Summary>('POST', 'finish', { run, quit }),
  enter: (form: EntryForm) => call<{ ok: true; under13?: boolean; me?: Summary['me']; summary?: Summary | null }>('POST', 'enter', form),
};

/** What the trading screen needs: the server, or the preview's pretend market. */
export type Market = Pick<typeof api, 'start' | 'tick' | 'order' | 'pause' | 'finish'>;

export interface EntryForm {
  age: number;
  nickname?: string;
  fullName?: string;
  contact?: string;
  parentOk?: boolean;
  agreeRules?: boolean;
  turnstile?: string;
}

/** Same rules as the server: an email, or a phone number of 7 to 15 digits. */
export function contactKind(raw: string): 'email' | 'phone' | null {
  const s = raw.trim();
  if (/^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i.test(s) && !/\.\./.test(s)) return 'email';
  if (/^\+?\d{7,15}$/.test(s.replace(/[\s().-]/g, ''))) return 'phone';
  return null;
}

/** The same numbers as the server's market.ts and trade.ts. */
export const DAYS = 100;
export const DAY_STEPS = 6;
export const STEP_MS = 500;
export const FEE = 0.004;
export const START_CASH = 10_000;
export const PRIZES = [150, 100, 50];

export const money = (x: number) => `${x < 0 ? '-' : ''}$${Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const price = (x: number) => (x >= 10 ? money(x) : `$${x.toFixed(4)}`);
export const pct = (x: number, digits = 2) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(digits)}%`;

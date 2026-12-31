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
}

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
  startedAt: number;
  endsAt: number;
  day: number;
  step: number;
  phase: 'card' | 'open' | 'done';
  status?: string;
  test: boolean;
  from?: number;
  prices?: number[][];
  headlines?: Headline[];
  book: BookView;
}

export interface Trade {
  asset: string;
  day: number;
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
  start: () => call<{ run: string; startedAt: number; endsAt: number; now: number; rejoined?: boolean; test?: boolean }>('POST', 'run', {}),
  tick: (run: string, day: number, have: number) => call<Tick>('GET', `tick?run=${encodeURIComponent(run)}&day=${day}&have=${have}`),
  order: (run: string, asset: string, side: 'buy' | 'sell', share?: number) => call<{ ok: true; fill: { side: string; asset: string; qty: number; price: number; fee: number; cash: number }; book: BookView }>('POST', 'order', { run, asset, side, share }),
  finish: (run: string, quit = false) => call<Summary>('POST', 'finish', { run, quit }),
  enter: (form: EntryForm) => call<{ ok: true; under13?: boolean; me?: Summary['me']; summary?: Summary | null }>('POST', 'enter', form),
};

export type Api = typeof api;

export interface EntryForm {
  age: number;
  nickname?: string;
  fullName?: string;
  contact?: string;
  parentName?: string;
  parentContact?: string;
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

export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
export const STEPS = 120;
export const STEP_MS = 500;
export const CARD_MS = 3000;
export const DAY_MS = 60_000;
export const START_CASH = 10_000;
export const PRIZES = [150, 100, 50];

export const money = (x: number) => `${x < 0 ? '-' : ''}$${Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const price = (x: number) => (x >= 10 ? money(x) : `$${x.toFixed(4)}`);
export const pct = (x: number, digits = 2) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(digits)}%`;

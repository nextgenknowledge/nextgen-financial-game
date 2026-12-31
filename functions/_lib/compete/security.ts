/**
 * Cookies, the team admin code, rate limits, Turnstile and Cloudflare Access for the trading
 * competition. Server only. The admin code lives only in the COMPETE_ADMIN_CODE secret: a
 * correct code signs the browser in with an HttpOnly cookie for 7 days, signed with the code
 * itself, so changing the code signs everyone out.
 */
import type { D1Database } from './db';

export interface CompeteEnv {
  COMPETE_DB?: D1Database;
  COMPETE_ADMIN_CODE?: string;
  TURNSTILE_SECRET?: string;
  TURNSTILE_SITE_KEY?: string;
  /** Cloudflare Access team domain, e.g. "nextgen.cloudflareaccess.com". */
  ACCESS_TEAM_DOMAIN?: string;
  /** The Access application's audience tag. */
  ACCESS_AUD?: string;
  /** Comma-separated organizer emails allowed into the Competition Manager. */
  ORGANIZER_EMAILS?: string;
  /** Local testing only: the organizer email to use on localhost. Never set on Cloudflare. */
  ORGANIZER_DEV_EMAIL?: string;
}

export const PLAYER_COOKIE = 'fc_cp';
export const ADMIN_COOKIE = 'fc_ca';
export const ADMIN_DAYS = 7;
const COOKIE_PATH = '/api/compete';

const enc = new TextEncoder();
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function sha256(s: string) {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
}

export async function hmac(key: string, msg: string) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}

/** Compares two strings in time that doesn't depend on where they differ. */
export function sameText(a: string, b: string) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** A random id: 128 bits, URL safe. */
export function randomId() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function readCookie(req: Request, name: string): string | undefined {
  for (const part of (req.headers.get('Cookie') ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return undefined;
}

export function cookie(name: string, value: string, maxAge: number, sameSite: 'Lax' | 'Strict' = 'Lax') {
  return `${name}=${encodeURIComponent(value)}; Path=${COOKIE_PATH}; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=${sameSite}`;
}

/** The admin session cookie's value: expiry and a signature over it. */
export async function adminToken(code: string, now: number) {
  const exp = now + ADMIN_DAYS * 86_400_000;
  return `${exp}.${await hmac(code, `fincity-compete-admin:${exp}`)}`;
}

export async function isAdmin(req: Request, env: CompeteEnv, now: number) {
  const code = env.COMPETE_ADMIN_CODE;
  const token = readCookie(req, ADMIN_COOKIE);
  if (!code || !token) return false;
  const [exp, sig] = token.split('.');
  if (!exp || !sig || !(+exp > now)) return false;
  return sameText(sig, await hmac(code, `fincity-compete-admin:${exp}`));
}

/** Checks a typed admin code against the secret, comparing hashes so length leaks nothing. */
export async function codeMatches(env: CompeteEnv, typed: string) {
  const code = env.COMPETE_ADMIN_CODE;
  if (!code || !typed) return false;
  const norm = (s: string) => s.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return sameText(await sha256(norm(typed)), await sha256(norm(code)));
}

/** A one-way fingerprint of the connection, for limits and spotting duplicate sign-ups. */
export async function ipHash(req: Request, env: CompeteEnv) {
  const ip = req.headers.get('CF-Connecting-IP') ?? 'unknown';
  return (await hmac(env.COMPETE_ADMIN_CODE ?? 'fincity', `ip:${ip}`)).slice(0, 24);
}

/**
 * Counts one more use of `key` within a window. False once `max` is used up. Wrong admin codes:
 * 5 per 15 minutes per connection. Sign-ups: 60 a day per connection, so a whole classroom on
 * one school network can still join.
 */
export async function useLimit(db: D1Database, key: string, max: number, windowMs: number, now: number): Promise<boolean> {
  const row = await db.prepare('SELECT count, reset_at FROM limits WHERE key = ?').bind(key).first<{ count: number; reset_at: number }>();
  if (!row || row.reset_at <= now) {
    await db.prepare('INSERT INTO limits (key, count, reset_at) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = 1, reset_at = excluded.reset_at').bind(key, now + windowMs).run();
    return true;
  }
  if (row.count >= max) return false;
  await db.prepare('UPDATE limits SET count = count + 1 WHERE key = ?').bind(key).run();
  return true;
}

export async function limitLeft(db: D1Database, key: string, max: number, now: number) {
  const row = await db.prepare('SELECT count, reset_at FROM limits WHERE key = ?').bind(key).first<{ count: number; reset_at: number }>();
  return !row || row.reset_at <= now || row.count < max;
}

/** Cloudflare Turnstile: true when the token from the entry form is good. */
export async function turnstileOk(env: CompeteEnv, token: string, ip: string | null, fetcher: typeof fetch = fetch) {
  if (!env.TURNSTILE_SECRET || !token) return false;
  const body = new FormData();
  body.append('secret', env.TURNSTILE_SECRET);
  body.append('response', token);
  if (ip) body.append('remoteip', ip);
  const res = await fetcher('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body }).catch(() => null);
  const out = (await res?.json().catch(() => null)) as { success?: boolean } | null;
  return out?.success === true;
}

/* ---------- Cloudflare Access, for the Competition Manager ---------- */

interface Jwk {
  kid: string;
  kty: string;
  n: string;
  e: string;
  alg?: string;
}

let certs: { at: number; keys: Jwk[] } | undefined;

const b64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0));

/**
 * The organizer's email, when the request carries a valid Cloudflare Access token for this
 * application and that email is on ORGANIZER_EMAILS. Anything else (Access not set up, a bad
 * or old token, someone else) is refused.
 */
export async function organizerEmail(req: Request, env: CompeteEnv, now: number, fetcher: typeof fetch = fetch): Promise<string | null> {
  const team = env.ACCESS_TEAM_DOMAIN?.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const allowed = (env.ORGANIZER_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  const jwt = req.headers.get('Cf-Access-Jwt-Assertion') ?? readCookie(req, 'CF_Authorization');
  if (!team || !env.ACCESS_AUD || !allowed.length || !jwt) return null;
  const [h, p, s] = jwt.split('.');
  if (!h || !p || !s) return null;
  try {
    const header = JSON.parse(new TextDecoder().decode(b64url(h))) as { kid?: string; alg?: string };
    const claims = JSON.parse(new TextDecoder().decode(b64url(p))) as { aud?: string | string[]; email?: string; exp?: number; nbf?: number; iss?: string };
    if (header.alg !== 'RS256') return null;
    if (!certs || now - certs.at > 3_600_000) {
      const res = await fetcher(`https://${team}/cdn-cgi/access/certs`);
      certs = { at: now, keys: ((await res.json()) as { keys: Jwk[] }).keys };
    }
    const jwk = certs.keys.find((k) => k.kid === header.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(s), enc.encode(`${h}.${p}`));
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!ok || !aud.includes(env.ACCESS_AUD) || !claims.exp || claims.exp * 1000 < now || (claims.nbf && claims.nbf * 1000 > now + 60_000)) return null;
    if (claims.iss && claims.iss !== `https://${team}`) return null;
    const email = claims.email?.toLowerCase();
    return email && allowed.includes(email) ? email : null;
  } catch {
    return null;
  }
}

/** For tests: forget cached Access keys. */
export function resetAccessCache() {
  certs = undefined;
}

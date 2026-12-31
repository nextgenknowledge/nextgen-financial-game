/**
 * Cloudflare Pages Function for every /api/compete route of the Fin City trading competition.
 * All the work is in functions/_lib/compete/server.ts; setup (D1 database, secrets, Cloudflare
 * Access for the Competition Manager) is in docs/COMPETE.md.
 */
import { handle, liveDeps } from '../../_lib/compete/server';
import { organizerEmail, type CompeteEnv } from '../../_lib/compete/security';

interface Ctx {
  request: Request;
  env: CompeteEnv;
  waitUntil: (p: Promise<unknown>) => void;
}

const LOCAL = new Set(['localhost', '127.0.0.1']);

const deps = liveDeps((req, env, now) => {
  // Local testing only (wrangler pages dev): never set ORGANIZER_DEV_EMAIL on Cloudflare
  if (env.ORGANIZER_DEV_EMAIL && LOCAL.has(new URL(req.url).hostname)) return Promise.resolve(env.ORGANIZER_DEV_EMAIL);
  return organizerEmail(req, env, now);
});

export async function onRequest({ request, env, waitUntil }: Ctx) {
  try {
    return await handle(request, env, deps, (p) => waitUntil(p));
  } catch {
    return new Response(JSON.stringify({ error: 'Something went wrong. Try again.' }), { status: 500, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  }
}

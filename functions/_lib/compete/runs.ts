/** Reading a run's secret market back from the database. */
import type { D1Database } from './db';
import type { RunMarket } from './market';

/** Markets are big and never change: keep the last few in memory. */
const cache = new Map<string, RunMarket>();
export async function loadMarket(db: D1Database, runId: string): Promise<RunMarket | null> {
  const hit = cache.get(runId);
  if (hit) return hit;
  const row = await db.prepare('SELECT data FROM markets WHERE run_id = ?').bind(runId).first<{ data: string }>();
  if (!row) return null;
  const m = JSON.parse(row.data) as RunMarket;
  cache.set(runId, m);
  if (cache.size > 60) cache.delete(cache.keys().next().value as string);
  return m;
}

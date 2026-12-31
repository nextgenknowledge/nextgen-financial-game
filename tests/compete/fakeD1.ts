/** A Cloudflare D1 stand-in for tests, on Node's built-in SQLite. */
import { DatabaseSync } from 'node:sqlite';
import type { D1Database, D1PreparedStatement, D1Result } from '../../functions/_lib/compete/db';

export function fakeD1(): D1Database & { raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  const stmt = (sql: string, values: unknown[] = []): D1PreparedStatement & { exec(): D1Result } => {
    const prep = () => raw.prepare(sql);
    const vals = () => values.map((v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v)) as never[];
    return {
      bind: (...v: unknown[]) => stmt(sql, v),
      first: async <T>() => ((prep().get(...vals()) as T | undefined) ?? null),
      all: async <T>() => ({ results: prep().all(...vals()) as T[] }),
      run: async () => ({ results: [], meta: { changes: Number(prep().run(...vals()).changes) } }),
      exec: () => {
        if (/^\s*(SELECT|WITH)/i.test(sql)) return { results: prep().all(...vals()) as Record<string, unknown>[] };
        return { results: [], meta: { changes: Number(prep().run(...vals()).changes) } };
      },
    };
  };
  return {
    raw,
    prepare: (sql: string) => stmt(sql),
    batch: async (list: D1PreparedStatement[]) => {
      raw.exec('BEGIN');
      try {
        const out = list.map((s) => (s as ReturnType<typeof stmt>).exec());
        raw.exec('COMMIT');
        return out;
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
  };
}

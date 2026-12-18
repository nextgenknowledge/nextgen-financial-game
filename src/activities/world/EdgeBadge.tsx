'use client';
/** The edges a sim season is using (src/game/careers.ts), for the sim's top bar. Hover for what each does. */
import { EDGE_BY_ID, type EdgeId } from '@/game/careers';

export function EdgeBadge({ edges, className = 'sim-edges' }: { edges: readonly string[]; className?: string }) {
  if (!edges.length) return null;
  const list = edges.map((e) => EDGE_BY_ID.get(e as EdgeId)).filter((e) => !!e);
  return (
    <span className={className} title={list.map((e) => `${e.name}: ${e.does}`).join(' ')}>
      {list.length === 1 ? list[0].name : `${list.length} edges`}
    </span>
  );
}

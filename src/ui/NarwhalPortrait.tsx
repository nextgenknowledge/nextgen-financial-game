'use client';
import { useEffect, useRef } from 'react';
import type { Mood } from '@/game/effects';
import { drawNarwhalPortrait } from '@/world/narwhalFace';

export function NarwhalPortrait({ mood, size = 96 }: { mood: Mood; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const g = c.getContext('2d')!;
    drawNarwhalPortrait(g, c.width, mood);
  }, [mood]);
  return <canvas ref={ref} width={size * 2} height={size * 2} style={{ width: size, height: size }} aria-label={`NextGen Narwhal looking ${mood}`} />;
}

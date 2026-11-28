'use client';
import { useMemo } from 'react';
import { makeRng } from '@/game/rng';
import { useHoliday } from '../season';

/*
 * The loading screen's backdrop, matching the home screen: a daytime sky with soft clouds, and a
 * city across a park in three rows that fade into the haze toward the back. In the holiday season
 * the park and rooftops are snowy and snow falls. Drawn as one flat picture, so it costs nothing
 * while the game loads behind it. Everything is seeded, so server and browser draw the same thing.
 */

const W = 1600;
const H = 420;
const GROUND = 372;

type Tower = { x: number; w: number; h: number; wall: string; top: 'flat' | 'spire' | 'tank' };
type Row = { towers: Tower[]; haze: number; windows: boolean };

const WALLS = ['#cfc8bb', '#d9c7a4', '#b8735a', '#8ea3b8', '#5f7389', '#e2ddd2', '#a9b6c2'];

function makeRow(seed: number, minH: number, maxH: number, minW: number, maxW: number): Tower[] {
  const r = makeRng(seed);
  const list: Tower[] = [];
  let x = -20;
  while (x < W + 20) {
    const w = minW + Math.floor(r.next() * (maxW - minW));
    // Downtown in the middle is taller
    const mid = 1 - Math.min(1, Math.abs(x + w / 2 - W * 0.55) / (W * 0.6)) * 0.5;
    const h = Math.round((minH + r.next() * (maxH - minH)) * mid);
    const k = r.next();
    list.push({ x, w, h, wall: WALLS[Math.floor(r.next() * WALLS.length)], top: k > 0.88 ? 'spire' : k > 0.76 ? 'tank' : 'flat' });
    x += w + 2 + Math.floor(r.next() * 10);
  }
  return list;
}

/** Mix a colour toward the sky haze. */
function hazed(hex: string, k: number, haze = [205, 221, 236]) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v, i) => Math.round(v + (haze[i] - v) * k));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export function LoadingBackdrop() {
  const winter = useHoliday();
  const rows = useMemo<Row[]>(
    () => [
      { towers: makeRow(31, 150, 300, 60, 130), haze: 0.72, windows: false },
      { towers: makeRow(32, 100, 220, 55, 120), haze: 0.45, windows: true },
      { towers: makeRow(33, 50, 130, 50, 110), haze: 0.18, windows: true },
    ],
    [],
  );
  const trees = useMemo(() => {
    const r = makeRng(34);
    return Array.from({ length: 46 }, (_, i) => ({ x: (i / 46) * W + r.next() * 30, s: 0.7 + r.next() * 0.6 }));
  }, []);
  const haze = winter ? [222, 230, 238] : [205, 221, 236];
  const snow = '#f4f8fc';
  return (
    <div className={`lb${winter ? ' lb-winter' : ''}`} aria-hidden>
      <div className="lb-cloud" style={{ top: '9%', animationDuration: '140s', animationDelay: '-30s' }} />
      <div className="lb-cloud" style={{ top: '18%', animationDuration: '180s', animationDelay: '-110s', transform: 'scale(1.4)' }} />
      <div className="lb-cloud" style={{ top: '5%', animationDuration: '160s', animationDelay: '-70s', transform: 'scale(0.8)' }} />
      <svg className="lb-city" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice">
        <defs>
          <pattern id="lb-win" width="10" height="13" patternUnits="userSpaceOnUse">
            <rect x="2" y="3" width="6" height="7" fill="#4d6a8a" opacity="0.55" />
            <rect x="2" y="3" width="6" height="2" fill="#ffffff" opacity="0.25" />
          </pattern>
          <linearGradient id="lb-mist" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={`rgb(${haze.join(',')})`} stopOpacity="0" />
            <stop offset="1" stopColor={`rgb(${haze.join(',')})`} stopOpacity="0.75" />
          </linearGradient>
        </defs>
        {rows.map((row, ri) => (
          <g key={ri}>
            {row.towers.map((t, i) => {
              const y = GROUND - t.h;
              const wall = hazed(t.wall, row.haze, haze);
              return (
                <g key={i}>
                  <rect x={t.x} y={y} width={t.w} height={t.h} fill={wall} />
                  {row.windows && <rect x={t.x + 4} y={y + 6} width={t.w - 8} height={t.h - 10} fill="url(#lb-win)" opacity={1 - row.haze} />}
                  {/* Shaded side for depth */}
                  <rect x={t.x + t.w * 0.78} y={y} width={t.w * 0.22} height={t.h} fill="#0b1a3a" opacity={0.08} />
                  <rect x={t.x - 2} y={y - 4} width={t.w + 4} height={5} fill={winter ? snow : hazed('#8a8478', row.haze, haze)} />
                  {t.top === 'spire' && <polygon points={`${t.x + t.w / 2 - 6},${y - 4} ${t.x + t.w / 2 + 6},${y - 4} ${t.x + t.w / 2},${y - 46}`} fill={hazed('#b9c3cc', row.haze, haze)} />}
                  {t.top === 'tank' && (
                    <g fill={hazed('#7a5f44', row.haze, haze)}>
                      <rect x={t.x + t.w * 0.6} y={y - 20} width={12} height={16} />
                      <polygon points={`${t.x + t.w * 0.6 - 2},${y - 20} ${t.x + t.w * 0.6 + 14},${y - 20} ${t.x + t.w * 0.6 + 6},${y - 27}`} />
                    </g>
                  )}
                </g>
              );
            })}
            {/* Mist pooling at the foot of each row */}
            <rect x="0" y={GROUND - 90 + ri * 20} width={W} height={90 - ri * 20} fill="url(#lb-mist)" opacity={0.9 - ri * 0.25} />
          </g>
        ))}
        {/* The park in front, with a line of trees */}
        <rect x="0" y={GROUND - 2} width={W} height={H - GROUND + 2} fill={winter ? '#eef3f8' : '#7db35f'} />
        <rect x="0" y={GROUND + 6} width={W} height="4" fill={winter ? '#9aa1ab' : '#8a8d93'} opacity="0.6" />
        {trees.map((t, i) =>
          winter ? (
            <g key={i} transform={`translate(${t.x} ${GROUND + 2}) scale(${t.s})`}>
              <rect x="-2" y="-8" width="4" height="8" fill="#6b4c34" />
              <polygon points="-14,-6 14,-6 0,-34" fill="#2f6a47" />
              <polygon points="-11,-20 11,-20 0,-44" fill="#285e40" />
              <polygon points="-6,-30 6,-30 0,-44" fill={snow} />
              <polygon points="-7,-14 7,-14 0,-27" fill={snow} opacity="0.9" />
            </g>
          ) : (
            <g key={i} transform={`translate(${t.x} ${GROUND + 2}) scale(${t.s})`}>
              <rect x="-2" y="-12" width="4" height="12" fill="#6b4c34" />
              <circle cx="0" cy="-24" r="15" fill={i % 2 ? '#4f8f45' : '#3f7d3c'} />
              <circle cx="-5" cy="-28" r="6" fill="#ffffff" opacity="0.12" />
            </g>
          ),
        )}
      </svg>
      {winter && (
        <>
          <div className="lb-snow lb-snow-a" />
          <div className="lb-snow lb-snow-b" />
        </>
      )}
    </div>
  );
}

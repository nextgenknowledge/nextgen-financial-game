'use client';
/**
 * Dashboard while riding: speed in mph on a pixel gauge, the gear and a rev bar for cars, and
 * altitude for the seaplane and the helicopter.
 */
import { useEffect, useRef, useState } from 'react';
import { rt } from '@/engine/runtime';
import { vehicleDef } from '@/engine/vehicles';
import { engineRpm } from '@/engine/audio';
import { onLandNag, onUnstuck, onCeilingNag, airborne } from '@/engine/vehicles';
import { useScene } from '@/store/scene';
import { useGame } from '@/store/game';
import { useUI } from '@/store/ui';
import { CITIES, CITY_META } from '@/world/cities';
import { cancelTrip, startTrip, toggleAutopilot, tripMode } from '../travel';
import { getRoute, routeProgress, type Route } from '@/engine/route';
import { canSail, distanceKm, type RouteMode } from '@/game/routes';
import type { LocationId } from '@/game/types';

const MPH = 2.237;
const FT = 3.281;

type Dash = { mph: number; frac: number; type: string; gear: number | null; rpm: number; alt: number; reverse: boolean; drift: boolean };

export function Speedometer() {
  const [d, setD] = useState<Dash | null>(null);
  // Out of the way while a menu or shop is open, like the FinPhone beside it
  const panel = useUI((s) => s.panel);
  useEffect(() => {
    const id = setInterval(() => {
      const v = rt.vehicle;
      if (!v) return setD(null);
      const def = vehicleDef(v.itemId);
      const top = def?.topSpeed ?? 20;
      const frac = Math.min(1, Math.abs(v.speed) / (top * 1.15));
      const sf = Math.min(1, Math.abs(v.speed) / top);
      const car = v.type === 'car' || v.type === 'kart';
      setD({
        mph: Math.round(Math.abs(v.speed) * MPH),
        frac,
        type: v.type,
        gear: car ? (v.speed < -0.3 ? 0 : Math.min(6, Math.floor(sf * 6) + 1)) : null,
        rpm: car ? engineRpm(sf) / 9000 : 0,
        alt: Math.round(v.alt * FT),
        reverse: v.speed < -0.3,
        drift: !!v.drifting,
      });
    }, 80);
    return () => clearInterval(id);
  }, []);
  if (!d || panel) return null;
  // Needle sweeps 240 degrees across the dial
  const ang = -120 + d.frac * 240;
  const ticks = Array.from({ length: 9 }, (_, i) => -120 + i * 30);
  return (
    <div className="speedo" role="status" aria-label={`${d.mph} miles per hour`}>
      <div className="speedo-dial" aria-hidden="true">
        {ticks.map((t, i) => (
          <span key={t} className={i >= 7 ? 'speedo-tick red' : 'speedo-tick'} style={{ transform: `rotate(${t}deg) translateY(-30px)` }} />
        ))}
        <span className="speedo-needle" style={{ transform: `rotate(${ang}deg)` }} />
        <span className="speedo-hub" />
      </div>
      <div className="speedo-read">
        <b className="speedo-num mono">{d.mph}</b>
        <span className="speedo-unit">MPH</span>
        {d.gear !== null && <span className="speedo-gear">{d.reverse ? 'R' : `Gear ${d.gear}`}</span>}
        {d.drift && <span className="speedo-drift">DRIFT</span>}
        {airborne(d.type) && <span className="speedo-gear">ALT {d.alt.toLocaleString()} ft</span>}
      </div>
      {d.gear !== null && (
        <div className="speedo-rpm" aria-hidden="true">
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i} className={i / 12 < d.rpm ? (i >= 10 ? 'on red' : i >= 8 ? 'on gold' : 'on') : ''} />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Trips to other cities. In the air (or on a boat in a harbour that opens to the sea) you can
 * pick a city; once on the way, this shows the route: where you are between the two cities,
 * what to do on this leg, the autopilot, and turning back.
 */
export function TripPanel() {
  const [st, setSt] = useState<null | { kind: 'pick'; mode: RouteMode; type: string; kayak: boolean } | { kind: 'route'; r: Route; p: number; auto: boolean; back: boolean; leg: string }>(null);
  const [open, setOpen] = useState(false);
  const here = useScene((s) => s.location);
  const unlocked = useGame((s) => s.world?.progress.unlocked ?? []);
  useEffect(() => {
    onUnstuck(() => {
      const r = getRoute();
      useUI.getState().pushToast({ text: r ? 'You were stuck, so you have been moved to open space. Carry on along the route!' : 'You were stuck, so you have been moved to open space.', icon: '🧭', tone: 'info' });
    });
    onCeilingNag(() => useUI.getState().pushToast({ text: "Reindeer fly low: this is as high as they go. Steer round the tall towers!", icon: '🦌', tone: 'info' }));
    onLandNag(() => {
      const heli = rt.vehicle?.type === 'heli';
      useUI.getState().pushToast({
        text: heli ? 'The helicopter can only land at an airfield. Over the city it keeps a little height.' : 'Land at the airfield or on the water. Over the city the plane keeps a little height.',
        icon: heli ? '🚁' : '🛩️',
        tone: 'info',
      });
    });
    const id = setInterval(() => {
      const v = rt.vehicle;
      const scene = useScene.getState();
      const r = getRoute();
      if (r) return setSt({ kind: 'route', r, p: routeProgress(), auto: r.autopilot, back: r.back, leg: r.leg });
      const mode = v ? tripMode(v.type) : null;
      if (!v || !mode || scene.interior || scene.voyage) return setSt(null);
      const ok = mode === 'air' ? v.alt > 2 : rt.collision.inWater(v.pos.x, v.pos.z) && canSail(CITIES[scene.location]);
      setSt(ok ? { kind: 'pick', mode, type: v.type, kayak: v.itemId === 'kayak' } : null);
    }, 200);
    return () => clearInterval(id);
  }, []);
  if (!st) return null;
  if (st.kind === 'route') {
    const r = st.r;
    const dest = st.back ? r.from : r.to;
    const left = Math.max(0, Math.round((st.back ? st.p : 1 - st.p) * r.km));
    const what =
      st.leg === 'voyage'
        ? `${r.mode === 'sea' ? 'Open sea' : 'Over the ocean'} · ${left.toLocaleString()} km to ${CITY_META[dest].name}`
        : st.leg === 'leave'
          ? r.mode === 'sea'
            ? 'Follow the buoys out to the open sea'
            : 'Fly through the rings to leave the city'
          : r.mode === 'sea'
            ? 'Follow the buoys in to the dock'
            : 'Follow the rings in and land';
    return (
      <div className="flight-panel trip-panel" role="status">
        <span className="flight-title">
          {r.mode === 'sea' ? '🛥️' : '🛩️'} {st.back ? `Heading back to ${CITY_META[dest].name}` : `${CITY_META[r.from].name} → ${CITY_META[r.to].name}`}
        </span>
        <div className="trip-bar" aria-label={`${Math.round(st.p * 100)}% of the way`}>
          <span aria-hidden="true">{CITY_META[r.from].icon}</span>
          <div className="trip-track">
            <i style={{ left: `${st.p * 100}%` }} />
          </div>
          <span aria-hidden="true">{CITY_META[r.to].icon}</span>
        </div>
        <span className="trip-note">{what}</span>
        <div className="trip-actions">
          <button type="button" className={`flight-btn${st.auto ? ' on' : ''}`} aria-pressed={st.auto} onClick={toggleAutopilot}>
            Autopilot {st.auto ? 'on' : 'off'}
          </button>
          <button type="button" className="flight-btn" onClick={cancelTrip}>
            {st.leg === 'voyage' ? (st.back ? 'Carry on' : 'Turn back') : 'Cancel'}
          </button>
        </div>
      </div>
    );
  }
  const places = ALL_PLACES.filter((p) => p !== here);
  const sea = st.mode === 'sea';
  const title = sea ? '🛥️ Sail to another city' : `${st.type === 'heli' ? '🚁' : '🛩️'} Fly to another city`;
  // Folded to one button until opened, so the list never crowds the map or the controls guide
  if (!open)
    return (
      <div className="flight-panel">
        <button type="button" className="flight-btn" onClick={() => setOpen(true)}>
          {title} ▾
        </button>
      </div>
    );
  return (
    <div className="flight-panel open">
      <button type="button" className="flight-title flight-fold" onClick={() => setOpen(false)}>
        {title} ▴
      </button>
      {st.kayak ? (
        <span className="trip-note">A kayak is for the harbour. A speedboat or jet ski can cross the ocean.</span>
      ) : (
        <div className="flight-list">
          {places.map((p) => (
            <button key={p} type="button" className="flight-btn" disabled={!unlocked.includes(p)} title={unlocked.includes(p) ? `${sea ? 'Sail' : 'Fly'} to ${CITY_META[p].name} (${distanceKm(here, p).toLocaleString()} km)` : 'Still locked'} onClick={() => startTrip(p)}>
              {CITY_META[p].icon} {CITY_META[p].name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const ALL_PLACES: LocationId[] = ['park', 'new-york', 'london', 'hong-kong', 'san-francisco', 'singapore'];

/**
 * On a trip: an arrow at the top of the screen pointing to the next buoy or ring, turned to the
 * way you're facing, with how far it is. Always shows you which way to go, even when it's
 * behind you.
 */
export function TripArrow() {
  const box = useRef<HTMLDivElement>(null);
  const arrow = useRef<HTMLSpanElement>(null);
  const dist = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const el = box.current;
      if (!el) return;
      const r = getRoute();
      const v = rt.vehicle;
      const p = r && !r.busy && v ? r.pts[r.idx] : null;
      if (!r || !v || !p) {
        el.hidden = true;
        return;
      }
      el.hidden = false;
      const want = Math.atan2(p[0] - v.pos.x, p[1] - v.pos.z);
      // Positive is to the left (steering left turns the vehicle that way)
      const rel = Math.atan2(Math.sin(want - v.yaw), Math.cos(want - v.yaw));
      if (arrow.current) arrow.current.style.transform = `rotate(${(-rel * 180) / Math.PI}deg)`;
      const m = Math.hypot(p[0] - v.pos.x, p[1] - v.pos.z);
      if (dist.current) dist.current.textContent = `${Math.round(m)} m`;
      el.classList.toggle('behind', Math.abs(rel) > 1.9);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div ref={box} className="trip-arrow" hidden aria-hidden="true">
      <span ref={arrow} className="trip-arrow-head">
        <svg viewBox="0 0 24 24" width="26" height="26">
          <path d="M12 2 L21 20 L12 15 L3 20 Z" fill="#ffcf3f" stroke="#0b1533" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      </span>
      <span ref={dist} className="trip-arrow-dist mono" />
    </div>
  );
}

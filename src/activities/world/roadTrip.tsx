'use client';
/**
 * Real Cost Road Trip, out in the world: you drive the park's ring road in a test car while a year
 * of car costs ticks by (src/game/sims/roadTrip.ts). Two gas stations sit on the loop (pricey and
 * near the dealer, cheap on the far side), and a repair shop fixes breakdowns. A ghost runs the
 * choice you didn't make over the same miles. At the end of the year the Auto Dealer's activity
 * reopens on the debrief card.
 */
import { useFrame } from '@react-three/fiber';
import { createElement, useRef } from 'react';
import * as THREE from 'three';
import { rt } from '@/engine/runtime';
import { mountVehicle, dismountVehicle } from '@/engine/vehicles';
import { useScene } from '@/store/scene';
import { useUI } from '@/store/ui';
import { act } from '@/store/game';
import { ACTIVITY_BY_ID } from '@/game/activities';
import { finishActivity, type RewardOutcome } from '@/game/progress/activities';
import { makeRng, type Rng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { useRide } from '@/world/ParkedVehicles';
import {
  CARS,
  FUEL_PRICE,
  KM_PER_METRE,
  MONTHS,
  MONTH_SECONDS,
  PAYS,
  closeYear,
  drive,
  endMonth,
  ghostChoice,
  netPosition,
  newTrip,
  refuel,
  repair,
  stepGhost,
  takeaway,
  tripScore,
  yearCost,
  type CarId,
  type PayId,
  type TripState,
} from '@/game/sims/roadTrip';
import { FUEL_SPIKE, EASY_EXTRA, MIN_KM } from '@/game/sims/roadTrip';
import { easeScore, isEntry, money, clearFeedback, type Call } from './feedback';
import { BiggestCalls } from './SimFeedback';
import type { RunEnd } from '../kinds/games/kit';

/** Stops on the park's ring road (road centre lines at x, z = ±64). */
export const STOPS = {
  near: { x: -64, z: -18, label: 'Quick Fuel', color: '#ff9a3d' },
  far: { x: 64, z: 18, label: 'Saver Gas', color: '#22d38f' },
  shop: { x: 0, z: -64, label: 'Repair shop', color: '#ff5a4a' },
} as const;
const STOP_R = 7;

interface RoadRun {
  activityId: string;
  car: CarId;
  pay: PayId;
  s: TripState;
  ghost: TripState;
  rng: Rng;
  t: number;
  kmThisMonth: number;
  lastX: number;
  lastZ: number;
  fueledAt: number;
  pendingRepair: number;
  notes: string[];
  easy: boolean;
  /** Pump prices now: Advanced has a price jump halfway through the year. */
  fuel: { near: number; far: number };
}

export const roadTrip: {
  pending: null | { activityId: string; car: CarId; pay: PayId; seed: number };
  run: RoadRun | null;
  /** The last finished run, shown when the Auto Dealer activity reopens. */
  lastEnd: null | { end: RunEnd; out: RewardOutcome; car: CarId; pay: PayId };
} = { pending: null, run: null, lastEnd: null };

export function requestRoadTrip(activityId: string, car: CarId, pay: PayId, seed: number) {
  roadTrip.lastEnd = null;
  roadTrip.pending = { activityId, car, pay, seed };
}

const usd = (v: number) => `${v < 0 ? '-' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;

/** Runs the year: mount the test car, tick months, handle stops, finish and pay. */
export function RoadTripRunner() {
  const hudT = useRef(0);
  useFrame((_, dt) => {
    const scene = useScene.getState();
    const ui = useUI.getState();
    if (roadTrip.pending && !scene.interior && scene.location === 'park' && !ui.loading.active && rt.triggers.length) {
      const p = roadTrip.pending;
      roadTrip.pending = null;
      const door = rt.triggers.find((t) => t.id === 'door:auto-dealer') ?? { x: rt.player.x, z: rt.player.z };
      const g = ghostChoice(p.car, p.pay);
      const s = newTrip(p.car, p.pay);
      // Start on the road just outside the dealer, heading onto the loop
      const sx = -64;
      const sz = Math.max(-50, Math.min(50, door.z));
      mountVehicle('rental', CARS[p.car].model, sx, sz, Math.PI);
      useRide.getState().set('rental');
      rt.camYaw = 0;
      roadTrip.run = { activityId: p.activityId, car: p.car, pay: p.pay, s, ghost: newTrip(g.car, g.pay), rng: makeRng(p.seed), t: 0, kmThisMonth: 0, lastX: sx, lastZ: sz, fueledAt: -10, pendingRepair: 0, notes: [], easy: isEntry(), fuel: { ...FUEL_PRICE } };
      ui.sayNarwhal(`Your ${CARS[p.car].name} (${PAYS[p.pay].name.toLowerCase()}) is ready. Drive the loop: a year goes by in two minutes. ${isEntry() ? 'When fuel runs low, follow the marker to the green station: it is the cheapest.' : 'Watch the fuel gauge, the money and the price of petrol!'}`, 'hyped');
    }
    const run = roadTrip.run;
    if (!run) return;
    if (scene.interior || scene.location !== 'park' || ui.panel?.type === 'pause') return;
    const s = run.s;
    const v = rt.vehicle;
    const x = v ? v.pos.x : rt.player.x;
    const z = v ? v.pos.z : rt.player.z;
    const metres = Math.hypot(x - run.lastX, z - run.lastZ);
    run.lastX = x;
    run.lastZ = z;
    // Teleports (respawn, map travel) don't count as driving
    if (metres < 8 && v?.uid === 'rental') {
      drive(s, metres);
      run.kmThisMonth += metres * KM_PER_METRE;
    }
    // A flat tyre or an empty tank: you crawl until you reach help
    if (v?.uid === 'rental') {
      const cap = s.fuelKm <= 0 ? 4 : s.flat ? 6 : Infinity;
      if (Math.abs(v.speed) > cap) v.speed = Math.sign(v.speed) * cap;
    }
    // Stops
    const at = (p: { x: number; z: number }) => Math.hypot(x - p.x, z - p.z) < STOP_R;
    if (run.t - run.fueledAt > 4 && s.fuelKm < s.car.tankKm * 0.95) {
      for (const k of ['near', 'far'] as const)
        if (at(STOPS[k])) {
          const cost = refuel(s, run.fuel[k]);
          run.fueledAt = run.t;
          money(-cost, `-${usd(cost)}`, { note: k === 'near' ? `Fuel, ${usd(cost * (1 - run.fuel.far / run.fuel.near))} more than at Saver Gas` : 'Fuel at the cheap station', mini: true });
          ui.pushToast({ text: `${STOPS[k].label}: filled up for ${usd(cost)} ($${run.fuel[k].toFixed(2)} a litre)`, icon: '🚗', tone: 'info' });
        }
    }
    if (s.flat && at(STOPS.shop)) {
      repair(s, run.pendingRepair);
      money(-run.pendingRepair, `-${usd(run.pendingRepair)}`, { note: 'Repair bill' });
      ui.pushToast({ text: `Repaired for ${usd(run.pendingRepair)}. Back to full speed!`, icon: '🔧', tone: 'info' });
      run.pendingRepair = 0;
    }
    // The month clock
    run.t += dt;
    if (run.t >= (s.month + 1) * MONTH_SECONDS) {
      const r1 = run.rng.next();
      const r2 = run.rng.next();
      const wasFlat = s.flat;
      const ev = endMonth(s, r1, r2);
      stepGhost(run.ghost, run.kmThisMonth, r1, r2);
      if (run.easy) {
        s.cash += EASY_EXTRA;
        run.ghost.cash += EASY_EXTRA;
      } else if (s.month === FUEL_SPIKE.month) {
        run.fuel = { near: FUEL_PRICE.near * FUEL_SPIKE.times, far: FUEL_PRICE.far * FUEL_SPIKE.times };
        playSfx('alarm');
        ui.pushToast({ text: `Petrol prices jump ${Math.round((FUEL_SPIKE.times - 1) * 100)}%. Every kilometre costs more now.`, icon: '🚗', tone: 'bad' });
      }
      run.kmThisMonth = 0;
      if (ev?.kind === 'breakdown' && !wasFlat) {
        run.pendingRepair = ev.cost;
        playSfx('wrong');
        ui.pushToast({ text: `Breakdown! The ${s.car.name} needs a ${usd(ev.cost)} repair. Crawl to the repair shop (red beam).`, icon: '💥', tone: 'bad' });
      } else if (ev?.kind === 'insurance') ui.pushToast({ text: `Insurance renewed: +${usd(ev.bump)} a month.`, icon: '🛡️', tone: 'bad' });
      else if (ev?.kind === 'toll') ui.pushToast({ text: 'Toll bridge this month: -$25.', icon: '🎟️', tone: 'info' });
      if (s.broke || s.month >= MONTHS) {
        finish(run);
        return;
      }
    }
    // Beacon: the repair shop when broken down, otherwise fuel when it's low
    rt.goal = s.flat ? { id: 'rt-shop', x: STOPS.shop.x, z: STOPS.shop.z, label: STOPS.shop.label } : s.fuelKm < s.car.tankKm * 0.35 ? { id: 'rt-fuel', x: STOPS.far.x, z: STOPS.far.z, label: `${STOPS.far.label} (cheapest)` } : null;
    hudT.current += dt;
    if (hudT.current > 0.25) {
      hudT.current = 0;
      const fuelPct = Math.round((s.fuelKm / s.car.tankKm) * 100);
      const bars = '▮'.repeat(Math.ceil(fuelPct / 20)) + '▯'.repeat(5 - Math.ceil(fuelPct / 20));
      ui.setWorldActivity({
        id: run.activityId,
        data: {
          title: `${s.car.icon} Road Trip · month ${Math.min(MONTHS, s.month + 1)}/12`,
          lines: [
            s.flat ? 'BROKEN DOWN: crawl to the red beam' : s.fuelKm <= 0 ? 'EMPTY: crawl to a gas station' : `Fuel ${bars} ${fuelPct}%`,
            `You ${usd(netPosition(s))} · Ghost ${usd(netPosition(run.ghost))}`,
            `Gas: green $${run.fuel.far.toFixed(2)} · orange $${run.fuel.near.toFixed(2)}`,
          ],
        },
      });
    }
  });
  return null;
}

function finish(run: RoadRun) {
  roadTrip.run = null;
  rt.goal = null;
  const ui = useUI.getState();
  ui.setWorldActivity(null);
  const s = run.s;
  const g = run.ghost;
  if (!s.broke) closeYear(s);
  closeYear(g);
  if (rt.vehicle?.uid === 'rental') {
    rt.vehicle.speed = 0;
    dismountVehicle();
    useRide.getState().set(null);
  }
  clearFeedback();
  const score = easeScore(tripScore(s, g), run.easy);
  // The extra Entry pay went to both cars, so take it out of the cost of owning one
  const extra = run.easy ? EASY_EXTRA * s.month : 0;
  const mine = yearCost(s) + extra;
  const theirs = yearCost(g) + (run.easy ? EASY_EXTRA * g.month : 0);
  const L = s.ledger;
  const lostValue = s.pay === 'lease' ? 0 : s.car.price * s.car.depreciation;
  const calls: Call[] = ([['Value the car lost', lostValue], ['Insurance', L.insurance], ['Fuel', L.fuel], ['Repairs', L.repairs], ['Loan interest', L.interest], ['Lease payments', s.pay === 'lease' ? L.payments : 0], ['Tax and fees', L.fees]] as [string, number][]).filter((c) => c[1] >= 1).map(([label, v]) => ({ label, value: -v, text: `-${usd(v)}` }));
  const gc = ghostChoice(run.car, run.pay);
  const parked = !s.broke && s.km < MIN_KM;
  const won = !s.broke && !parked && mine <= theirs;
  const end: RunEnd = {
    score,
    won: !s.broke && !parked,
    icon: s.broke ? '💸' : won ? '🏁' : '👻',
    title: s.broke ? 'Out of money' : parked ? 'The car hardly moved' : won ? 'You beat your ghost!' : 'The ghost won this year',
    cause: s.broke ? s.broke.cause : parked ? `You drove ${Math.round(s.km).toLocaleString('en-US')} km all year. A car that sits still is cheap, but you still paid for it. Drive at least ${MIN_KM.toLocaleString('en-US')} km to see what it really costs.` : won ? undefined : `The ${CARS[gc.car].name.toLowerCase()} (${PAYS[gc.pay].name.toLowerCase()}) cost ${usd(theirs)} against your ${usd(mine)}.`,
    takeaway: takeaway(s, extra),
    extra: createElement(BiggestCalls, { calls, title: 'Where the money went' }),
    summary: `${CARS[run.car].name}, ${PAYS[run.pay].name}: ${usd(mine)} for the year.`,
    stats: { roadTripRuns: 1 },
  };
  const def = ACTIVITY_BY_ID.get(run.activityId);
  let out: RewardOutcome | null = null;
  if (def) act((w, fx) => void (out = finishActivity(w, fx, def, { score, summary: end.summary, stats: end.stats })));
  roadTrip.lastEnd = out ? { end, out, car: run.car, pay: run.pay } : null;
  playSfx(won ? 'levelup' : 'wrong');
  // Back to the Auto Dealer's activity, straight onto the debrief
  ui.open({ type: 'activity', id: run.activityId, autostart: true });
}

/** Tall coloured beams marking the stops while a road trip runs. */
export function RoadTripBeacons() {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    if (group.current) group.current.visible = !!roadTrip.run && useScene.getState().location === 'park' && !useScene.getState().interior;
  });
  return (
    <group ref={group} visible={false}>
      {Object.values(STOPS).map((p) => (
        <mesh key={p.label} position={[p.x, 12, p.z]}>
          <cylinderGeometry args={[1.6, 1.6, 24, 12, 1, true]} />
          <meshBasicMaterial color={p.color} transparent opacity={0.35} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

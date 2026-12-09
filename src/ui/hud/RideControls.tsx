'use client';
/**
 * Controls guide while riding: a see-through card on the right side listing what each key does
 * for the vehicle you're on (driving, braking, boost, and for anything that flies, how to climb,
 * come down and where it can land). It reads the player's own key bindings, switches to the
 * on-screen joystick and buttons on touch screens, and only shows while on a vehicle.
 */
import { useEffect, useState } from 'react';
import { rt } from '@/engine/runtime';
import { useSettings, keyLabel, type KeyAction } from '@/store/settings';
import { useUI } from '@/store/ui';
import { vehicleDef, type VehicleType } from '@/game/sim/vehicleCatalog';
import { isTouch } from '../touch';

/** The type of vehicle the player is on, or null on foot. Polled, since the ride lives outside React. */
export function useRiding(): VehicleType | null {
  const [type, setType] = useState<VehicleType | null>(null);
  useEffect(() => {
    const id = setInterval(() => setType(rt.vehicle?.type ?? null), 250);
    return () => clearInterval(id);
  }, []);
  return type;
}

/** Whether the car the player is driving can drift (the five priciest cars). */
function useCanDrift(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const id = setInterval(() => setOn(!!(rt.vehicle && vehicleDef(rt.vehicle.itemId)?.drift)), 250);
    return () => clearInterval(id);
  }, []);
  return on;
}

const DRIFT = 'Brake (hold and steer at speed to drift)';

type Row = { keys: string[]; what: string };

/** Every key is shown with the player's own binding (arrow keys work for driving too). */
function rows(type: VehicleType, k: (a: KeyAction) => string): { rows: Row[]; note?: string } {
  const steer: Row = { keys: [k('left'), k('right')], what: 'Steer left / right' };
  const off: Row = { keys: [k('interact')], what: 'Get off' };
  switch (type) {
    case 'plane':
      return {
        rows: [
          { keys: [k('forward')], what: 'Throttle up' },
          { keys: [k('back')], what: 'Slow down' },
          steer,
          { keys: [k('jump')], what: 'Hold to climb (once you are fast enough)' },
          { keys: [k('sprint')], what: 'Hold to come down' },
          { keys: [k('interact')], what: 'Get off (after landing)' },
        ],
        note: 'Land only at the airfield or on the water.',
      };
    case 'heli':
      return {
        rows: [
          { keys: [k('jump')], what: 'Hold to lift off and climb' },
          { keys: [k('sprint')], what: 'Hold to come down' },
          { keys: [k('forward'), k('back')], what: 'Fly forward / back' },
          { keys: [k('left'), k('right')], what: 'Turn' },
          { keys: [k('interact')], what: 'Get off (after landing)' },
        ],
        note: 'Land only at the airfield.',
      };
    case 'sleigh':
      return {
        rows: [
          { keys: [k('forward')], what: 'Go forward' },
          { keys: [k('back')], what: 'Slow down / back up' },
          steer,
          { keys: [k('jump')], what: 'Hold to take off and climb' },
          { keys: [k('sprint')], what: 'Hold to come down and land' },
          { keys: [k('interact')], what: 'Get off (after landing)' },
        ],
        note: 'Slow on the ground, fast in the sky. Lands anywhere.',
      };
    case 'reindeer':
      return {
        rows: [
          { keys: [k('forward')], what: 'Gallop forward' },
          { keys: [k('back')], what: 'Slow down / back up' },
          steer,
          { keys: [k('jump')], what: 'Hold to leap up and fly' },
          { keys: [k('sprint')], what: 'Gallop faster, or in the air hold to come down' },
          { keys: [k('interact')], what: 'Get off (after landing)' },
        ],
        note: 'Reindeer fly low: over the shops, never over the towers.',
      };
    case 'boat':
      return {
        rows: [
          { keys: [k('forward')], what: 'Accelerate' },
          { keys: [k('back')], what: 'Reverse' },
          steer,
          { keys: [k('jump')], what: 'Brake' },
          { keys: [k('sprint')], what: 'Hold for a speed boost' },
          off,
        ],
        note: 'Boats stay on the water.',
      };
    default:
      return {
        rows: [
          { keys: [k('forward')], what: 'Accelerate' },
          { keys: [k('back')], what: 'Reverse' },
          steer,
          { keys: [k('jump')], what: 'Brake' },
          { keys: [k('sprint')], what: 'Hold for a speed boost' },
          off,
        ],
      };
  }
}

/** The same guide for the on-screen joystick and buttons. */
function touchRows(type: VehicleType): { rows: Row[]; note?: string } {
  const stick: Row = { keys: ['Stick'], what: type === 'heli' ? 'Fly forward, back and turn' : 'Go, slow down and steer' };
  const off: Row = { keys: ['E'], what: 'Get off' };
  if (type === 'plane' || type === 'heli' || type === 'sleigh' || type === 'reindeer')
    return {
      rows: [
        stick,
        { keys: ['⤒'], what: type === 'plane' ? 'Hold to climb (once you are fast enough)' : 'Hold to take off and climb' },
        { keys: ['⤓'], what: 'Hold to come down' },
        { keys: ['E'], what: 'Get off (after landing)' },
      ],
      note:
        type === 'plane' ? 'Land only at the airfield or on the water.' : type === 'heli' ? 'Land only at the airfield.' : type === 'reindeer' ? 'Flies low, under the towers.' : 'Lands anywhere.',
    };
  return { rows: [stick, { keys: ['⤒'], what: 'Brake' }, off], note: type === 'boat' ? 'Boats stay on the water.' : undefined };
}

/** Phones held sideways: too little room to keep the guide open the whole ride. */
const SHORT_TOUCH = '(pointer: coarse) and (max-height: 500px)';
const FOLD_AFTER = 8000;

export function RideControls() {
  const type = useRiding();
  const keys = useSettings((s) => s.keys);
  const panel = useUI((s) => s.panel);
  const drifts = useCanDrift();
  // On a small phone the guide shows for a few seconds each time you get on, then folds to a button
  const [folded, setFolded] = useState(false);
  useEffect(() => {
    setFolded(false);
    if (!type || typeof matchMedia === 'undefined' || !matchMedia(SHORT_TOUCH).matches) return;
    const id = setTimeout(() => setFolded(true), FOLD_AFTER);
    return () => clearTimeout(id);
  }, [type]);
  if (!type || panel) return null;
  if (folded)
    return (
      <button type="button" className="ride-keys-chip" onClick={() => setFolded(false)} aria-label="Show vehicle controls">
        Controls ▸
      </button>
    );
  const k = (a: KeyAction) => keyLabel(keys[a]);
  const touch = isTouch();
  const guide = touch ? touchRows(type) : rows(type, k);
  if (drifts) guide.rows = guide.rows.map((r) => (r.what === 'Brake' ? { ...r, what: DRIFT } : r));
  return (
    <div className={`ride-keys${touch ? ' touch' : ''}`} aria-label="Vehicle controls" onClick={() => typeof matchMedia !== 'undefined' && matchMedia(SHORT_TOUCH).matches && setFolded(true)}>
      <div className="rk-title">Controls</div>
      {guide.rows.map((r, i) => (
        <div className="rk-row" key={i}>
          <span className="rk-keys">
            {r.keys.map((key, j) => (
              <kbd key={j}>{key}</kbd>
            ))}
          </span>
          <span className="rk-what">{r.what}</span>
        </div>
      ))}
      {guide.note && <div className="rk-note">{guide.note}</div>}
    </div>
  );
}

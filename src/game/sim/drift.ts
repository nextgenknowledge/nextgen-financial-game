/**
 * Handbrake drifting for the cars that can do it (`drift: true` in the shop's vehicles.json).
 * Holding the brake (Space) while steering at speed kicks the back out: the car's nose swings
 * round faster than the way it is travelling, so it slides sideways. The angle between the two is
 * the slip. Gas and opposite lock keep a slide going; letting go of the brake lets the tyres grip
 * again and the slip fades.
 */

/** Slowest speed (m/s) at which the handbrake starts a slide rather than just stopping the car. */
export const DRIFT_MIN_SPEED = 8;
/** Biggest slip angle (radians, about 55 degrees). */
export const MAX_SLIP = 0.95;

export interface DriftIn {
  speed: number;
  /** -1..1, positive turns left (the same sign as yaw grows). */
  steer: number;
  throttle: number;
  handbrake: boolean;
  topSpeed: number;
  turn: number;
}

export interface DriftOut {
  /** New slip angle: the heading minus the direction of travel. */
  slip: number;
  /** Extra yaw rate (radians a second) the slide adds to normal steering. */
  yawRate: number;
  /** Speed lost to the slide this step (m/s). */
  scrub: number;
  /** True while the car is visibly sliding. */
  drifting: boolean;
}

export function driftStep(slip: number, d: DriftIn, dt: number): DriftOut {
  const fast = d.speed > DRIFT_MIN_SPEED;
  const sf = Math.min(1, Math.max(0, d.speed / d.topSpeed));
  let yawRate = 0;
  if (fast && d.handbrake && d.steer !== 0) {
    // The rear lets go: the nose swings round faster and the slip builds toward the steer side
    yawRate = d.steer * d.turn * 0.7 * (0.5 + sf * 0.5);
    slip += yawRate * dt;
  } else if (fast && Math.abs(slip) > 0.05 && d.throttle > 0 && Math.sign(d.steer) === Math.sign(slip)) {
    // Power on and steering into the slide holds it (a little drag pulls it back slowly)
    slip -= slip * 0.6 * dt;
  } else {
    // Grip comes back: faster at low speed, and counter-steer catches it sooner
    const counter = d.steer !== 0 && Math.sign(d.steer) !== Math.sign(slip) ? 2 : 1;
    const grip = (2.6 + (1 - sf) * 3) * counter;
    slip -= slip * Math.min(1, grip * dt);
  }
  slip = Math.max(-MAX_SLIP, Math.min(MAX_SLIP, slip));
  if (Math.abs(slip) < 0.002) slip = 0;
  // Sliding sideways scrubs speed, more the wider the angle
  const scrub = Math.max(0, d.speed) * Math.abs(Math.sin(slip)) * 0.55 * dt;
  return { slip, yawRate, scrub, drifting: Math.abs(slip) > 0.15 && d.speed > 4 };
}

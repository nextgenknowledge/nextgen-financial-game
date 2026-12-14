/**
 * Per-frame mutable state shared between 3D components and the HUD. Kept out of React/Zustand
 * so 60 fps updates don't re-render the UI.
 */
import * as THREE from 'three';
import { CollisionWorld } from './collision';

export interface Trigger {
  id: string;
  kind: 'door' | 'portal' | 'npc' | 'station' | 'exit' | 'vehicle' | 'plot' | 'sign' | 'checkpoint' | 'board' | 'shift';
  x: number;
  z: number;
  r: number;
  label: string;
  icon?: string;
  /** Data for the handler (building id, portal target, activity id…). */
  data?: Record<string, unknown>;
  locked?: boolean;
}

export interface Marker {
  id: string;
  x: number;
  z: number;
  label?: string;
  color?: string;
}

export const rt = {
  collision: new CollisionWorld(),
  triggers: [] as Trigger[],
  player: new THREE.Vector3(0, 0, 0),
  playerVel: new THREE.Vector3(),
  playerRotY: 0,
  playerSpeed: 0,
  grounded: true,
  /** Set when the player leaves the ground in a jump (keyboard or touch button); quests read and clear it. */
  jumped: false,
  /** Admin: double-tap Space to fly (Space up, Shift down), and a walking speed boost. */
  flying: false,
  canFly: false,
  speedBoost: 1,
  camYaw: Math.PI,
  camPitch: 0.42,
  camDist: 8,
  walkTarget: null as THREE.Vector3 | null,
  /** Remaining turning points of a click-to-walk route (see engine/walk.ts). */
  walkPath: null as [number, number][] | null,
  /** Where Narwhal should point / fly toward (quest goal). */
  goal: null as Marker | null,
  /** Extra markers to render (delivery checkpoints, etc). */
  markers: [] as Marker[],
  nearTrigger: null as Trigger | null,
  vehicle: null as null | {
    uid: string;
    itemId: string;
    type: import('@/game/sim/vehicleCatalog').VehicleType;
    speed: number;
    yaw: number;
    alt: number;
    pos: THREE.Vector3;
    /** -1..1 from the pedals this frame (engine sound). */
    throttle?: number;
    /** Drift slip angle: heading minus direction of travel (cars that can drift). */
    slip?: number;
    /** Sliding sideways right now (shown on the speedometer). */
    drifting?: boolean;
  },
  /** Where parked vehicles spawn in the current scene. */
  garage: { x: 0, z: 0, rot: 0 },
  dock: null as null | { x: number; z: number; rot: number },
  /** Where the seaplane waits at this place's airfield (outdoors). */
  airport: null as null | { x: number; z: number; rot: number },
  /** The player's vehicle parked in the current scene (not being ridden). */
  parked: null as null | { uid: string; itemId: string; x: number; z: number; rot: number; scene: string; bank?: { x: number; z: number } },
  /** A scene that keeps its own sky: hour of the day (0 to 1, like the clock) and how stormy it is. */
  sky: null as null | { t: number; storm: number },
  /** The player stays put where the scene puts them (the crane cab), even in mid-air. */
  frozen: false,
  weather: 'clear' as 'clear' | 'cloudy' | 'rain' | 'snow' | 'fog' | 'haze',
  /** Strength of the current weather at this hour (0 … 1). */
  weatherAmt: 0,
  sceneKey: '',
  timeOfDay: 0.3,
  dayLight: 1,
  /** How strongly the sun casts shadows right now (0 at night and under thick cloud … 1 at clear midday). */
  sunShadow: 0,
  /** Walking route from the player to the goal (world points), for Narwhal and the ground trail. */
  guidePath: null as null | [number, number][],
  /** Arrival flyover queued for when the loading screen clears (first visit to a city). */
  flyoverPending: null as null | { half: number },
  /** Arrival flyover in progress: a sweep around the skyline that settles behind the player. */
  flyover: null as null | { start: number; dur: number; half: number },
  /** Camera placed outright by the scene (position + look-at). */
  photo: null as null | { pos: [number, number, number]; look: [number, number, number] },
  /** Direction toward the sun (updated by the sky each frame). */
  sunDir: new THREE.Vector3(0.4, 0.8, 0.45),
  sunColor: new THREE.Color('#fff0d8'),
  frame: 0,
  teleport(x: number, z: number, rotY?: number) {
    this.player.set(x, 0, z);
    this.playerVel.set(0, 0, 0);
    this.walkTarget = null;
    this.walkPath = null;
    if (rotY !== undefined) {
      this.playerRotY = rotY;
      this.camYaw = rotY + Math.PI;
    }
  },
  /** Where the player stood when a graphics change rebuilt the scene, to put them back there. */
  keepSpot: null as null | { x: number; z: number; scene: string },
  /** Puts the player back after a rebuild of the same scene. True if it did. */
  restoreSpot() {
    const k = this.keepSpot;
    this.keepSpot = null;
    if (!k || k.scene !== this.sceneKey) return false;
    this.teleport(k.x, k.z);
    return true;
  },
  resetScene(key: string) {
    this.collision = new CollisionWorld();
    this.triggers = [];
    this.markers = [];
    this.photo = null;
    this.sky = null;
    this.frozen = false;
    this.nearTrigger = null;
    this.walkTarget = null;
    this.walkPath = null;
    this.sceneKey = key;
  },
};

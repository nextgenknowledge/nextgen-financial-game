'use client';
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Avatar, type AnimState } from '@/world/Avatar';
import { useGame } from '@/store/game';
import { useSettings } from '@/store/settings';
import { isPaused, useUI } from '@/store/ui';
import { isDown, onAction, virtual } from './input';
import { rt } from './runtime';
import { playSfx, updateEngine } from './audio';
import { VehicleModel } from '@/world/Vehicles';
import { ContactShadow } from '@/world/ContactShadow';
import { updateVehicle, vehicleDef, CHASE_DIST } from './vehicles';
import { updateRoute } from './route';

/** Cars with the loud track engine. */
// Cars with a synthesized engine sound (updateEngine in audio.ts). Empty for now: the Kestrel Apex
// TR's engine is off until it sounds right. Put 'sports' back in to turn it on again.
const LOUD = new Set<string>([]);
import { useRide } from '@/world/ParkedVehicles';

const RADIUS = 0.38;
const HEIGHT = 1.9;
const WALK = 5;
const RUN = 8.5;
const GRAVITY = 30;
const JUMP = 10.5;
const plannerPos = new THREE.Vector3();
const plannerLook = new THREE.Vector3();
const FLY = 16;
const FLY_CLIMB = 9;
const FLY_CEILING = 160;

let lastJumpTap = 0;
let lastJumpEvent = -1;
let flyKeys = false;
/** Listen for Space presses once for the whole app (effects can run twice in development). */
function installFlyKeys() {
  if (flyKeys) return;
  flyKeys = true;
  onAction((action, e) => {
    if (action !== 'jump' || isPaused() || e.timeStamp === lastJumpEvent) return;
    lastJumpEvent = e.timeStamp;
    // When the key went down, not when the (possibly busy) page got round to it
    jumpTapped(e.timeStamp);
  });
}

/** A jump press: two within a third of a second start or stop flying (admin only). */
function jumpTapped(at?: number) {
  const t = at ?? performance.now();
  if (rt.canFly && t - lastJumpTap < 350) {
    rt.flying = !rt.flying;
    lastJumpTap = 0;
    if (rt.flying) {
      rt.playerVel.y = Math.max(rt.playerVel.y, 4);
      rt.grounded = false;
    }
  } else lastJumpTap = t;
}

const tmp = new THREE.Vector3();
const camTarget = new THREE.Vector3();
const camPos = new THREE.Vector3();
const dir = new THREE.Vector3();
const flyPos = new THREE.Vector3();
const flyLook = new THREE.Vector3();

export function PlayerController() {
  const avatar = useGame((s) => s.world?.avatar);
  const riding = useRide((s) => s.riding);
  const group = useRef<THREE.Group>(null);
  const anim = useRef<AnimState>({ speed: 0, grounded: true });
  const jumpWas = useRef(false);
  const { camera, gl } = useThree();
  const drag = useRef<{ x: number; y: number; moved: number; id: number } | null>(null);
  /** When the player last turned the camera by hand; auto-follow waits a moment after that. */
  const lookedAt = useRef(0);
  /** Seconds a click-to-walk has made no progress. */
  const stuck = useRef(0);
  const smoothedDist = useRef(rt.camDist);
  /** 0..1 how far the camera has glided into the overhead furniture-planning view. */
  const planner = useRef(0);

  // Admin: double-tap Space to fly, timed on the key presses themselves so a quick double tap
  // still counts on a slow device
  useEffect(installFlyKeys, []);

  // Any key, click or scroll skips the arrival flyover
  useEffect(() => {
    const skip = () => {
      if (rt.flyover) rt.flyover = null;
    };
    window.addEventListener('keydown', skip);
    gl.domElement.addEventListener('pointerdown', skip);
    gl.domElement.addEventListener('wheel', skip, { passive: true });
    return () => {
      window.removeEventListener('keydown', skip);
      gl.domElement.removeEventListener('pointerdown', skip);
      gl.domElement.removeEventListener('wheel', skip);
    };
  }, [gl]);

  // Mouse / touch look (drag) and wheel zoom
  useEffect(() => {
    const el = gl.domElement;
    // Two fingers on the screen pinch to zoom (Android has no Safari gesture events)
    const fingers = new Map<number, { x: number; y: number }>();
    let pinch = 0;
    const spread = () => {
      const [a, b] = [...fingers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const onDown = (e: PointerEvent) => {
      // Arranging furniture: pointers drag the furniture, not the camera
      if (useUI.getState().decor) return;
      if (e.pointerType === 'touch') {
        fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (fingers.size === 2) {
          drag.current = null;
          pinch = spread();
          return;
        }
      }
      if (e.button === 2 || e.button === 0 || e.pointerType === 'touch') {
        drag.current = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId };
      }
    };
    const onMove = (e: PointerEvent) => {
      const f = fingers.get(e.pointerId);
      if (f) {
        f.x = e.clientX;
        f.y = e.clientY;
        if (fingers.size === 2 && pinch > 0) {
          const now = spread();
          if (now > 0) zoomBy(pinch / now);
          pinch = now;
          return;
        }
      }
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      d.x = e.clientX;
      d.y = e.clientY;
      d.moved += Math.abs(dx) + Math.abs(dy);
      if (d.moved < 4) return;
      const s = useSettings.getState();
      rt.camYaw -= dx * 0.006 * s.mouseSensitivity;
      lookedAt.current = performance.now();
      rt.camPitch += dy * 0.0045 * s.mouseSensitivity * (s.invertY ? -1 : 1);
      rt.camPitch = Math.max(0.05, Math.min(1.25, rt.camPitch));
    };
    const onUp = (e: PointerEvent) => {
      fingers.delete(e.pointerId);
      if (fingers.size < 2) pinch = 0;
      if (drag.current?.id === e.pointerId) drag.current = null;
    };
    // ── Zoom: mouse wheel, trackpad pinch, two-finger scroll, Safari gestures, +/- keys ──
    const zoomBy = (factor: number) => {
      const max = rt.vehicle ? 26 : 16;
      rt.camDist = Math.max(2.2, Math.min(max, rt.camDist * factor));
    };
    /** Panels, the phone and menus keep their own scrolling. */
    const overUI = (t: EventTarget | null) => t instanceof Element && t !== el && !!t.closest('.modal-backdrop, .modal, .hud-panel, [data-scroll], input, textarea, select');
    /** Over anything that scrolls (a sim's side panel, a game screen, a list): the wheel scrolls it. */
    const overScroller = (t: EventTarget | null) => {
      for (let n = t instanceof Element ? t : null; n && n !== el && n !== document.body; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (/(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 1) return true;
        if (/(auto|scroll)/.test(cs.overflowX) && n.scrollWidth > n.clientWidth + 1) return true;
      }
      return false;
    };
    const onWheel = (e: WheelEvent) => {
      if (overUI(e.target) || overScroller(e.target)) return;
      e.preventDefault(); // stop the page itself zooming/scrolling
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const dy = e.deltaY * unit;
      const dx = e.deltaX * unit;
      if (e.ctrlKey) {
        // Trackpad pinch (browsers report it as ctrl+wheel with small deltas)
        zoomBy(Math.exp(dy * 0.012));
      } else if (Math.abs(dx) > Math.abs(dy) * 1.2) {
        // Two-finger sideways swipe turns the camera
        rt.camYaw -= dx * 0.004 * useSettings.getState().mouseSensitivity;
      } else {
        // Two-finger scroll or mouse wheel: smooth, proportional zoom
        zoomBy(Math.exp(Math.max(-120, Math.min(120, dy)) * 0.0022));
      }
    };
    let gestureStart = rt.camDist;
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      gestureStart = rt.camDist;
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      const scale = (e as Event & { scale?: number }).scale ?? 1;
      rt.camDist = Math.max(2.2, Math.min(rt.vehicle ? 26 : 16, gestureStart / Math.max(0.2, scale)));
    };
    const onKey = (e: KeyboardEvent) => {
      if (overUI(e.target) || e.metaKey || e.ctrlKey) return;
      if (e.key === '+' || e.key === '=') zoomBy(0.88);
      else if (e.key === '-' || e.key === '_') zoomBy(1.14);
    };
    const onCtx = (e: Event) => e.preventDefault();
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('gesturestart', onGestureStart, { passive: false } as AddEventListenerOptions);
    window.addEventListener('gesturechange', onGestureChange, { passive: false } as AddEventListenerOptions);
    window.addEventListener('keydown', onKey);
    el.addEventListener('contextmenu', onCtx);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('gesturestart', onGestureStart);
      window.removeEventListener('gesturechange', onGestureChange);
      window.removeEventListener('keydown', onKey);
      el.removeEventListener('contextmenu', onCtx);
    };
  }, [gl]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20);
    const paused = isPaused();
    const p = rt.player;
    const v = rt.playerVel;

    // Cars in LOUD play their engine sound while you drive them
    const loud = rt.vehicle && LOUD.has(rt.vehicle.itemId) && !paused;
    if (loud) updateEngine(true, Math.abs(rt.vehicle!.speed) / (vehicleDef(rt.vehicle!.itemId)?.topSpeed ?? 30), rt.vehicle!.throttle ?? 0);
    else updateEngine(false);
    if (rt.vehicle) {
      if (!paused) updateVehicle(dt);
      p.copy(rt.vehicle.pos);
      if (!paused) updateRoute();
      rt.playerRotY = rt.vehicle.yaw;
    } else if (rt.frozen) {
      anim.current.speed = 0;
      anim.current.grounded = true;
    } else if (!paused) {
      // Input relative to camera
      let ix = 0;
      let iz = 0;
      if (isDown('forward')) iz += 1;
      if (isDown('back')) iz -= 1;
      if (isDown('left')) ix -= 1;
      if (isDown('right')) ix += 1;
      ix += virtual.x;
      iz += virtual.y;
      // Arranging furniture from above: you stay put
      if (useUI.getState().decor) {
        ix = 0;
        iz = 0;
        rt.walkTarget = null;
        rt.walkPath = null;
      }
      const fx = -Math.sin(rt.camYaw);
      const fz = -Math.cos(rt.camYaw);
      const rx = Math.cos(rt.camYaw);
      const rz = -Math.sin(rt.camYaw);
      dir.set(fx * iz + rx * ix, 0, fz * iz + rz * ix);
      if (dir.lengthSq() > 0.01) {
        rt.walkTarget = null;
        rt.walkPath = null;
      } else if (rt.walkTarget) {
        // Follow the route's turning points, then the target itself
        const path = rt.walkPath;
        while (path && path.length > 1 && Math.hypot(path[0][0] - p.x, path[0][1] - p.z) < 0.5) path.shift();
        const [nx, nz] = path && path.length ? path[0] : [rt.walkTarget.x, rt.walkTarget.z];
        dir.set(nx - p.x, 0, nz - p.z);
        if (Math.hypot(rt.walkTarget.x - p.x, rt.walkTarget.z - p.z) < 0.6) {
          rt.walkTarget = null;
          rt.walkPath = null;
          dir.set(0, 0, 0);
        }
        // Pressed against something for a moment (a door, a person in the way): give up
        stuck.current = rt.playerSpeed < 0.25 ? stuck.current + dt : 0;
        if (stuck.current > 0.9) {
          rt.walkTarget = null;
          rt.walkPath = null;
          stuck.current = 0;
        }
      }
      const len = Math.min(1, dir.length());
      if (len > 0.01) dir.normalize();
      const sprint = isDown('sprint') || virtual.sprint;
      // Admin: a quick double tap of Space (or the jump button) starts or stops flying. Key
      // presses are timed as they happen (see jumpTapped); the touch jump button is caught here.
      const jumpNow = isDown('jump') || virtual.jump || virtual.jumpTap;
      if ((virtual.jump || virtual.jumpTap) && !jumpWas.current) jumpTapped();
      jumpWas.current = virtual.jump || virtual.jumpTap;
      if (!rt.canFly) rt.flying = false;
      // Flying (admin): quick and smooth, Space climbs and Shift sinks like in Minecraft
      const flying = rt.flying && rt.canFly;
      const speed = (flying ? FLY : sprint ? RUN : WALK) * len * rt.speedBoost;
      const accel = rt.grounded || flying ? 14 : 4;
      v.x += (dir.x * speed - v.x) * Math.min(1, accel * dt);
      v.z += (dir.z * speed - v.z) * Math.min(1, accel * dt);
      const jumpHeld = jumpNow;
      if (flying) {
        const climb = (jumpHeld ? 1 : 0) - (sprint ? 1 : 0);
        v.y += (climb * FLY_CLIMB - v.y) * Math.min(1, 10 * dt);
      } else if (jumpHeld && rt.grounded) {
        v.y = JUMP;
        rt.grounded = false;
        rt.jumped = true;
        playSfx('jump');
      }
      virtual.jumpTap = false;
      if (!flying) v.y -= GRAVITY * dt;
      const from = { x: p.x, z: p.z };
      const fromY = p.y;
      p.x += v.x * dt;
      p.z += v.z * dt;
      p.y += v.y * dt;
      // Steps are measured from where you stood: on a slow frame gravity has already pulled you a
      // little below the ground, which used to turn a pier deck or a low step into a wall
      const step = 0.45 + Math.max(0, fromY - p.y);
      rt.collision.resolve(p, RADIUS, HEIGHT, step);
      rt.collision.resolveWater(p, RADIUS, from);
      const ground = rt.collision.groundAt(p.x, p.z, RADIUS, p.y, step);
      if (p.y > FLY_CEILING) {
        p.y = FLY_CEILING;
        v.y = Math.min(0, v.y);
      }
      if (p.y <= ground) {
        p.y = ground;
        v.y = 0;
        rt.grounded = true;
        // Touching down ends a flight, as in Minecraft
        if (flying && !jumpHeld) rt.flying = false;
      } else if (p.y > ground + 0.05) rt.grounded = false;
      const hs = Math.hypot(v.x, v.z);
      rt.playerSpeed = hs;
      if (hs > 0.3) {
        const target = Math.atan2(v.x, v.z);
        let d = target - rt.playerRotY;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        rt.playerRotY += d * Math.min(1, 12 * dt);
      }
      anim.current.speed = hs / RUN + (hs > 0.2 ? 0.25 : 0);
      anim.current.grounded = rt.grounded;
    } else {
      anim.current.speed = 0;
    }

    if (group.current) {
      group.current.position.copy(p);
      group.current.rotation.y = rt.playerRotY;
    }

    // Camera follow with collision pull-in
    const vehicleCam = !!rt.vehicle;
    const targetH = vehicleCam ? (rt.vehicle!.type === 'plane' || rt.vehicle!.type === 'heli' || rt.vehicle!.type === 'sleigh' ? 2 : rt.vehicle!.type === 'reindeer' ? 2.1 : 1.6) : 1.55;
    camTarget.set(p.x, p.y + targetH, p.z);
    if (vehicleCam && !drag.current) {
      // Drift camera behind the vehicle
      let d = rt.vehicle!.yaw + Math.PI - rt.camYaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      rt.camYaw += d * Math.min(1, 2.5 * dt);
    } else if (!vehicleCam && !paused && !drag.current && rt.playerSpeed > 1 && useSettings.getState().camFollow && performance.now() - lookedAt.current > 1500) {
      // On foot the view eases round behind the player as they turn. Walking back toward the
      // camera (more than ~110 degrees off) leaves it alone, so pressing back never spins the view.
      let d = rt.playerRotY + Math.PI - rt.camYaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      if (Math.abs(d) < 1.9) rt.camYaw += d * Math.min(1, 1.6 * dt);
    }
    const desired = vehicleCam ? Math.max(rt.camDist, CHASE_DIST[rt.vehicle!.type]) : rt.camDist;
    tmp.set(Math.sin(rt.camYaw) * Math.cos(rt.camPitch), Math.sin(rt.camPitch), Math.cos(rt.camYaw) * Math.cos(rt.camPitch));
    // Stop well short of anything solid (porches and cornices stick out past a building's
    // collider), and come in as close as needed rather than ending up inside a wall
    const hit = rt.collision.raycast(camTarget, tmp, desired + 0.5);
    const dist = hit !== null ? Math.max(0.35, Math.min(desired, hit - 0.5)) : desired;
    smoothedDist.current += (dist - smoothedDist.current) * Math.min(1, (dist < smoothedDist.current ? 20 : 4) * dt);
    camPos.copy(camTarget).addScaledVector(tmp, smoothedDist.current);
    if (camPos.y < 0.4) camPos.y = 0.4;
    // Right up against a wall the camera is at the player's head: hide the body so the view is clear
    if (group.current) group.current.visible = smoothedDist.current > 0.7;
    camera.position.copy(camPos);
    camera.lookAt(camTarget);
    // Arranging furniture at home: glide up to a view straight down over the room, and back
    const planning = !!useUI.getState().decor && rt.sceneKey.startsWith('home:');
    planner.current = Math.max(0, Math.min(1, planner.current + (planning ? dt * 2.2 : -dt * 3)));
    const pc = camera as THREE.PerspectiveCamera;
    if (planner.current > 0) {
      const bd = rt.collision.bounds;
      const rw = bd.maxX - bd.minX;
      const rd = bd.maxZ - 2 - bd.minZ;
      const rcx = (bd.minX + bd.maxX) / 2;
      const rcz = (bd.minZ + bd.maxZ - 2) / 2;
      const t = Math.tan(((pc.fov ?? 60) * Math.PI) / 360);
      // Frame the room in the part of the screen the arranging panel leaves free: beside it when
      // it docks on the right, above it when it sits at the bottom
      const W = window.innerWidth;
      const H = window.innerHeight;
      const r = document.querySelector('.decor-panel')?.getBoundingClientRect();
      const box = r && r.width > 0 && r.height > 0 ? r : undefined;
      const side = !!box && box.left > W * 0.5 && box.top < H * 0.5;
      const fx0 = side ? Math.min(160, W * 0.15) : 0;
      const fx1 = side && box ? box.left - 12 : W;
      const fy0 = 70;
      const fy1 = !side && box ? Math.max(H * 0.4, box.top - 8) : H - 12;
      const fw = Math.max(80, fx1 - fx0);
      const fh = Math.max(80, fy1 - fy0);
      const height = Math.max(rd / (2 * t * (fh / H) * 0.92), rw / (2 * t * (pc.aspect || W / H) * (fw / W) * 0.92)) + 1.5;
      const e = planner.current * planner.current * (3 - 2 * planner.current);
      plannerPos.set(rcx, height, rcz + height * 0.06);
      camera.position.lerpVectors(camPos, plannerPos, e);
      plannerLook.set(rcx, 0, rcz).lerp(camTarget, 1 - e);
      camera.lookAt(plannerLook);
      // Shift the picture so the room's centre lands in the middle of the free area
      pc.setViewOffset(W, H, (W / 2 - (fx0 + fx1) / 2) * e, (H / 2 - (fy0 + fy1) / 2) * e, W, H);
    } else if (pc.view?.enabled) pc.clearViewOffset();
    // Arrival flyover: orbit the skyline, then glide down into the normal follow camera
    if (rt.flyoverPending && !useUI.getState().loading.active) {
      rt.flyover = { start: performance.now() / 1000, dur: 7.5, half: rt.flyoverPending.half };
      rt.flyoverPending = null;
    }
    if (rt.flyover) {
      const fo = rt.flyover;
      const k = (performance.now() / 1000 - fo.start) / fo.dur;
      if (k >= 1) rt.flyover = null;
      else {
        const ang = rt.camYaw + (1 - k) * 2.2;
        const R = fo.half * 0.9;
        flyPos.set(Math.sin(ang) * R, fo.half * 0.42 + 18 - k * 10, Math.cos(ang) * R);
        flyLook.set(0, 6, 0);
        const e = k < 0.55 ? 0 : (k - 0.55) / 0.45;
        const ease = e * e * (3 - 2 * e);
        camera.position.lerpVectors(flyPos, camPos, ease);
        camera.lookAt(flyLook.lerp(camTarget, ease));
      }
    }
    if (rt.photo) {
      camera.position.set(...rt.photo.pos);
      camera.lookAt(...rt.photo.look);
    }

    // Nearest interactive trigger → HUD prompt
    rt.frame++;
    if (rt.frame % 6 === 0) {
      let best: (typeof rt.triggers)[number] | null = null;
      let bestD = Infinity;
      for (const t of rt.triggers) {
        const d = Math.hypot(t.x - p.x, t.z - p.z);
        if (d < t.r && d < bestD) {
          best = t;
          bestD = d;
        }
      }
      rt.nearTrigger = best;
      useUI.getState().setPrompt(best ? { id: best.id, text: best.label, icon: best.icon } : null);
    }
  });

  if (!avatar) return null;
  return (
    <group ref={group} name="player">
      {riding && rt.vehicle ? (
        <VehicleModel itemId={rt.vehicle.itemId} rider={avatar} />
      ) : (
        <Avatar config={avatar} anim={anim} />
      )}
      {(!riding || !rt.vehicle || (rt.vehicle.type !== 'plane' && rt.vehicle.type !== 'heli' && rt.vehicle.type !== 'boat' && rt.vehicle.type !== 'sleigh' && rt.vehicle.type !== 'reindeer')) && (
        <ContactShadow player r={0.6} rx={riding && rt.vehicle ? (rt.vehicle.type === 'car' || rt.vehicle.type === 'kart' ? 1.25 : 0.6) : undefined} rz={riding && rt.vehicle ? (rt.vehicle.type === 'car' || rt.vehicle.type === 'kart' ? 2.5 : 1.2) : undefined} />
      )}
    </group>
  );
}

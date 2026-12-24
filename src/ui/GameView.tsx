'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useGame, act, getWorld } from '@/store/game';
import { useScene } from '@/store/scene';
import { useSettings } from '@/store/settings';
import { isPaused, useUI } from '@/store/ui';
import { SkyAndLights } from '@/engine/Sky';
import { PostFX } from '@/engine/PostFX';
import { AdaptiveResolution, pickDpr } from '@/engine/Resolution';
import { PlayerController } from '@/engine/Player';
import { OutdoorScene } from '@/world/OutdoorScene';
import { InteriorScene } from '@/world/InteriorScene';
import { HomeScene } from '@/world/HomeScene';
import { VoyageScene } from '@/world/VoyageScene';
import { RouteMarkers } from '@/world/RouteMarkers';
import { decorAction } from './hud/DecorPanel';
import { NarwhalGuide, GoalBeacon, GuideTrail } from '@/world/Narwhal';
import { CITIES, applyDifficulty, buildingById } from '@/world/cities';
import { rt } from '@/engine/runtime';
import { isTyping, onAction } from '@/engine/input';
import { sendScore } from './leaderboard';
import { nicknameProblem, scoreEntry, sharesScore } from '@/game/leaderboard';
import { playMusic } from '@/engine/audio';
import { startAmbience, stopAmbience } from '@/engine/ambience';
import { advanceTime } from '@/game/sim/time';
import { recordEvent } from '@/game/progress/events';
import { refreshChallenges } from '@/game/progress/challenges';
import { sayStep, currentStep, startEpics } from '@/game/progress/quests';
import { capture, saveNow } from './startWorld';
import { interact } from './interact';
import { HUD } from './hud/HUD';
import { HudTour } from './hud/HudTour';
import { CostSummaryCard } from './hud/CostSummary';
import { Panels } from './panels/Panels';
import { updateGoalMarker } from './goal';
import { getOff } from '@/world/ParkedVehicles';
import { WorldActivityRunner } from '@/activities/world/WorldActivityRunner';
import { RoadTripRunner, RoadTripBeacons } from '@/activities/world/roadTrip';
import { BandScene } from '@/activities/world/BandScene';
import { BAND_SCENE } from '@/activities/world/bandRun';
import { OfferScene } from '@/activities/world/OfferScene';
import { OFFER_SCENE } from '@/activities/world/offerRun';
import { TapScene } from '@/activities/world/TapScene';
import { TAP_SCENE } from '@/activities/world/tapRun';
import { GiltScene } from '@/activities/world/GiltScene';
import { GILT_SCENE } from '@/activities/world/giltRun';
import { IpoScene } from '@/activities/world/IpoScene';
import { IPO_SCENE } from '@/activities/world/ipoRun';
import { CafeScene } from '@/activities/world/CafeScene';
import { CAFE_SCENE } from '@/activities/world/cafeRun';
import { DocksScene } from '@/activities/world/DocksScene';
import { DeskScene } from '@/activities/world/DeskScene';
import { AuctionScene } from '@/activities/world/AuctionScene';
import { AUCTION_SCENE } from '@/activities/world/auctionRun';
import { LoanScene } from '@/activities/world/LoanScene';
import { LOAN_SCENE } from '@/activities/world/loanRun';
import { StormScene } from '@/activities/world/StormScene';
import { STORM_SCENE } from '@/activities/world/stormRun';
import { StreetScene } from '@/activities/world/StreetScene';
import { STREET_SCENE } from '@/activities/world/streetRun';
import { DESK_SCENE } from '@/activities/world/deskRun';
import { DOCKS_SCENE } from '@/activities/world/docksRun';
import { PlayerPets } from '@/world/Pets';

/** What shows past the edges of each sim's set, on tall screens most of all. */
const BACKDROPS: Record<string, string> = {
  [BAND_SCENE]: '#9cc3d6',
  [OFFER_SCENE]: '#4a3a30',
  [TAP_SCENE]: '#26343a',
  [GILT_SCENE]: '#22302b',
  [IPO_SCENE]: '#6f7f8a',
  [CAFE_SCENE]: '#a9c8da',
  [DOCKS_SCENE]: '#5b6a86',
  [STORM_SCENE]: '#121a1c',
};

export default function GameView() {
  const quality = useSettings((s) => s.quality);
  // A new quality rebuilds the whole 3D scene (the Canvas is keyed on it): don't move the player
  const lastQuality = useRef(quality);
  if (lastQuality.current !== quality) {
    lastQuality.current = quality;
    rt.keepSpot = { x: rt.player.x, z: rt.player.z, scene: rt.sceneKey };
  }
  const [dpr, setDpr] = useState(() => (typeof window === 'undefined' ? 1 : pickDpr(quality, window.innerWidth, window.innerHeight, window.devicePixelRatio || 1)));
  const narwhalFollow = useSettings((s) => s.narwhalFollow);
  const location = useScene((s) => s.location);
  const interior = useScene((s) => s.interior);
  const voyage = useScene((s) => s.voyage);
  const difficulty = useGame((s) => s.world?.difficulty ?? 'entry');
  // Buildings wear their Entry or Advanced identity; idempotent, and must run before the scene builds
  applyDifficulty(difficulty);

  // Global key actions
  useEffect(() => {
    return onAction((a) => {
      const ui = useUI.getState();
      if (ui.screen !== 'game' || ui.loading.active || ui.tour) return;
      switch (a) {
        case 'interact':
          if (ui.decor?.carrying) decorAction('place');
          else if (!ui.panel) interact(rt.nearTrigger);
          break;
        case 'map':
          if (useScene.getState().voyage) break;
          if (ui.panel?.type === 'map') ui.close();
          else if (!ui.panel) ui.open({ type: 'map' });
          break;
        case 'inventory':
          if (ui.panel?.type === 'phone' && ui.panel.app === 'bag') ui.close();
          else if (!ui.panel) ui.open({ type: 'phone', app: 'bag' });
          break;
        case 'phone':
          if (ui.panel?.type === 'phone') ui.close();
          else if (!ui.panel) {
            ui.open({ type: 'phone' });
            act((d, fx) => recordEvent(d, fx, { type: 'menu', target: 'phone' }));
          }
          break;
        case 'pause':
          if (ui.decor) decorAction('cancel');
          else if (ui.panel) ui.close();
          else ui.open({ type: 'pause' });
          break;
        case 'camera':
          rt.camYaw = rt.playerRotY + Math.PI;
          rt.camPitch = 0.42;
          rt.camDist = 8;
          break;
      }
    });
  }, []);

  // First-time intro and music
  useEffect(() => {
    const w = getWorld();
    if (!w) return;
    playMusic(CITIES[w.player.location].music);
    // The first quest is the tutorial; the screen tour is only a replay from Settings.
    act((d, fx) => {
      refreshChallenges(d);
      startEpics(d, fx);
      if (!d.progress.flags.introDone) {
        d.progress.flags.introDone = true;
        d.progress.flags.tourDone = true;
        const cs = currentStep(d);
        if (cs) sayStep(d, fx, cs.step);
      }
    });
  }, []);

  // L opens the Learn hub
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'l' || e.repeat || isTyping(e)) return;
      const ui = useUI.getState();
      if (ui.screen !== 'game' || ui.loading.active || ui.tour) return;
      if (ui.panel?.type === 'learn') ui.close();
      else if (!ui.panel) ui.open({ type: 'learn' });
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  // City soundscape (runs while the game view is mounted)
  useEffect(() => {
    startAmbience();
    return () => stopAmbience();
  }, []);

  // Autosave every 30 s and when the tab is hidden
  useEffect(() => {
    // Autosave every 30 s; the save-slot screenshot (a full extra render plus a JPEG encode, a
    // visible hitch on slow Chromebooks) is only retaken every 5 minutes
    let n = 0;
    sendScore();
    // A nickname the board won't take used to fail silently; say so once per visit
    const w = getWorld();
    if (w && sharesScore(w) && nicknameProblem(scoreEntry(w).nickname))
      useUI.getState().pushToast({ text: 'Your nickname can\'t go on the leaderboard. Pick a new one in Settings > Game.', icon: '🏆', tone: 'info' });
    const id = setInterval(() => {
      saveNow(++n % 10 === 0);
      sendScore();
    }, 30000);
    const vis = () => {
      if (document.visibilityState !== 'hidden') return;
      saveNow(false);
      sendScore(true);
    };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('beforeunload', vis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('beforeunload', vis);
    };
  }, []);

  const home = interior?.startsWith('home:') ? interior.slice(5) : null;
  const building = interior && !home ? buildingById(interior)?.building : null;
  const shift = interior === BAND_SCENE || interior === OFFER_SCENE || interior === TAP_SCENE || interior === GILT_SCENE || interior === IPO_SCENE || interior === CAFE_SCENE || interior === DOCKS_SCENE || interior === DESK_SCENE || interior === STORM_SCENE || interior === LOAN_SCENE || interior === AUCTION_SCENE || interior === STREET_SCENE;
  const indoors = !!building || !!home || shift;
  const sceneKey = voyage ? `voyage:${voyage.from}>${voyage.to}:${difficulty}` : `${location}:${interior ?? ''}:${difficulty}`;

  // While an on-screen sim is open the world is paused behind it, so stop drawing it too: weak
  // Chromebooks and phones then give the sim their whole frame budget
  const simOpen = useUI((s) => s.panel?.type === 'activity' && !s.worldActivity);

  return (
    <div className="game-view">
      <Canvas
        key={quality}
        frameloop={simOpen ? 'demand' : 'always'}
        shadows={quality !== 'low'}
        dpr={dpr}
        camera={{ fov: 55, near: 0.1, far: 1200, position: [0, 6, 10] }}
        gl={{ antialias: quality !== 'low', powerPreference: 'high-performance', preserveDrawingBuffer: false, stencil: quality === 'low' }}
        onCreated={({ gl, scene }) => {
          // Dev-only handle so automated checks can read draw calls and triangle counts
          if (process.env.NODE_ENV !== 'production') (window as unknown as Record<string, unknown>).__fcGl = { gl, scene };
          // Khronos Neutral keeps the painted colours true (ACES dulled reds and browns toward
          // orange-grey); a touch under 1 so pale paving doesn't glare at noon
          gl.toneMapping = THREE.NeutralToneMapping;
          gl.toneMappingExposure = 0.96;
        }}
        style={{ position: 'fixed', inset: 0 }}
      >
        <Suspense fallback={null}>
          <SkyAndLights interior={indoors} backdrop={interior ? BACKDROPS[interior] : undefined} />
          <group key={sceneKey}>
            {voyage ? (
              <VoyageScene voyage={voyage} />
            ) : home ? (
              <HomeScene propUid={home} />
            ) : interior === DESK_SCENE ? (
              <DeskScene />
            ) : interior === STREET_SCENE ? (
              <StreetScene />
            ) : interior === STORM_SCENE ? (
              <StormScene />
            ) : interior === LOAN_SCENE ? (
              <LoanScene />
            ) : interior === AUCTION_SCENE ? (
              <AuctionScene />
            ) : interior === BAND_SCENE ? (
              <BandScene />
            ) : interior === OFFER_SCENE ? (
              <OfferScene />
            ) : interior === TAP_SCENE ? (
              <TapScene />
            ) : interior === GILT_SCENE ? (
              <GiltScene />
            ) : interior === IPO_SCENE ? (
              <IpoScene />
            ) : interior === CAFE_SCENE ? (
              <CafeScene />
            ) : interior === DOCKS_SCENE ? (
              <DocksScene />
            ) : building ? (
              <InteriorScene building={building} difficulty={difficulty} />
            ) : (
              <OutdoorScene def={CITIES[location]} difficulty={difficulty} />
            )}
          </group>
          <PlayerController />
          <PortraitView />
          <AdaptiveResolution quality={quality} onDpr={setDpr} />
          {/* A shift is a small busy room: companions wait outside */}
          {narwhalFollow && !shift && <NarwhalGuide />}
          {!shift && <PlayerPets />}
          {/* The way to the next goal belongs to the city, not inside a sim's own scene */}
          {!shift && <GoalBeacon />}
          {!shift && <GuideTrail />}
          <RouteMarkers />
          <Systems />
          <CaptureBinder />
          <WorldActivityRunner />
          <RoadTripRunner />
          <RoadTripBeacons />
          {quality !== 'low' && <PostFX quality={quality} interior={indoors} />}
        </Suspense>
      </Canvas>
      <HUD />
      <Panels />
      <CostSummaryCard />
      <HudTour />
    </div>
  );
}

/**
 * A phone held upright sees only a sliver of the world at the normal 55° view (the player fills
 * the screen and hides the guide trail), so narrow screens get a wider view.
 */
function PortraitView() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const aspect = useThree((s) => s.size.width / s.size.height);
  useEffect(() => {
    camera.fov = aspect < 1 ? Math.min(78, 55 + (1 - aspect) * 45) : 55;
    camera.updateProjectionMatrix();
  }, [camera, aspect]);
  return null;
}

/** Runs game systems: time, market, walking stats, goal markers, performance. */
function Systems() {
  const acc = useRef(0);
  const walked = useRef(0);
  const last = useRef(new THREE.Vector3().copy(rt.player));
  const frames = useRef({ n: 0, t: 0, low: 0 });
  useFrame((_, dt) => {
    const paused = isPaused();
    // Walking distance for quests/achievements
    const d = Math.hypot(rt.player.x - last.current.x, rt.player.z - last.current.z);
    if (d < 5 && !rt.vehicle) walked.current += d;
    last.current.copy(rt.player);

    // The game calendar waits during a hands-on shift, so no bills or month summary land mid-job
    if (!paused && !rt.sceneKey.startsWith('shift:')) acc.current += dt;
    if (acc.current >= 1) {
      const secs = acc.current;
      acc.current = 0;
      const monthSeconds = useSettings.getState().monthMinutes * 60;
      const walk = walked.current;
      walked.current = 0;
      // A real jump from either the keyboard or the on-screen touch button
      const jump = rt.jumped;
      rt.jumped = false;
      act((w, fx) => {
        advanceTime(w, fx, secs, monthSeconds);
        if (walk > 0.2) recordEvent(w, fx, { type: 'move', value: walk });
        if (jump) recordEvent(w, fx, { type: 'jump' });
      });
      updateGoalMarker();
    }
    // FPS meter & auto quality
    const f = frames.current;
    f.n++;
    f.t += dt;
    if (f.t >= 1) {
      const fps = f.n / f.t;
      useUI.setState({ fps: Math.round(fps) });
      const s = useSettings.getState();
      // Hidden or unfocused tabs are throttled by the browser, never judge performance there
      const throttled = document.hidden || !document.hasFocus();
      if (s.autoQuality && s.quality !== 'low' && fps < 27 && !paused && !throttled) {
        f.low++;
        if (f.low >= 3) {
          s.set({ quality: s.quality === 'high' ? 'medium' : 'low' });
          useUI.getState().pushToast({ text: 'Lowered graphics quality to keep things smooth.', icon: '🖥️', tone: 'info' });
          f.low = 0;
        }
      } else f.low = 0;
      f.n = 0;
      f.t = 0;
    }
  });
  return null;
}

/** Lets the save system grab a small thumbnail from the WebGL canvas. */
function CaptureBinder() {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    // Dev-only: renderer stats for automated performance checks
    if (process.env.NODE_ENV !== 'production') (window as unknown as { __gl?: unknown }).__gl = { gl, scene, camera };
    capture.fn = () => {
      gl.render(scene, camera);
      const src = gl.domElement;
      const c = document.createElement('canvas');
      c.width = 320;
      c.height = 180;
      const g = c.getContext('2d')!;
      const ar = src.width / src.height;
      const sw = ar > 16 / 9 ? src.height * (16 / 9) : src.width;
      const sh = ar > 16 / 9 ? src.height : src.width / (16 / 9);
      g.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, 320, 180);
      return c.toDataURL('image/jpeg', 0.72);
    };
    return () => {
      capture.fn = null;
    };
  }, [gl, scene, camera]);
  return null;
}

export { getOff };

'use client';
import { textFor } from '@/game/activities';
import { DeskTerminal } from '@/activities/world/DeskTerminal';
import { AuctionHud } from '@/activities/world/AuctionHud';
import { LoanHud } from '@/activities/world/LoanHud';
import { StormHud } from '@/activities/world/StormHud';
import { StreetHud } from '@/activities/world/StreetHud';
import { BandHud } from '@/activities/world/BandHud';
import { OfferHud } from '@/activities/world/OfferHud';
import { TapHud } from '@/activities/world/TapHud';
import { GiltHud } from '@/activities/world/GiltHud';
import { IpoHud } from '@/activities/world/IpoHud';
import { CafeHud } from '@/activities/world/CafeHud';
import { DocksHud } from '@/activities/world/DocksHud';
import { SimTutorial } from '@/activities/world/SimTutorial';
import { JOB_BY_ID } from '@/game/cityJobs';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useGame, act } from '@/store/game';
import { useUI } from '@/store/ui';
import { useSettings, keyLabel } from '@/store/settings';
import { useScene } from '@/store/scene';
import { nextStep } from '@/game/progress/next';
import { toClaim } from '@/game/progress/challenges';
import { recordEvent } from '@/game/progress/events';
import { hourOf } from '@/engine/Sky';
import { rt } from '@/engine/runtime';
import { isTyping } from '@/engine/input';
import { virtual } from '@/engine/input';
import { forDevice, isTouch } from '../touch';
import { interact } from '../interact';
import { money, shortMoney, cls } from '../format';
import { speak, stopSpeaking } from '../speech';
import { NarwhalPortrait } from '@/ui/NarwhalPortrait';
import { SimFeedback } from '@/activities/world/SimFeedback';
import type { Mood } from '@/game/effects';
import { CITY_META } from '@/world/cities';
import { useRide, getOff } from '@/world/ParkedVehicles';
import { Minimap } from './Minimap';
import { MainEvent, mainEvent } from './MainEvent';
import { RatingPrompt, openRating } from './RatingPrompt';
import { CompetePrompt } from './CompetePrompt';
import { COMPETE_URL, loadContest, useContest } from '@/compete/contest';
import { StreakWatcher } from './Streak';
import { AdminWatcher } from '../phone/apps/AdminApp';
import { SpeedwayHud } from './Speedway';
import { SantaTracker } from './SantaTracker';
import { LimitedRides } from './LimitedRides';
import { RideControls, useRiding } from './RideControls';
import { airborne } from '@/game/sim/vehicleCatalog';
import { TripArrow, TripPanel, Speedometer } from './Speedometer';
import { cityName, questWayOn, setQuestWay, updateGoalMarker, wayAsked } from '../goal';
import { worldRun } from '@/activities/world/delivery';
import { QuestSpot } from './QuestSpot';
import { APPS } from '../phone/Phone';
import { REVEALED, shownApps } from '../phone/reveal';
import { condoDef } from '@/game/sim/catalog';
import { DecorPanel } from './DecorPanel';
import { playSfx } from '@/engine/audio';
import { Toasts } from '../Toasts';
import { NARWHAL_ART, narwhalFace } from '../narwhalArt';
import tips from '@/data/tips.json';
import { FinBucksCoin } from '../FinBucks';

export function HUD() {
  const world = useGame((s) => s.world);
  const panel = useUI((s) => s.panel);
  const talking = useUI((s) => s.narwhal.length > 0);
  const decor = useUI((s) => s.decor);
  const shiftId = useUI((s) => (JOB_BY_ID.has(s.worldActivity?.id ?? '') ? s.worldActivity!.id : null));
  const shift = !!shiftId;
  const road = useUI((s) => s.worldActivity?.id === 'road-trip');
  const bandOn = useUI((s) => s.worldActivity?.id === 'policy-band');
  const offerOn = useUI((s) => s.worldActivity?.id === 'startup-offer');
  const tapOn = useUI((s) => s.worldActivity?.id === 'tap-pay');
  const giltOn = useUI((s) => s.worldActivity?.id === 'gilt-desk');
  const ipo = useUI((s) => s.worldActivity?.id === 'ipo-bell');
  const cafe = useUI((s) => s.worldActivity?.id === 'corner-cafe-cash');
  const docks = useUI((s) => s.worldActivity?.id === 'trade-docks');
  const desk = useUI((s) => s.worldActivity?.id === 'earnings-desk');
  const street = useUI((s) => s.worldActivity?.id === 'seed-street');
  const storm = useUI((s) => s.worldActivity?.id === 'storm-desk');
  const loan = useUI((s) => s.worldActivity?.id === 'loan-desk');
  const auction = useUI((s) => s.worldActivity?.id === 'auction-room');
  if (!world) return null;
  return (
    // Same layout as the earlier Fin-City build: settings top left, map top right, phone bottom
    // right, Narwhal bottom left. Everything else lives in the phone.
    <div className={cls('hud', 'classic', world.difficulty === 'entry' && 'entry-mode', talking && 'talking', shift && 'on-shift', (desk || docks || cafe || ipo || giltOn || tapOn || offerOn || bandOn || loan || storm || street || auction) && 'on-desk')}>
      <div className="hud-region r-tl">
        <div className="tl-row">
          <TopLeftButtons />
          <WalletBar />
        </div>
      </div>
      {/* Timers, event cards, offers and messages: top middle, under the top bar, clear of both sides */}
      <div className="hud-region r-tc">
        <MainEvent />
        <WorldActivityHud />
        <SpeedwayHud />
        {!shift && <SantaTracker />}
        {!shift && <LimitedRides />}
        <ResumeRun />
        <Toasts inline />
      </div>
      <div className="hud-region r-tr">
        <MapCorner />
        <Compass />
        <TripPanel />
        <ArrivalBanner />
        <RideControls />
      </div>
      <div className="hud-region r-bc">
        <TripArrow />
        <DecorPanel />
        {!panel && !talking && !decor?.carrying && <InteractPrompt />}
      </div>
      <div className="hud-region r-br">
        <Speedometer />
        <MiniPhone />
        <FpsCounter />
      </div>
      <div className="hud-region r-bl">
        <NarwhalDialog />
      </div>
      {desk && <DeskTerminal />}
      {docks && <DocksHud />}
      {cafe && <CafeHud />}
      {ipo && <IpoHud />}
      {giltOn && <GiltHud />}
      {tapOn && <TapHud />}
      {offerOn && <OfferHud />}
      {bandOn && <BandHud />}
      {auction && <AuctionHud />}
      {loan && <LoanHud />}
      {storm && <StormHud />}
      {street && <StreetHud />}
      {(shiftId || road) && !panel && <SimFeedback key={`fb-${shiftId ?? 'road'}`} small={!shiftId} />}
      {shiftId && <SimTutorial key={shiftId} id={shiftId} />}
      <QuickApps />
      <NavTips />
      <AppReveal />
      <RatingPrompt />
      <CompetePrompt />
      <StreakWatcher />
      <AdminWatcher />
      <QuestSpot />
      <TouchControls />
    </div>
  );
}

/* Top left: Settings (Save & Exit is in there). */
function TopLeftButtons() {
  const open = useUI((s) => s.open);
  const panel = useUI((s) => s.panel);
  if (panel) return null;
  return (
    <div className="tl-buttons">
      <button className="corner-btn square" onClick={() => (playSfx('click'), open({ type: 'settings' }))} title="Settings, and Save & Exit" aria-label="Settings, and Save and exit">
        ⚙️
      </button>
    </div>
  );
}

/* Top left, beside Settings: spendable FinBucks. Tap for the bank. Net worth is on the FinPhone. */
function WalletBar() {
  const open = useUI((s) => s.open);
  const panel = useUI((s) => s.panel);
  const w = useGame((s) => s.world!);
  const spendable = w.finance.cash + w.finance.checking;
  if (panel) return null;
  const go = (app: string) => {
    playSfx('pop');
    open({ type: 'phone', app });
  };
  return (
    <div className="hud-wallet">
      <button className="wallet-pill" onClick={() => go('bank')} title="FinBucks you can spend (cash + checking). Tap for your bank." aria-label={`FinBucks: ${money(spendable)}. Open the bank.`}>
        <FinBucksCoin size="1.35em" />
        <span className="wallet-text">
          <span className="wallet-label">FinBucks</span>
          <b>{shortMoney(spendable)}</b>
        </span>
      </button>
    </div>
  );
}

/* Top right: a round minimap with the place name under it. Click it (or press M) for the big map. */
function MapCorner() {
  const location = useScene((s) => s.location);
  const interior = useScene((s) => s.interior);
  const voyage = useScene((s) => s.voyage);
  const open = useUI((s) => s.open);
  return (
    <div className="map-corner">
      <Minimap />
      {/* The name doubles as a clear way into the full map, where every place has Show the way */}
      {voyage ? (
        <span className="map-corner-name">{voyage.mode === 'sea' ? 'Open sea' : 'Over the ocean'}</span>
      ) : (
        <button type="button" className="map-corner-name" onClick={() => open({ type: 'map' })}>
          {interior?.startsWith('home:') ? 'Home' : interior ? 'Inside' : CITY_META[location].name}
          <span className="map-corner-hint">{forDevice('Click for the map')}</span>
        </button>
      )}
    </div>
  );
}

/* Bottom right: a little FinPhone showing the time, your FinBucks and level. Click it (or press P). */
function MiniPhone() {
  const open = useUI((s) => s.open);
  const panel = useUI((s) => s.panel);
  const keys = useSettings((s) => s.keys);
  const level = useGame((s) => s.world!.progress.level);
  const fresh = useGame((s) => REVEALED.some((id) => s.world!.progress.flags[`appNew:${id}`]));
  const t = useGame((s) => s.world!.time.t);
  if (panel) return null;
  const h = hourOf(t);
  const hh = Math.floor(h);
  const clock = `${hh % 12 === 0 ? 12 : hh % 12}:${String(Math.floor(((h - hh) * 60) / 15) * 15).padStart(2, '0')}`;
  return (
    <button
      className="mini-phone"
      onClick={() => {
        playSfx('pop');
        open({ type: 'phone' });
        act((d, fx) => recordEvent(d, fx, { type: 'menu', target: 'phone' }));
      }}
      title={`FinPhone (${keyLabel(keys.phone)}): bank, career, my stuff, map, learn and more`}
      aria-label="Open FinPhone"
    >
      <span className="mp-notch" />
      <span className="mp-screen">
        <span className="mp-time">{clock}</span>
        <span className="mp-ampm">{hh >= 12 ? 'PM' : 'AM'}</span>
        <span className="mp-level">Lv {level}</span>
      </span>
      <kbd>{keyLabel(keys.phone)}</kbd>
      {fresh && <span className="mp-new">New app</span>}
    </button>
  );
}

/**
 * FinPhone apps appear as they're needed (../phone/reveal.ts). The first time one does, say so.
 * A save from before this simply has everything it can see marked as known, without a note.
 */
function AppReveal() {
  useEffect(() => {
    const id = setInterval(() => {
      const w = useGame.getState().world;
      const ui = useUI.getState();
      if (!w || ui.loading.active || ui.run) return;
      const fresh = shownApps(w, REVEALED).filter((a) => !w.progress.flags[`app:${a}`]);
      const seeded = !!w.progress.flags.appsSeeded;
      if (!fresh.length && seeded) return;
      const visible = (id: string) => APPS.some((x) => x.id === id);
      act((d) => {
        d.progress.flags.appsSeeded = true;
        for (const a of fresh) {
          d.progress.flags[`app:${a}`] = true;
          // Tagged NEW on the phone until the player opens it (not for apps an old save already had)
          if (seeded && visible(a)) d.progress.flags[`appNew:${a}`] = true;
        }
      });
      if (!seeded) return;
      // One note, however many arrive at once (a level-up can bring three)
      const apps = fresh.map((a) => APPS.find((x) => x.id === a)).filter((app) => !!app);
      const names = apps.map((app) => app!.name);
      if (names.length) ui.pushToast({ text: `New on your FinPhone: ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]}`, icon: apps[0]!.icon, tone: 'gold' });
    }, 1500);
    return () => clearInterval(id);
  }, []);
  return null;
}

/**
 * First-time tips for getting around: what a portal does, how to ride your vehicle, how to find
 * your home, and how to find your way in a new city. Each plays once per world.
 */
function NavTips() {
  useEffect(() => {
    const tip = (flag: string, text: string) => {
      const w = useGame.getState().world;
      if (!w || w.progress.flags[flag] || useUI.getState().tour) return;
      act((d) => void (d.progress.flags[flag] = true));
      useUI.getState().sayNarwhal(text, 'confident');
    };
    const id = setInterval(() => {
      const w = useGame.getState().world;
      const ui = useUI.getState();
      if (!w || ui.panel || ui.narwhal.length || ui.loading.active || rt.flyover || mainEvent.open) return;
      const near = rt.nearTrigger?.kind;
      const scene = useScene.getState();
      // These tips wait while a tutorial quest is already walking the player through the same thing
      const on = (id: string) => w.progress.quests.active.some((a) => a.id === id);
      if (near === 'portal')
        tip('tipPortal', 'This portal takes you to another city. Press E to travel. Open the Map any time to see every city, jump to any building, or pick Show the way and follow the gold trail.');
      else if (near === 'vehicle' && !on('start-ride') && !on('q3b-starter'))
        tip('tipRide', 'Your ride is here! Press E to hop on. Drive with W A S D or the arrow keys, and press E again to get off. Lost it? Open My Stuff in your FinPhone and tap Bring it here.');
      else if (!on('q3b-starter') && w.assets.properties.some((pr) => (pr.houseId || condoDef(pr.itemId)) && !pr.rented))
        tip('tipHome', 'You own a home now! To get there, open My Stuff in your FinPhone, go to Property, and tap Show the way. Its front door says Go home.');
      else if (!on('start-portal') && scene.location !== 'park' && !scene.interior)
        tip('tipCity', 'New city! Every city is laid out the same way: one big sim straight ahead, the other right behind you, and smaller games to the left and right that give you an edge. Shops are on the corners. Follow the gold line to your next step. Click the minimap for the Map and the portal home.');
    }, 1000);
    return () => clearInterval(id);
  }, []);
  return null;
}

/**
 * A short row of shortcuts on the middle left, for the things players reach for without a quest
 * telling them to: their quests, their stuff and the map, then the leaderboard and a review. Everything else is in the
 * FinPhone. Keep this short: it is the one place the main screen has more than one button.
 */
function QuickApps() {
  const open = useUI((s) => s.open);
  const panel = useUI((s) => s.panel);
  const decor = useUI((s) => s.decor);
  const claimable = useGame((s) => toClaim(s.world!));
  const keys = useSettings((s) => s.keys);
  const contest = useContest((s) => s.state);
  useEffect(() => loadContest(), []);
  if (panel || decor) return null;
  const item = (id: string, name: string, icon: string, color: string, go: () => void, badge = 0, key?: string, tag?: string) => (
    <button
      key={id}
      className={cls('qa-btn', `qa-${id}`)}
      title={name}
      aria-label={badge ? `${name}: ${badge} to collect` : name}
      onClick={() => {
        playSfx('pop');
        go();
      }}
    >
      <span className="qa-icon" style={{ background: color }}>
        {icon}
      </span>
      <span className="qa-name">{name}</span>
      {key && <kbd className="qa-key">{key}</kbd>}
      {tag && <span className="qa-tag">{tag}</span>}
      {badge > 0 && <span className="dock-badge">{badge}</span>}
    </button>
  );
  const phone = (app: string) => () => {
    open({ type: 'phone', app });
    act((d, fx) => recordEvent(d, fx, { type: 'menu', target: 'phone' }));
  };
  const board = APPS.find((a) => a.id === 'leaderboard');
  return (
    <nav className="quick-apps" aria-label="Shortcuts">
      <span className="qa-head">Shortcuts</span>
      {item('career', 'Career', '💼', '#ff8a3d', () => (open({ type: 'phone', app: 'career', arg: claimable ? 'challenges' : undefined }), act((d, fx) => recordEvent(d, fx, { type: 'menu', target: 'phone' }))), claimable)}
      {item('bag', 'My Stuff', '🎒', '#8a5cf6', phone('bag'))}
      {item('map', 'Map', '🗺️', '#2f9a6a', () => open({ type: 'map' }), 0, keyLabel(keys.map))}
      <span className="qa-sep" aria-hidden="true" />
      {board && item('leaderboard', 'Leaderboard', board.icon, board.color, phone('leaderboard'))}
      {item('review', 'Leave a Review', '⭐', '#c9952a', openRating)}
      {item('compete', 'Compete', '📈', '#e5533d', () => window.open(COMPETE_URL, '_blank', 'noopener'), 0, undefined, contest === 'soon' ? 'Coming soon' : contest === 'closed' ? 'Ended' : undefined)}
    </nav>
  );
}

function Compass() {
  const [state, setState] = useState<{ angle: number; dist: number; label?: string } | null>(null);
  const hints = useSettings((s) => s.hints);
  useEffect(() => {
    const id = setInterval(() => {
      const g = rt.goal;
      if (!g) return setState(null);
      const dx = g.x - rt.player.x;
      const dz = g.z - rt.player.z;
      const dist = Math.hypot(dx, dz);
      // Angle relative to camera forward
      const camF = Math.atan2(-Math.sin(rt.camYaw), -Math.cos(rt.camYaw));
      const ang = Math.atan2(dx, dz) - camF;
      setState({ angle: -ang, dist, label: g.label });
    }, 120);
    return () => clearInterval(id);
  }, []);
  if (!state || !(hints || wayAsked()) || state.dist < 4) return null;
  return (
    <div className="hud-compass" aria-label={`Goal ${Math.round(state.dist)} meters away`}>
      <div className="arrow" style={{ transform: `rotate(${state.angle}rad)` }}>
        ▲
      </div>
      {state.label && <span className="tiny bold compass-label">{state.label}</span>}
      <span className="tiny bold compass-dist">
        {state.label ? '· ' : ''}
        {Math.round(state.dist)}m
      </span>
      {!worldRun.run && (
        <button
          type="button"
          className="compass-stop"
          title="Stop showing the way"
          aria-label="Stop showing the way"
          onClick={() => {
            playSfx('click');
            if (useUI.getState().guide) {
              useUI.getState().setGuide(null);
              updateGoalMarker();
            } else setQuestWay(false);
          }}
        >
          ✕
        </button>
      )}
    </div>
  );
}

function InteractPrompt() {
  const prompt = useUI((s) => s.prompt);
  const key = useSettings((s) => s.keys.interact);
  const riding = useRide((s) => s.riding);
  // At a sim's sign the button starts the sim, straight from the saddle
  if (riding && !(prompt && rt.nearTrigger?.kind === 'shift')) {
    return (
      <div className="hud-prompt">
        <button className="prompt-btn" onClick={() => getOff()}>
          <kbd>{keyLabel(key)}</kbd> Get off
        </button>
      </div>
    );
  }
  if (!prompt) return null;
  return (
    <div className="hud-prompt">
      <button className="prompt-btn" onClick={() => interact(rt.nearTrigger)}>
        <kbd>{keyLabel(key)}</kbd> {prompt.icon} {prompt.text}
      </button>
    </div>
  );
}

/*
 * NextGen Narwhal, always in the bottom left. When Narwhal has something to say, a speech
 * bubble pops up next to them (typewriter text, read-aloud, choices). Click Narwhal any time
 * for a hint about the current quest, or a money tip.
 */
function NarwhalDialog() {
  const line = useUI((s) => s.narwhal[0]);
  const count = useUI((s) => s.narwhal.length);
  const next = useUI((s) => s.nextNarwhal);
  const clear = useUI((s) => s.clearNarwhal);
  const say = useUI((s) => s.sayNarwhal);
  const panel = useUI((s) => s.panel);
  const w = useGame((s) => s.world!);
  const readAloud = useSettings((s) => s.readAloud);
  const [shown, setShown] = useState('');
  const reduced = useSettings((s) => s.reducedMotion);
  const here = useScene((s) => s.location);
  const cs = useMemo(() => nextStep(w, here, cityName), [w, here]);
  const wayOn = questWayOn(w);
  // Clicking Narwhal tucks the quest bubble away (and back). Remembered on this device.
  const [tucked, setTucked] = useState(false);
  useEffect(() => {
    try {
      setTucked(localStorage.getItem('fc-narwhal-tucked') === '1');
    } catch {
      // Only a nicety.
    }
  }, []);
  const toggleTucked = () => {
    setTucked((v) => {
      try {
        localStorage.setItem('fc-narwhal-tucked', v ? '0' : '1');
      } catch {
        // Only a nicety.
      }
      return !v;
    });
  };
  // Typewriter
  useEffect(() => {
    if (!line) return;
    if (reduced) return setShown(line.text);
    setShown('');
    let i = 0;
    const id = setInterval(() => {
      i += 2;
      setShown(line.text.slice(0, i));
      if (i >= line.text.length) clearInterval(id);
    }, 16);
    if (readAloud) speak(line.text);
    return () => clearInterval(id);
  }, [line, readAloud, reduced]);
  useEffect(() => {
    if (!line) return;
    const h = (e: KeyboardEvent) => {
      if ((e.code === 'Enter' || e.code === 'Space') && !useUI.getState().panel && !isTyping(e)) {
        if (shown.length < line.text.length) setShown(line.text);
        else {
          stopSpeaking();
          next();
        }
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [line, shown, next]);

  // Hide behind full-screen panels.
  if (panel && !line) return null;

  const hint = () => {
    playSfx('pop');
    if (line) {
      stopSpeaking();
      return clear();
    }
    const entry = w.difficulty === 'entry';
    if (cs) {
      const lines = cs.kind === 'career' ? [cs.say] : entry ? cs.step.entrySay ?? cs.step.say : cs.step.proSay ?? cs.step.say;
      say(lines?.[lines.length - 1] ?? forDevice(textFor(cs.step, entry ? 'entry' : 'advanced')), 'talking');
    } else {
      const t = tips.tips[Math.floor(Math.random() * tips.tips.length)];
      say(t.text, 'confident');
    }
  };

  const speaker = line?.text.match(/^([A-Z][\w .']+): “/);
  return (
    <div className={cls('narwhal-guide', line && 'speaking')}>
      <button
        type="button"
        className="narwhal-guide-body"
        onClick={() => {
          if (line || !cs) return hint();
          playSfx('click');
          toggleTucked();
        }}
        title={line ? 'Close' : cs ? (tucked ? 'Show your quest' : 'Hide your quest') : 'Ask Narwhal for a tip'}
        aria-label={line ? 'Close Narwhal' : cs ? (tucked ? 'Show your quest' : 'Hide your quest') : 'Ask Narwhal for a tip'}
      >
        <img key={line?.id ?? 'idle'} src={NARWHAL_ART} alt="NextGen Narwhal" draggable={false} />
        {!line && (tucked || !cs) && <span className="narwhal-guide-ping">{cs ? '!' : '?'}</span>}
      </button>
      {!line && cs && !tucked && (
        <div className="narwhal-bubble idle">
          <button type="button" className="idle-main" onClick={hint} title="Tap for a hint from Narwhal">
            <span className="narwhal-bubble-head">
              <img src={narwhalFace('confident')} alt="" />
              <span>
                <b className="next-tag">Next</b> {cs.kind === 'career' ? cs.title : `${cs.quest.title} · ${cs.index + 1}/${cs.quest.steps.length}`}
              </span>
            </span>
            <span className="idle-text">{forDevice(textFor(cs.step, w.difficulty === 'entry' ? 'entry' : 'advanced'))}</span>
            {cs.step.goal.type === 'move' && (
              <span className="idle-bar">
                <span style={{ width: `${Math.min(100, ((cs.kind === 'quest' ? cs.progress : 0) / (cs.step.goal.value ?? 1)) * 100)}%` }} />
              </span>
            )}
            <span className="idle-hint">Tap for a hint</span>
          </button>
          <button
            type="button"
            className={cls('quest-way-btn', wayOn && 'on')}
            aria-pressed={wayOn}
            onClick={() => {
              playSfx('click');
              setQuestWay(!wayOn);
            }}
          >
            🧭 {wayOn ? 'Hide the way' : 'Show the way'}
          </button>
        </div>
      )}
      {line && (
        <div className="narwhal-bubble hud-dialog" role="dialog" aria-live="polite" key={line.id}>
          <div className="narwhal-bubble-head">
            <img src={narwhalFace(line.mood)} alt="" />
            <span>{speaker ? speaker[1] : 'NextGen Narwhal'}</span>
            <span className="grow" />
            <button className="btn icon small ghost" title="Read aloud" onClick={() => speak(line.text)}>
              🔊
            </button>
            {count > 1 && (
              <button className="btn small ghost" onClick={() => (stopSpeaking(), clear())} title="Skip all">
                Skip all
              </button>
            )}
          </div>
          <p className="dialog-text">{shown}</p>
          {line.choices ? (
            <div className="row wrap">
              {line.choices.map((c) => (
                <button
                  key={c.label}
                  className="btn small primary"
                  onClick={() => {
                    next();
                    c.onPick();
                  }}
                >
                  {c.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="row dialog-ok" style={{ justifyContent: 'flex-end' }}>
              <button
                className="btn small primary"
                onClick={() => {
                  playSfx('click');
                  if (shown.length < line.text.length) setShown(line.text);
                  else {
                    stopSpeaking();
                    next();
                  }
                }}
              >
                {count > 1 ? `Next ▶ (${count - 1})` : 'Got it! ✓'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** On-screen joystick + buttons for touch devices. */
function TouchControls() {
  // Shown straight away on touch screens; a touch laptop shows them after the first touch.
  const [touch, setTouch] = useState(isTouch);
  const base = useRef<{ x: number; y: number; id: number } | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const riding = useRiding();
  // Let go of "come down" when getting off, so it never sticks
  useEffect(() => {
    if (!riding) virtual.down = false;
  }, [riding]);
  const release = () => {
    base.current = null;
    setKnob({ x: 0, y: 0 });
    virtual.x = virtual.y = 0;
    virtual.sprint = false;
  };
  useEffect(() => {
    const on = () => setTouch(true);
    window.addEventListener('touchstart', on, { once: true });
    return () => window.removeEventListener('touchstart', on);
  }, []);
  if (!touch) return null;
  return (
    <>
      <div
        className="joystick"
        onPointerDown={(e) => {
          base.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
          // Capture keeps the stick working when the thumb slides off it. A touch the browser has
          // already ended can't be captured; the stick still works without it.
          try {
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
          } catch {
            /* touch already gone */
          }
        }}
        onPointerMove={(e) => {
          const b = base.current;
          if (!b || b.id !== e.pointerId) return;
          const dx = Math.max(-50, Math.min(50, e.clientX - b.x));
          const dy = Math.max(-50, Math.min(50, e.clientY - b.y));
          setKnob({ x: dx, y: dy });
          virtual.x = dx / 50;
          virtual.y = -dy / 50;
          virtual.sprint = Math.hypot(dx, dy) > 45;
        }}
        onPointerUp={release}
        // iOS cancels the touch for system gestures (notification shade, home swipe); never leave the player walking
        onPointerCancel={release}
        onLostPointerCapture={release}
      >
        <div className="knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
      </div>
      <div className="touch-buttons">
        <button
          className="touch-btn"
          onPointerDown={() => {
            virtual.jump = true;
            if (!rt.vehicle) virtual.jumpTap = true;
          }}
          onPointerUp={() => (virtual.jump = false)}
          onPointerLeave={() => (virtual.jump = false)}
          onPointerCancel={() => (virtual.jump = false)}
          aria-label="Jump"
        >
          ⤒
        </button>
        {riding && airborne(riding) && (
          <button
            className="touch-btn"
            onPointerDown={() => (virtual.down = true)}
            onPointerUp={() => (virtual.down = false)}
            onPointerLeave={() => (virtual.down = false)}
            onPointerCancel={() => (virtual.down = false)}
            aria-label="Come down"
          >
            ⤓
          </button>
        )}
        <button className="touch-btn gold" onClick={() => interact(rt.nearTrigger)} aria-label="Interact">
          E
        </button>
      </div>
    </>
  );
}

function WorldActivityHud() {
  const wa = useUI((s) => s.worldActivity);
  if (!wa) return null;
  // The city sims draw their own
  if (JOB_BY_ID.has(wa.id)) return null;
  const d = (wa.data ?? {}) as { title?: string; lines?: string[]; timeLeft?: number };
  return (
    <div className="hud-activity">
      <b className="pixel">{d.title ?? 'Activity'}</b>
      {typeof d.timeLeft === 'number' && <div className="pixel big">⏱️ {Math.ceil(d.timeLeft)}s</div>}
      {(d.lines ?? []).map((l, i) => (
        <div key={i} className="small">
          {l}
        </div>
      ))}
    </div>
  );
}

/** An activity closed mid-play waits here, ready to pick up where it stopped. */
function ResumeRun() {
  const run = useUI((s) => s.run);
  const panel = useUI((s) => s.panel);
  if (!run || (panel?.type === 'activity' && panel.id === run.id)) return null;
  return (
    <div className="resume-run">
      <button type="button" className="resume-go" onClick={() => (playSfx('pop'), useUI.getState().open({ type: 'activity', id: run.id }))} title="Pick up where you left off">
        <span className="resume-tag">Paused</span>
        <b>Resume {run.name}</b>
      </button>
      <button type="button" className="resume-x" onClick={() => (playSfx('click'), useUI.getState().setRun(null))} title="Quit this run" aria-label="Quit this run">
        ✕
      </button>
    </div>
  );
}

function FpsCounter() {
  const show = useSettings((s) => s.showFps);
  const fps = useUI((s) => s.fps);
  if (!show) return null;
  return <div className="hud-fps mono">{fps} fps</div>;
}

/** "Welcome to …" title card shown for a few seconds after arriving in a city. */
function ArrivalBanner() {
  const location = useScene((s) => s.location);
  const interior = useScene((s) => s.interior);
  const loading = useUI((s) => s.loading.active);
  const [show, setShow] = useState<string | null>(null);
  const [skip, setSkip] = useState(false);
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (interior || loading) return;
    if (last.current === location) return;
    last.current = location;
    setShow(location);
    const fly = !!(rt.flyover || rt.flyoverPending);
    setSkip(fly);
    const t = setTimeout(() => setShow(null), fly ? 7000 : 4200);
    return () => clearTimeout(t);
  }, [location, interior, loading]);
  if (!show) return null;
  const meta = CITY_META[show as keyof typeof CITY_META];
  return (
    <div className="arrival-banner" aria-live="polite">
      <div className="arrival-kicker">{show === 'park' ? 'Home base' : 'Welcome to'}</div>
      <div className="pixel arrival-name">{meta.name}</div>
      <div className="arrival-sub">{meta.theme}</div>
      {skip && <div className="arrival-skip">Press any key to skip</div>}
    </div>
  );
}

'use client';
import { useEffect } from 'react';
import { installViewport } from './viewport';
import { useUI } from '@/store/ui';
import { useSettings } from '@/store/settings';
import { setEffectHandler } from '@/store/game';
import { installInput } from '@/engine/input';
import { setVolumes } from '@/engine/audio';
import { IntroScreen, TitleScreen, CreditsScreen } from './screens/TitleScreens';
import { WorldsScreen } from './screens/WorldsScreen';
import { playEffects } from './effects';
import { Toasts } from './Toasts';
import { LoadingScreen } from './loading/LoadingScreen';
import { ORG_LOGO } from './common';
import GameView from './GameView';
import { Confetti } from './Confetti';
import { RotateHint } from './RotateHint';
import { GameBoundary, No3DScreen, canDraw3D } from './screens/TroubleScreen';
import { PausedScreen, gamePaused } from './screens/PausedScreen';

export default function GameRoot() {
  const screen = useUI((s) => s.screen);
  const loaded = useSettings((s) => s.loaded);
  const loadingActive = useUI((s) => s.loading.active);
  const music = useSettings((s) => s.music);
  const sfx = useSettings((s) => s.sfx);

  useEffect(() => {
    useSettings.getState().load();
    setEffectHandler(playEffects);
    installInput();
    const unpin = installViewport();
    if (process.env.NODE_ENV !== 'production') {
      // Dev-only debug handle for automated checks
      Promise.all([import('@/engine/runtime'), import('@/store/game'), import('@/store/scene'), import('@/engine/vehicles'), import('@/world/ParkedVehicles'), import('@/engine/input'), import('@/engine/walk'), import('@/engine/atlas'), import('@/engine/route'), import('./travel'), import('@/engine/winterTune'), import('@/activities/world/jobRun'), import('@/activities/world/docksRun'), import('@/game/sims/tradeDocks'), import('@/activities/world/cafeRun'), import('@/game/sims/cafeCash'), import('@/activities/world/ipoRun'), import('@/game/sims/ipoBell'), import('@/activities/world/giltRun'), import('@/game/sims/giltDesk'), import('@/activities/world/tapRun'), import('@/game/sims/tapPay'), import('@/activities/world/offerRun'), import('@/game/sims/startupOffer'), import('@/activities/world/bandRun'), import('@/game/sims/policyBand'), import('@/activities/world/deskRun'), import('@/game/sims/earningsDesk'), import('@/activities/world/auctionRun'), import('@/activities/world/loanRun'), import('@/activities/world/stormRun'), import('@/activities/world/streetRun')]).then(([r, g, sc, v, pv, inp, wk, at, rte, trv, wt, jb, dcks, dcksSim, cf, cfSim, ib, ibSim, gd, gdSim, tp, tpSim, of, ofSim, pb, pbSim, dk, dkSim, au, loanM, stormM, streetM]) => {
        // ride(itemId) / getOff() let scripted checks drive any vehicle without buying it
        const ride = (itemId: string, at?: 'dock' | 'garage') => {
          const spot = at ? r.rt[at] : null;
          v.mountVehicle('dev-' + itemId, itemId, spot?.x ?? r.rt.player.x, spot?.z ?? r.rt.player.z, spot?.rot ?? r.rt.playerRotY);
          pv.useRide.getState().set('dev-' + itemId);
        };
        (window as unknown as Record<string, unknown>).__fc = { rt: r.rt, game: g.useGame, ui: useUI, scene: sc.useScene, act: g.act, settings: useSettings, ride, getOff: pv.getOff, summon: pv.summonVehicle, stepVehicle: v.updateVehicle, virtual: inp.virtual, walkTo: wk.walkTo, uniforms: at.worldUniforms, route: rte, travel: trv, winterTune: wt.startWinterTune, shift: jb.shift, startShift: jb.startShift, settleRun: jb.settleRun, docks: dcks.docks, docksSim: dcksSim, cafe: cf.cafe, cafeSim: cfSim, ipo: ib.ipo, ipoSim: ibSim, gilt: gd.gilt, giltSim: gdSim, tap: tp.tap, tapSim: tpSim, offer: of.offer, offerSim: ofSim, band: pb.band, bandSim: pbSim, desk: dk.desk, deskSim: dkSim, auction: au.auction, loan: loanM.loan, storm: stormM.storm, street: streetM.street };
      });
    }
    return unpin;
  }, []);
  useEffect(() => setVolumes(music, sfx), [music, sfx]);

  // Paused for a rework: only the 'come back' screen, none of the game
  if (gamePaused()) return <PausedScreen />;
  if (!loaded) return <div className="boot-blank" />;
  if (!canDraw3D()) return <No3DScreen />;
  return (
    <GameBoundary>
      {screen === 'intro' && <IntroScreen />}
      {screen === 'title' && <TitleScreen />}
      {screen === 'worlds' && <WorldsScreen />}
      {screen === 'credits' && <CreditsScreen />}
      {screen === 'game' && <GameView />}
      <LoadingOverlay />
      {(screen === 'game' || loadingActive) && <RotateHint />}
      {screen !== 'game' && <Toasts />}
      <Confetti />
    </GameBoundary>
  );
}

function LoadingOverlay() {
  const loading = useUI((s) => s.loading);
  if (!loading.active) return null;
  return <LoadingScreen loading={loading} />;
}


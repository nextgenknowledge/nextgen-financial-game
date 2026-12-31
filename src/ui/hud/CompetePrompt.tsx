'use client';
/**
 * "Win a share of $300": the trading competition's card, shown once per browser and only while
 * the contest is open (before launch, only to the team signed in with the contest code). It
 * waits for a calm moment: never in the starting tutorial, a sim, an activity or a menu.
 * Compete opens fincity.dev/compete in a new tab, so the world stays where it is.
 */
import { useEffect, useState } from 'react';
import { useUI } from '@/store/ui';
import { useGame } from '@/store/game';
import { inTutorial } from '@/game/progress/quests';
import { playSfx } from '@/engine/audio';
import { COMPETE_URL, PROMPT_KEY, loadContest, promptAllowed, useContest } from '@/compete/contest';
import { mainEvent } from './MainEvent';
import { Button, Modal } from '../common';

const seen = () => {
  try {
    return localStorage.getItem(PROMPT_KEY) === '1';
  } catch {
    return true;
  }
};

export function CompetePrompt() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    loadContest();
    const from = Date.now() + 20_000;
    const id = setInterval(() => {
      if (Date.now() < from || seen() || !promptAllowed(useContest.getState())) return;
      const ui = useUI.getState();
      const w = useGame.getState().world;
      if (!w || inTutorial(w) || mainEvent.open || ui.screen !== 'game' || ui.loading.active || document.visibilityState !== 'visible') return;
      if (ui.panel || ui.tour || ui.coach || ui.run || ui.decor || ui.narwhal.length || ui.worldActivity || ui.streakShow || ui.streakCal || ui.rating) return;
      playSfx('pop');
      setShow(true);
      clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, []);

  if (!show) return null;
  const close = () => {
    try {
      localStorage.setItem(PROMPT_KEY, '1');
    } catch {}
    setShow(false);
  };
  return (
    <Modal title="🏆 Win a share of $300" onClose={close} accent="gold" className="compete-prompt">
      <p>
        The Fin City Trading Competition: start with $10,000 of pretend money, trade real stocks and crypto for 100 market days
        (about five minutes), and the top 3 returns win $150, $100 and $50. It&apos;s free, and you can play as often as you like.
      </p>
      <div className="row" style={{ gap: '0.6rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        <Button variant="ghost" onClick={close}>
          Maybe later
        </Button>
        <Button
          variant="gold"
          onClick={() => {
            close();
            window.open(COMPETE_URL, '_blank', 'noopener');
          }}
        >
          Compete
        </Button>
      </div>
    </Modal>
  );
}

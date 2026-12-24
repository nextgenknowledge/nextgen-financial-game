'use client';
import { useEffect, useState } from 'react';
import { useUI } from '@/store/ui';
import { useGame } from '@/store/game';
import { currentStep } from '@/game/progress/quests';
import { PAGE_OF } from '../phone/reveal';
import { isTouch } from '../touch';

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The app to tap on the home screen, then its page inside that app. */
function spotInPhone(want: string | undefined, app?: string, arg?: string): string | null {
  if (!want) return null;
  const home = PAGE_OF[want]?.[0] ?? want;
  if (!app) return `[data-app="${home}"]`;
  return app === home && !arg && home !== want ? `[data-app="${PAGE_OF[want][1]}"]` : null;
}

/** Lights up the HUD element the current quest step is talking about. Play carries on around it. */
export function QuestSpot() {
  const [box, setBox] = useState<Box | null>(null);

  useEffect(() => {
    let shown: Element | null = null;
    const id = setInterval(() => {
      const ui = useUI.getState();
      const w = useGame.getState().world;
      const phone = ui.panel?.type === 'phone' ? ui.panel : null;
      const step = w && (!ui.panel || phone) && !ui.tour && !ui.run && !ui.loading.active ? currentStep(w)?.step : null;
      // With the phone open, light up the app to tap; on its screen there's nothing left to point at
      const selector = phone
        ? spotInPhone(step?.appSpot, phone.app, phone.arg)
        : step && (isTouch() ? step.touchSpot ?? step.spot : step.spot);
      const el = selector ? document.querySelector(selector) : null;
      const screen = el?.closest('.phone-screen');
      // A page further down the phone: bring it up once, then let the player scroll freely
      if (screen && shown !== el) el!.scrollIntoView({ block: 'center' });
      shown = el;
      const r = el?.getBoundingClientRect();
      const s = screen?.getBoundingClientRect();
      const mid = r ? r.top + r.height / 2 : 0;
      if (s && (mid < s.top || mid > s.bottom)) return setBox(null);
      setBox((old) => {
        if (!r || !r.width) return null;
        const next = { x: r.left - 6, y: r.top - 6, w: r.width + 12, h: r.height + 12 };
        return old && old.x === next.x && old.y === next.y && old.w === next.w && old.h === next.h ? old : next;
      });
    }, 200);
    return () => clearInterval(id);
  }, []);

  if (!box) return null;
  return <div className="quest-spot" style={{ left: box.x, top: box.y, width: box.w, height: box.h }} />;
}

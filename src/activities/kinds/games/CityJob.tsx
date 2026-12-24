'use client';
/** City sims (one per city): the way in and the debrief. The sim itself runs in a scene of its own, see src/activities/world/jobRun.ts. */
import { useState } from 'react';
import type { KindProps } from '../../types';
import { Button } from '@/ui/common';
import { cls } from '@/ui/format';
import { useGame } from '@/store/game';
import { useUI } from '@/store/ui';
import { JOB_BY_ID, UNIT, career, servedAt } from '@/game/cityJobs';
import { currentStep, inTutorial } from '@/game/progress/quests';
import { shift, startShift } from '../../world/jobRun';
import { NextMainEvent } from '@/ui/hud/MainEvent';
import { Debrief } from './kit';

const INTRO: Record<string, string> = {
  'seed-street': 'Investors hand you $20 million and eight years. Most startups you back will fail. One might not.',
  'storm-desk': 'You have $40 million, a chart of the islands and four typhoon seasons to get through.',
  'loan-desk': 'The doors are open and people are waiting. Some will pay back every cent. Some have left something out.',
  'auction-room': 'Investors trust you with £100 million. Today, companies go under the hammer.',
  'earnings-desk': 'The fund gives you $10 million, a desk and a calendar full of earnings reports.',
  'policy-band': 'You run the central bank of Singapore. Keep your dollar inside its band and prices calm, with speculators waiting for you to slip.',
  'startup-offer': 'Three startups want to hire you. Each one offers some pay and a slice of the company, and most startups fail.',
  'tap-pay': 'Everyone in the station pays by card, and some of the cards are fake. You decide how strict each gate is.',
  'gilt-desk': 'You deal in government bonds. Clients keep tipping your beam, and three times the Bank will change interest rates.',
  'ipo-bell': 'Three companies want to sell shares to the public for the first time. You set the price, then you ring the bell.',
  'corner-cafe-cash': 'You just bought the busiest café in the park. It makes a profit. Now see if you can keep money in the till.',
  'trade-docks': 'The bank gives you $30 million and a dock full of ships. Sellers want paying today. Buyers pay when the cargo lands, if they pay at all.',
};

/** Entry plays by gentler, steadier rules at every rank, so its cards say what you do, not what gets harder. */
export const EASY_JOB: Record<string, string> = {
  'loan-desk': 'Four people a day ask for a loan. Pick the ones who will pay it back.',
  'earnings-desk': 'Three companies share their news. Guess which way each stock goes.',
  'auction-room': 'Three companies for sale. Find out what they are worth, then bid.',
  'seed-street': 'New startups pitch each year. Back the good ones.',
  'policy-band': 'Keep the balloon between the lanterns, and change the path when news is here to stay.',
  'startup-offer': 'Pick a startup job, earn your slice of the pie, and leave if the cash runs out.',
  'tap-pay': 'Stop the thieves, but keep the queues short so customers stay.',
  'gilt-desk': 'Trade bonds with your clients, then level the beam before the Bank speaks.',
  'ipo-bell': 'Find a price where enough buyers keep their shares. Then ring the bell!',
  'corner-cafe-cash': 'Run the café for ten weeks. Keep enough money in the tank to pay every bill.',
  'trade-docks': 'Eight ships need money. Pick who you trust to pay you back.',
  'storm-desk': 'Five ports need protecting. Pick the ones that pay well.',
};

export function CareerLadder({ id, served }: { id: string; served: number }) {
  const { ranks, index, next } = career(id, served);
  const from = ranks[index].at;
  const unit = JOB_BY_ID.get(id)?.unit ?? 'calls';
  const easy = useGame((s) => s.world?.difficulty === 'entry') ? EASY_JOB[id] : undefined;
  const left = next ? next.at - served : 0;
  return (
    <div className="job-career">
      <ol>
        {ranks.map((k, i) => (
          <li key={k.name} className={cls(i < index && 'done', i === index && 'now')}>
            <b>{k.name}</b>
            <span>{i <= index ? (easy ? (i === index ? easy : 'Done') : k.news) : `${k.at} ${UNIT[unit]}`}</span>
          </li>
        ))}
      </ol>
      <div className="job-next">
        <i style={{ transform: `scaleX(${next ? (served - from) / (next.at - from) : 1})` }} />
        <span>{next ? `${left} more ${left === 1 ? UNIT[unit].replace(/s$/, '') : UNIT[unit]} until ${next.name}` : `Top of the ladder. ${served} ${UNIT[unit]}.`}</span>
      </div>
    </div>
  );
}

export default function CityJob({ def, onFinish }: KindProps) {
  const [last] = useState(() => (shift.lastEnd?.id === def.id ? shift.lastEnd : null));
  const served = useGame((s) => servedAt(s.world, def.id));
  const again = () => void startShift(def.id);
  // The tutorial has somewhere to be: straight on to its next step
  const world = useGame((s) => s.world);
  const step = world && inTutorial(world) ? currentStep(world) : null;
  const leave = () => {
    shift.lastEnd = null;
    useUI.getState().setRun(null);
    useUI.getState().closeAll();
  };
  if (last)
    return (
      <div className="gk-game">
        <Debrief
          end={{
            ...last.end,
            extra: (
              <>
                {last.end.extra}
                <CareerLadder id={def.id} served={last.after} />
                {!step && <NextMainEvent id={def.id} onGo={() => {
                    shift.lastEnd = null;
                    useUI.getState().setRun(null);
                  }} />}
              </>
            ),
          }}
          out={last.out}
          starsDef={def}
          onAgain={again}
          next={step && step.step.goal.target !== def.id ? { label: `Next: ${step.quest.title}`, go: leave } : undefined}
          onDone={() => {
            shift.lastEnd = null;
            onFinish({ score: last.end.score, paid: last.out, summary: last.end.summary });
          }}
        />
      </div>
    );
  return (
    <div className="gk-game">
      <p style={{ margin: 0 }}>{INTRO[def.id]}</p>
      <CareerLadder id={def.id} served={served} />
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <Button variant="gold" size="big" onClick={again}>
          Start
        </Button>
      </div>
    </div>
  );
}

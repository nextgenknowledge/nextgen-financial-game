'use client';
/** Claw of Odds (Coin Arcade): a claw machine that shows its real payout rate. Keep grabbing, or walk away? */
import { useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { CABINET_SECONDS, CLAW, clawEV, clawScore, grab, newClaw, type ClawState } from '@/game/sims/arcade';
import { Debrief, Meters, useGameClock, useRuns, type MeterSpec } from '../kit';

export default function ClawOfOdds(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Machine key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

function Machine({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<ClawState>(newClaw());
  const t = useRef(0);
  const clawX = useRef(0.5);
  const prizeX = useRef(0.2 + rng.next() * 0.6);
  const busy = useRef(0);
  const [result, setResult] = useState<null | 'win' | 'miss'>(null);
  const over = useRef(false);
  const [, bump] = useState(0);

  const end = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    onEnd({
      score: clawScore(v),
      won: v.tokens >= CLAW.tokens,
      icon: v.tokens >= CLAW.tokens ? '🧸' : '🕹️',
      title: `Walked away with ${v.tokens} of ${CLAW.tokens} tokens`,
      cause: v.tokens < CLAW.tokens / 2 ? `${v.grabs} grabs, ${v.wins} win${v.wins === 1 ? '' : 's'}: the machine pays out about 1 grab in 10, so the more you play, the more it keeps.` : undefined,
      takeaway: `Each grab costs 1 token and pays back ${(CLAW.winRate * CLAW.prizeTokens).toFixed(1)} on average, a loss of ${Math.abs(clawEV()).toFixed(1)} tokens a grab. That gap is the house edge: in any game built to make money, the longer you play, the more you lose.`,
      summary: `${v.tokens}/${CLAW.tokens} tokens kept.`,
    });
  };

  useGameClock((dt) => {
    if (over.current) return;
    t.current += dt;
    clawX.current = 0.5 + Math.sin(t.current * 2.3) * 0.42;
    if (busy.current > 0) {
      busy.current -= dt;
      if (busy.current <= 0) {
        setResult(null);
        prizeX.current = 0.15 + rng.next() * 0.7;
        if (s.current.tokens <= 0) end();
      }
    }
    if (t.current >= CABINET_SECONDS) end();
    bump((n) => n + 1);
  }, true);

  const doGrab = () => {
    const v = s.current;
    if (busy.current > 0 || over.current || v.tokens <= 0) return;
    const timing = 1 - Math.min(1, Math.abs(clawX.current - prizeX.current) / 0.25);
    const win = grab(v, timing, rng);
    setResult(win ? 'win' : 'miss');
    playSfx(win ? 'levelup' : 'wrong');
    busy.current = 1.1;
  };

  const v = s.current;
  const meters: MeterSpec[] = [
    { label: 'Time', icon: '⏱️', value: CABINET_SECONDS - t.current, fill: 1 - t.current / CABINET_SECONDS, text: `${Math.ceil(CABINET_SECONDS - t.current)}s` },
    { label: 'Tokens', icon: '🪙', value: v.tokens, fill: v.tokens / 40, text: `${v.tokens}`, tone: v.tokens >= CLAW.tokens ? 'good' : 'warn' },
    { label: 'Grabs', icon: '🕹️', value: v.grabs, fill: v.grabs / 30, text: `${v.grabs}` },
    { label: 'Wins', icon: '🧸', value: v.wins, fill: v.wins / 4, text: `${v.wins}`, tone: 'good' },
  ];
  return (
    <>
      <Meters items={meters} />
      <div className="co-box">
        <span className={cls('co-claw', result && 'down')} style={{ left: `${clawX.current * 100}%` }} aria-hidden="true" />
        <span className="co-prize" style={{ left: `${prizeX.current * 100}%` }} aria-hidden="true">
          🧸
        </span>
        {result && <span className={cls('co-result', result)}>{result === 'win' ? `Won! +${CLAW.prizeTokens} tokens` : 'Slipped out of the claw…'}</span>}
      </div>
      <div className="co-odds">
        Posted payout: about <b>1 grab in {Math.round(1 / CLAW.winRate)}</b> wins. A prize is worth {CLAW.prizeTokens} tokens, a grab costs 1. Good timing helps a little; the machine decides the rest.
      </div>
      <div className="row" style={{ justifyContent: 'center', gap: 10 }}>
        <button type="button" className="btn gold big" disabled={v.tokens <= 0} onClick={doGrab}>
          Grab (1 token)
        </button>
        <button type="button" className="btn big" onClick={end}>
          Cash out and walk away
        </button>
      </div>
    </>
  );
}

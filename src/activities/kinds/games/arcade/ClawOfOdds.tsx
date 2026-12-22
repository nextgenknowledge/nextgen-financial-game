'use client';
/** Claw of Odds (Coin Arcade): a claw machine that shows its real payout rate. Keep grabbing, or walk away? */
import { useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { CABINET_SECONDS, CLAW, PRIZES, clawEV, clawScore, grab, grabPrize, newClaw, prizesEV, type ClawState } from '@/game/sims/arcade';
import { money } from '../../../world/feedback';
import { Debrief, Meters, call, flash, guard, isEntry, useGameClock, useNow, useRuns, type MeterSpec } from '../kit';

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
  const easy = isEntry();
  const ev = easy ? clawEV() : prizesEV();
  const [result, setResult] = useState<null | number>(null);
  const asked = useRef(false);
  const over = useRef(false);
  const [, bump] = useState(0);

  const end = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    // Set aside what luck did: every grab costs this much on average
    call('What the grabs cost you', -v.grabs, 'tokens');
    call('What the prizes gave back', v.tokens - CLAW.tokens + v.grabs, 'tokens');
    onEnd({
      score: clawScore(v),
      won: v.tokens >= CLAW.tokens,
      icon: v.tokens >= CLAW.tokens ? '🧸' : '🕹️',
      title: `Walked away with ${v.tokens} of ${CLAW.tokens} tokens`,
      cause: v.tokens < CLAW.tokens / 2 ? `${v.grabs} grabs, ${v.wins} win${v.wins === 1 ? '' : 's'}: about ${easy ? '1 grab in 10' : '13 grabs in 100'} wins something, so the more you play, the more it keeps.` : undefined,
      takeaway: `Each grab costs 1 token and pays back ${(ev + 1).toFixed(2)} on average, a loss of ${Math.abs(ev).toFixed(2)} tokens a grab. That gap is the house edge: in any game built to make money, the longer you play, the more you lose.`,
      summary: `${v.tokens}/${CLAW.tokens} tokens kept.`,
    });
  };

  useGameClock((dt) => {
    if (over.current) return;
    t.current += dt;
    clawX.current = 0.5 + Math.sin(t.current * (easy ? 1.5 : 2.3)) * 0.42;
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
    const stop = !asked.current && v.grabs >= 5 && v.tokens < CLAW.tokens;
    if (stop) asked.current = true;
    guard(stop && { title: 'Look at your tokens', text: `You started with ${CLAW.tokens} and have ${v.tokens}. The machine wins 9 times out of 10. Walking away now keeps what is left.` }, grabNow);
  };
  const grabNow = () => {
    const v = s.current;
    const timing = 1 - Math.min(1, Math.abs(clawX.current - prizeX.current) / 0.25);
    const won = easy ? (grab(v, timing, rng) ? CLAW.prizeTokens : 0) : grabPrize(v, timing, rng);
    setResult(won);
    if (won) money(won, `+${won}`, { note: 'tokens won' });
    else playSfx('wrong');
    busy.current = 1.1;
  };

  useNow(() => `Each grab costs 1 token and usually wins nothing. You have ${s.current.tokens} of ${CLAW.tokens}. The best score comes from walking away early.`);

  const v = s.current;
  const meters: MeterSpec[] = [
    { label: 'Time', icon: '⏱️', value: CABINET_SECONDS - t.current, fill: 1 - t.current / CABINET_SECONDS, text: `${Math.ceil(CABINET_SECONDS - t.current)}s` },
    { label: 'Tokens', icon: '🪙', value: v.tokens, fill: v.tokens / 40, text: `${v.tokens}`, tone: v.tokens >= CLAW.tokens ? 'good' : 'warn', purse: true },
    { label: 'Grabs', icon: '🕹️', value: v.grabs, fill: v.grabs / 30, text: `${v.grabs}` },
    { label: 'Wins', icon: '🧸', value: v.wins, fill: v.wins / 4, text: `${v.wins}`, tone: 'good' },
  ];
  return (
    <>
      <Meters items={meters} />
      <div className="co-box">
        <span className={cls('co-claw', result !== null && 'down')} style={{ left: `${clawX.current * 100}%` }} aria-hidden="true" />
        <span className="co-prize" style={{ left: `${prizeX.current * 100}%` }} aria-hidden="true">
          🧸
        </span>
        {result !== null && <span className={cls('co-result', result ? 'win' : 'miss')}>{result ? `Won! +${result} tokens` : 'Slipped out of the claw…'}</span>}
      </div>
      <div className="co-odds">
        {easy ? (
          <>
            About <b>1 grab in {Math.round(1 / CLAW.winRate)}</b> wins. A prize is worth {CLAW.prizeTokens} tokens and a grab costs 1. So 10 grabs cost 10 tokens and win back about {CLAW.prizeTokens}.
          </>
        ) : (
          <>
            {PRIZES.map((p) => (
              <span key={p.name}>
                <b>{p.name}</b> {p.tokens} tokens, {Math.round(p.chance * 100)}% chance.{' '}
              </span>
            ))}
            A grab costs 1 token. What is a grab worth on average?
          </>
        )}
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

'use client';
/** Tap & Pay, the controls: a panel under each gate to choose how strict it is, the clock, and what each shift made. */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { cls } from '@/ui/format';
import { onAction } from '@/engine/input';
import { isPaused } from '@/store/ui';
import { useFeedback } from './feedback';
import { GATES, ROOM, plan, type Mode, type ShiftPlan, type Tap } from '@/game/sims/tapPay';
import { RULE, TAP, carryOn, cycle, hkd, leaveTap, onwards, openUp, rule, tap } from './tapRun';
import { EdgeBadge } from './EdgeBadge';
import { Roll } from './SimFeedback';
import { SimGoal, SimHelp } from './SimTutorial';

const TERMS: Record<string, [string, string]> = {
  fee: ['Merchant fee', 'What the card company earns: a small slice of every payment, often 1 to 3%.'],
  charge: ['Chargeback', 'When a card turns out to be stolen, its owner gets the money back, and the payment company loses the whole amount, not only its fee.'],
  step: ['Step-up check', 'Asking for more proof, such as a PIN or an ID, only when a payment looks risky or large. Card companies skip it for small ones.'],
  false: ['False alarm', 'An honest payment that looks suspicious. Fraud is rare, so even a good alarm is wrong more often than it is right.'],
  loss: ['Expected loss', 'The chance of a fake times what it would take. Compare it with what the queue costs you.'],
  friction: ['Friction', 'Anything that slows a customer down. Too much of it and they give up, taking their business with them.'],
};
const TermCtx = createContext<(id: string | null) => void>(() => {});
function T({ id, children }: { id: string; children: ReactNode }) {
  const set = useContext(TermCtx);
  return (
    <button type="button" className="tp-term" onPointerEnter={() => set(id)} onFocus={() => set(id)} onClick={() => set(id)}>
      {children}
    </button>
  );
}

function Lane({ d, i }: { d: Tap; i: number }) {
  const g = d.gates[i];
  const info = GATES[g.id];
  const n = g.queue.length;
  const danger = g.queue.some((p) => p.flag) && g.mode === 0 && info.loss > (d.entry ? 500 : 1000);
  return (
    <div className={cls('tp-lane', `m${g.mode}`, danger && 'danger')} data-gate={g.id} data-hint={d.entry ? undefined : ''}>
      <p className="tp-name">
        <b>{info.name}</b>
        <span className="tp-queue" role="img" aria-label={`${n} waiting`}>
          {Array.from({ length: ROOM }, (_, k) => (
            <i key={k} className={cls(k < n && 'on', n >= ROOM - 1 && 'full', g.queue[k]?.flag && 'flag')} />
          ))}
        </span>
      </p>
      <p className="tp-odds">
        <span>
          Earn <b>{hkd(info.fee)}</b>
        </span>
        <span>
          Thief takes <b className={info.loss > 1000 ? 'bad' : undefined}>{hkd(info.loss)}</b>
        </span>
      </p>
      <div className="tp-rules" role="radiogroup" aria-label={`${info.name} gate`}>
        {(d.entry ? [0, 2] : [0, 1, 2]).map((m) => (
          <button key={m} type="button" role="radio" aria-checked={g.mode === m} className={cls(`r${m}`, g.mode === m && 'on')} onClick={() => rule(i, m as Mode)}>
            {RULE[m as Mode].name}
          </button>
        ))}
      </div>
    </div>
  );
}
function ReadyCard({ d, s }: { d: Tap; s: ShiftPlan }) {
  return (
    <div className="tp-card tp-ready">
      <h2>{s.name}</h2>
      <p>{s.note}</p>
      <p>Set your gates below, then open. You can change them at any time.</p>
      <div className="tp-do">
        <button type="button" className="go tp-open" onClick={openUp}>
          Open the gates {!d.entry && <kbd>Space</kbd>}
        </button>
      </div>
    </div>
  );
}
function DoneCard({ d, s }: { d: Tap; s: ShiftPlan }) {
  const o = s.out!;
  const looked = d.gates.reduce((a, g) => a + g.looked, 0);
  const real = d.gates.reduce((a, g) => a + g.real, 0);
  return (
    <div className="tp-card tp-done">
      <h2>{s.name}</h2>
      <ul>
        <li className="in">
          <span>{d.entry ? 'Earned from payments' : <T id="fee">Fees earned</T>}</span>
          <b>{hkd(o.fees, true)}</b>
        </li>
        <li className={o.stolen ? 'out' : undefined}>
          <span>{d.entry ? 'Taken by thieves' : <T id="charge">Lost to fake cards</T>}</span>
          <b>{hkd(-o.stolen)}</b>
        </li>
        <li className="sum">
          <span>Profit</span>
          <b>{hkd(o.profit)}</b>
        </li>
        <li>
          <span>{o.walked ? `Missed when ${o.walked === 1 ? '1 person' : `${o.walked} people`} gave up` : 'Nobody gave up waiting'}</span>
          <b>{hkd(o.missed)}</b>
        </li>
        {!d.entry && looked > 0 && (
          <li>
            <span>
              <T id="false">Alarms</T> checked that were real
            </span>
            <b>
              {real} of {looked}
            </b>
          </li>
        )}
        <li>
          <span>A careful player</span>
          <b>{hkd(Math.max(s.par, o.profit))}</b>
        </li>
      </ul>
      <div className="tp-do">
        <button type="button" className="go tp-on" onClick={onwards}>
          {d.i + 1 < d.shifts.length ? 'Next shift' : 'See how you did'}
        </button>
      </div>
    </div>
  );
}

export function TapHud() {
  const [, tick] = useState(0);
  const [term, setTerm] = useState<string | null>(null);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 120);
    const busy = () => isPaused() || !!useFeedback.getState().warning || !tap.run || !tap.ready;
    const off = onAction((a) => {
      if (!busy() && a === 'jump') carryOn();
    });
    const keys = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || busy()) return;
      const n = Number(e.key);
      if (n >= 1 && n <= tap.run!.gates.length) cycle(n - 1);
    };
    window.addEventListener('keydown', keys);
    return () => {
      clearInterval(id);
      off();
      window.removeEventListener('keydown', keys);
    };
  }, []);
  const d = tap.run;
  if (!d || !tap.ready || d.phase === 'over') return null;
  const s = plan(d);
  const def = term ? TERMS[term] : null;
  const say = performance.now() - tap.sayAt < 4500 ? tap.say : '';
  const left = Math.max(0, Math.ceil(d.rank.time - d.t));
  return (
    <TermCtx.Provider value={setTerm}>
      <div className="tp" onClick={() => tick((n) => n + 1)} onPointerLeave={() => setTerm(null)}>
        <div className="tp-top">
          <b>
            Shift {d.i + 1} of {d.shifts.length}
          </b>
          <span className="tp-money">
            Profit <Roll purse className={d.profit < 0 ? 'bad' : 'good'} value={d.profit} show={(v) => hkd(v)} />
          </span>
          {d.phase === 'open' && <span className="tp-clock">{left > 0 ? <b className={left <= 8 ? 'bad' : undefined}>{left}s</b> : 'Last ones'}</span>}
          <EdgeBadge edges={d.edges} />
          <SimHelp id={TAP} terms={TERMS} />
          <button type="button" onClick={leaveTap}>
            Leave
          </button>
          <SimGoal id={TAP} />
        </div>
        {say && d.phase === 'open' && (
          <p className={cls('tp-say', tap.bad && 'bad')} role="status">
            {say}
          </p>
        )}
        {d.phase !== 'done' && (
          <div className={cls('tp-lanes', `n${d.gates.length}`)}>
            {d.gates.map((g, i) => (
              <Lane key={g.id} d={d} i={i} />
            ))}
          </div>
        )}
        {d.phase === 'ready' && <ReadyCard d={d} s={s} />}
        {d.phase === 'done' && <DoneCard d={d} s={s} />}
        {def && (
          <p className="tp-def">
            <b>{def[0]}.</b> {def[1]}
          </p>
        )}
      </div>
    </TermCtx.Provider>
  );
}

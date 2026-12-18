'use client';
/**
 * Ship It (Tech Campus): run a startup for twelve months. Pick what to build, size the team,
 * launch, squash bugs and decide which investors to take. Model: src/game/sims/shipIt.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { activeUnlocks } from './career';
import { ANGEL, cleanOffer, FEATURES, HIRE_COST, MONTHS, MONTH_SECONDS, SALARY, TOUGH, burn, companyValue, decideBug, decideFunding, finished, growth, hire, letGo, lossCause, monthlyRevenue, newShip, runway, setFocus, shipScore, squash, takeaway, tick, yourStake, type Offer, type ShipState } from '@/game/sims/shipIt';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

export default function ShipIt(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Startup key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const usd = (v: number) => `${v < 0 ? '-' : ''}$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;

function Startup({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<ShipState>(newShip({ winter: activeUnlocks('ship-it').length > 0 }));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>({ text: `You and a co-founder have ${usd(250_000)} to build an app. Every engineer costs ${usd(SALARY)} a month: watch the runway. Build the core app to launch, then squash bugs as they appear.`, tone: 'info' });
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const score = shipScore(v);
    onEnd({
      score,
      won: score >= 45,
      icon: score >= 70 ? '🏆' : score >= 45 ? '🚀' : '💸',
      title: v.bust ? `Out of money in month ${v.month}` : `${v.users.toLocaleString('en-US')} users, your stake ${usd(yourStake(v))}`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      extra: (
        <div className="sd-bill">
          <span>Company value</span>
          <b>{usd(companyValue(v))}</b>
          <span>You own</span>
          <b>{v.own}%</b>
          {v.investors.map((o) => (
            <span key={o.id} style={{ display: 'contents' }}>
              <span>{o.label}</span>
              <b className={o.pref > 1 ? 'bad' : undefined}>{o.pref > 1 ? `${o.pref}x preference` : 'taken'}</b>
            </span>
          ))}
          <span>Bugs squashed / missed</span>
          <b className={v.missedBugs > 5 ? 'bad' : undefined}>
            {v.squashed} / {v.missedBugs}
          </b>
        </div>
      ),
      summary: v.bust ? 'The startup ran out of runway.' : `Built a startup worth ${usd(companyValue(v))}.`,
    });
  };

  useGameClock((dt) => {
    const v = s.current;
    if (over.current) return;
    const bugs = v.bugs.length;
    const ev = tick(v, dt, rng);
    for (const e of ev) {
      if (e.kind === 'shipped') (playSfx('cash'), setNote({ text: e.f === 'core' ? `Launched! ${v.users.toLocaleString('en-US')} people signed up on day one.` : `${FEATURES.find((f) => f.id === e.f)!.name} shipped!`, tone: 'good' }));
      else if (e.kind === 'bugfound') (playSfx('wrong'), setNote({ text: 'The day before launch, testers find a critical bug: the app sometimes deletes messages. Launch anyway, or delay a month to fix it?', tone: 'bad' }));
      else if (e.kind === 'competitor') (playSfx('wrong'), setNote({ text: `A competitor shipped group chat first. ${e.lost.toLocaleString('en-US')} of your users switched to them.`, tone: 'bad' }));
      else if (e.kind === 'angel') (playSfx('pop'), setNote({ text: `An angel investor likes what you're building and offers ${ANGEL.label}.`, tone: 'info' }));
      else if (e.kind === 'series') (playSfx('pop'), setNote({ text: v.winter ? 'Funding winter: money is scarce and investors are paying less. Two firms still want in, one with a catch.' : 'Two venture firms want to invest. One offers a bigger cheque, with a catch.', tone: 'info' }));
      else if (e.kind === 'bust') playSfx('wrong');
      else if (e.kind === 'month' && runway(v) < 3) setNote({ text: `Runway warning: only ${runway(v).toFixed(1)} months of cash left at this burn.`, tone: 'bad' });
    }
    if (finished(v)) return finishRun();
    if (ev.length || v.bugs.length !== bugs || Math.floor((v.t - dt) * 4) !== Math.floor(v.t * 4)) refresh();
  }, true);

  const fund = (o: Offer | null) => {
    decideFunding(s.current, o);
    playSfx(o ? 'cash' : 'click');
    setNote(o ? { text: `Deal done: ${usd(o.cash)} in the bank. You now own ${s.current.own}% of the company.`, tone: 'good' } : { text: 'You turn the offer down and keep your share.', tone: 'info' });
    refresh();
  };
  const bugCall = (ship: boolean) => {
    decideBug(s.current, ship);
    playSfx(ship ? 'wrong' : 'click');
    setNote(ship ? { text: `Launched with the bug. Angry reviews: you got ${s.current.users.toLocaleString('en-US')} sign-ups instead of 2,000.`, tone: 'bad' } : { text: 'Delayed a month to fix it. The launch will be solid.', tone: 'info' });
    refresh();
  };
  const team = (up: boolean) => {
    const ok = up ? hire(s.current) : letGo(s.current);
    playSfx(ok ? 'click' : 'wrong');
    refresh();
  };
  const hit = (id: number) => {
    if (squash(s.current, id)) playSfx('pop');
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const v = s.current;
      const k = e.key.toLowerCase();
      if (v.pending === 'bug' && (k === '1' || k === '2')) bugCall(k === '1');
      else if (v.pending === 'angel' && (k === '1' || k === '2')) fund(k === '1' ? ANGEL : null);
      else if (v.pending === 'series' && ['1', '2', '3'].includes(k)) fund(k === '1' ? TOUGH : k === '2' ? cleanOffer(v) : null);
      else if (!v.pending && /^[1-6]$/.test(k)) (setFocus(v, FEATURES[Number(k) - 1].id), refresh());
      else if (!v.pending && k === 'h') team(true);
      else if (!v.pending && k === 'l') team(false);
      else if (!v.pending && k === ' ' && v.bugs[0]) hit(v.bugs[0].id);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  const v = s.current;
  const rw = runway(v);
  const rev = monthlyRevenue(v);
  const meters: MeterSpec[] = [
    { label: 'Cash', icon: '💰', value: v.cash, fill: Math.max(0, Math.min(1, v.cash / 1_000_000)), text: usd(v.cash), tone: v.cash < burn(v) * 2 ? 'bad' : undefined },
    { label: 'Runway', icon: '🚀', value: rw, fill: Math.min(1, rw / 12), text: rw >= 99 ? 'Profitable!' : `${rw.toFixed(1)} months`, tone: rw < 3 ? 'bad' : rw >= 99 ? 'good' : undefined },
    { label: 'Users', icon: '📱', value: v.users, fill: Math.min(1, v.users / 20000), text: `${v.users.toLocaleString('en-US')} · ${usd(rev)}/mo`, tone: v.launched ? 'good' : undefined },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={(v.month - 1 + v.t / MONTH_SECONDS) / MONTHS} label={`Month ${v.month} of ${MONTHS} · burn ${usd(burn(v))}/mo · you own ${v.own}%`} />
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
      {v.pending === 'bug' && (
        <div className="bk-app cc-offer">
          <b>Critical bug before launch</b>
          <div className="lf-choices">
            <button type="button" className="lf-choice right" onClick={() => bugCall(true)}>
              Launch anyway (1)
            </button>
            <button type="button" className="lf-choice left" onClick={() => bugCall(false)}>
              Delay a month and fix it (2)
            </button>
          </div>
        </div>
      )}
      {v.pending === 'angel' && (
        <div className="bk-app cc-offer">
          <b>Angel investor: {ANGEL.label}</b>
          <span className="small">You'd own {Math.round(v.own * 0.85 * 10) / 10}% afterwards. Runway now: {rw >= 99 ? 'profitable' : `${rw.toFixed(1)} months`}.</span>
          <div className="lf-choices">
            <button type="button" className="lf-choice left" onClick={() => fund(ANGEL)}>
              Take it (1)
            </button>
            <button type="button" className="lf-choice right" onClick={() => fund(null)}>
              No thanks (2)
            </button>
          </div>
        </div>
      )}
      {v.pending === 'series' && (
        <div className="bk-app cc-offer">
          <b>Series A: pick one, or neither</b>
          <span className="small">A 2x liquidation preference means that if the company is sold, those investors get twice their money back before anyone else gets a cent.</span>
          <div className="lf-choices">
            <button type="button" className="lf-choice right" onClick={() => fund(TOUGH)}>
              {TOUGH.label} (1)
            </button>
            <button type="button" className="lf-choice left" onClick={() => fund(cleanOffer(v))}>
              {cleanOffer(v).label} (2)
            </button>
            <button type="button" className="lf-choice right" onClick={() => fund(null)}>
              Neither (3)
            </button>
          </div>
        </div>
      )}
      <div className="si-desk">
        <div className="si-col">
          <b className="small">Build next (1 to 6)</b>
          {FEATURES.map((f, i) => {
            const shipped = v.shipped.includes(f.id);
            return (
              <button key={f.id} type="button" className={cls('si-feature', v.focus === f.id && !shipped && 'on', shipped && 'shipped')} onClick={() => (setFocus(v, f.id), refresh())} disabled={shipped}>
                <span className="dd-row">
                  <b>
                    <span aria-hidden="true">{f.icon}</span> {f.name} ({i + 1})
                  </b>
                  <span className="tiny">{shipped ? 'shipped' : `${Math.floor(v.progress[f.id])}/${f.size}`}</span>
                </span>
                <span className="si-bar">
                  <span style={{ width: `${(v.progress[f.id] / f.size) * 100}%` }} />
                </span>
                <span className="tiny muted">{f.what}</span>
              </button>
            );
          })}
        </div>
        <div className="si-col">
          <b className="small">Team</b>
          <span className="small">
            {v.engineers} engineer{v.engineers > 1 ? 's' : ''} · {usd(v.engineers * SALARY)} a month
          </span>
          <div className="lf-choices">
            <button type="button" className="btn small" onClick={() => team(true)} disabled={!!v.pending}>
              Hire (H): {usd(HIRE_COST)} to recruit
            </button>
            <button type="button" className="btn small" onClick={() => team(false)} disabled={!!v.pending || v.engineers <= 1}>
              Let one go (L)
            </button>
          </div>
          <span className="tiny muted">More engineers build faster but burn cash faster. Growth now: {v.launched ? `${Math.round(growth(v) * 100)}% a month` : 'not launched'}.</span>
          <b className="small">{v.launched ? 'Live app: squash the bugs! (Space)' : 'App not launched yet'}</b>
          <div className="si-app">
            {v.bugs.map((b) => (
              <button key={b.id} type="button" className={cls('si-bug', b.age > 2 && 'late')} style={{ left: `${b.x}%` }} onClick={() => hit(b.id)} aria-label="Squash bug">
                <span aria-hidden="true">🐞</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

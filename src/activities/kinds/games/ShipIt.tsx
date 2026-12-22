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
import { AD_SPEND, ANGEL, ARR_MULTIPLE, BUG_HIT, advertise, cleanOffer, featuresFor, FEATURES, HIRE_COST, MONTH_SECONDS, payback, SALARY, TOUGH, burn, companyValue, decideBug, decideFunding, finished, growth, hire, letGo, lossCause, monthlyRevenue, newShip, runway, setFocus, shipScore, squash, takeaway, tick, yourStake, type Offer, type ShipState } from '@/game/sims/shipIt';
import { Debrief, Light, Meters, Progress, call, flash, guard, isEntry, useNow, useGameClock, useRuns, News, type Note, type MeterSpec } from './kit';

export default function ShipIt(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Startup key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const usd = (v: number) => `${v < 0 ? '-' : ''}$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;

function Startup({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const easy = isEntry();
  const s = useRef<ShipState>(newShip({ level: easy ? 'entry' : 'advanced', winter: activeUnlocks('ship-it').length > 0 }));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<Note | null>({ text: easy ? `You have ${usd(250_000)} to build an app. Your team is paid every month, so do not run out of money. Finish the core app first.` : `You and a co-founder have ${usd(250_000)} to build an app. Every engineer costs ${usd(SALARY)} a month: watch the runway. Build the core app to launch, then squash bugs as they appear.`, tone: 'info' });
  const over = useRef(false);
  /** What losing or winning users is worth to you: a year of what they pay, times the multiple, times your share. */
  const worth = (users: number) => ((users * (s.current.shipped.includes('pay') ? 3 : 0.5) * 12 * ARR_MULTIPLE * s.current.own) / 100);
  const swing = (label: string, go: () => void) => {
    const a = yourStake(s.current);
    go();
    call(label, yourStake(s.current) - a);
  };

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
          {v.adSpent > 0 && (
            <>
              <span>Adverts</span>
              <b>
                {usd(v.adSpent)} for {v.adUsers.toLocaleString('en-US')} users
              </b>
            </>
          )}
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
      if (e.kind === 'shipped') {
        playSfx('cash');
        if (e.f === 'pay') call('Building payments', worth(v.users) * (5 / 6));
        setNote(e.f === 'core' ? { stamp: 'Launched', text: `${v.users.toLocaleString('en-US')} people signed up on day one.`, tone: 'good' } : { stamp: 'Shipped', text: `${FEATURES.find((f) => f.id === e.f)!.name}: ${FEATURES.find((f) => f.id === e.f)!.what}`, tone: 'good' });
      }
      else if (e.kind === 'bugfound') (playSfx('wrong'), setNote({ stamp: 'Bug found', text: 'The day before launch, testers find a critical bug: the app sometimes deletes messages. Launch anyway, or delay a month to fix it?', tone: 'bad' }));
      else if (e.kind === 'competitor') (playSfx('alarm'), call('The competitor', -worth(e.lost)), setNote({ stamp: 'Beaten to it', text: `A competitor shipped group chat first. ${e.lost.toLocaleString('en-US')} of your users switched to them.`, tone: 'bad' }));
      else if (e.kind === 'angel') (playSfx('pop'), setNote({ text: `An angel investor likes what you're building and offers ${ANGEL.label}.`, tone: 'info' }));
      else if (e.kind === 'series') (playSfx('pop'), setNote({ text: easy ? `An investor wants to put money in. You get cash, and they own part of the company.${v.winter ? ' Money is scarce this year, so they ask for more.' : ''}` : v.winter ? 'Funding winter: money is scarce and investors are paying less. Two firms still want in, one with a catch.' : 'Two venture firms want to invest. One offers a bigger cheque, with a catch.', tone: 'info' }));
      else if (e.kind === 'bust') playSfx('alarm');
      else if (e.kind === 'bugmissed') {
        playSfx('wrong');
        call('Bugs you missed', -worth((v.users * BUG_HIT) / (1 - BUG_HIT)));
        if (easy) setNote({ stamp: 'Bug got away', text: 'Some users gave up and left. Tap each bug before it bites.', tone: 'bad' });
      }
      else if (e.kind === 'month') flash(monthlyRevenue(v) - burn(v), 'This month', true);
      if (e.kind === 'month' && !v.pending && runway(v) < 3) setNote({ stamp: 'Low runway', text: `Look out: only ${runway(v).toFixed(1)} months of cash left at this burn.`, tone: 'bad' });
    }
    if (finished(v)) return finishRun();
    if (ev.length || v.bugs.length !== bugs || Math.floor((v.t - dt) * 4) !== Math.floor(v.t * 4)) refresh();
  }, true);

  const fund = (o: Offer | null) => {
    guard(!o && runway(s.current) < 7 && { title: 'You may run out of money', text: `You have ${runway(s.current).toFixed(1)} months of cash left. A smaller share of a living company beats all of one that closed.` }, () => deal(o));
  };
  const deal = (o: Offer | null) => {
    const had = s.current.own;
    const a = yourStake(s.current);
    decideFunding(s.current, o);
    playSfx('click');
    if (o) {
      flash(o.cash, 'Investment');
      // The cash is theirs; what you gave up is the slice of everything already built
      call(o.pref > 1 ? 'The 2x preference deal' : 'Shares given to investors', Math.min(yourStake(s.current) - a, -((companyValue(s.current) - o.cash) * (had - s.current.own)) / 100));
    }
    setNote(o ? { stamp: o.pref > 1 ? 'Costly terms' : 'Funded', text: o.pref > 1 ? 'Big money, but they get twice it back before you see a cent.' : 'The cash buys time to build. The investor now owns a slice.', tone: o.pref > 1 ? 'bad' : 'good', rows: [{ label: 'You own', from: `${had}%`, to: `${s.current.own}%`, tone: 'bad' }] } : { text: 'You turn the offer down and keep your share.', tone: 'info' });
    refresh();
  };
  const bugCall = (ship: boolean) => guard(ship && { title: 'The app deletes messages', text: 'Angry people tell their friends. Waiting a month costs one month of pay, but every user gets an app that works.' }, () => launchCall(ship));
  const launchCall = (ship: boolean) => {
    if (ship) call('Launching with a bug', -worth(800));
    decideBug(s.current, ship);
    playSfx(ship ? 'wrong' : 'click');
    setNote(ship ? { stamp: 'Bad reviews', text: `You launched with the bug and got ${s.current.users.toLocaleString('en-US')} sign-ups instead of 2,000.${easy ? '' : ' The messy code will keep breeding bugs, too.'}`, tone: 'bad' } : { stamp: 'Good call', text: 'Delayed a month to fix it. The launch will be solid.', tone: 'info' });
    refresh();
  };
  const ads = () => {
    const was = s.current.adCost;
    let won = 0;
    swing('Adverts', () => (won = advertise(s.current)));
    if (!won) return playSfx('wrong');
    flash(-AD_SPEND, 'Adverts', true);
    const early = !s.current.shipped.includes('chat');
    setNote({ stamp: early ? 'Leaky bucket' : 'Users bought', text: early ? `Only ${won} users stayed. Without group chat there is little to keep them.` : `${won} new users. The easiest people to win come first, so the next ones cost more.`, tone: early ? 'bad' : 'info', rows: [{ label: 'Cost per user', from: usd(was), to: usd(s.current.adCost), tone: 'bad' }] });
    refresh();
  };
  const team = (up: boolean) => {
    const v = s.current;
    const left = v.cash / Math.max(1, burn(v) + SALARY - monthlyRevenue(v));
    guard(
      up
        ? left < 5 && { title: 'Can you afford them?', text: `With one more person your money lasts about ${left.toFixed(1)} months.` }
        : v.engineers <= 2 && { title: 'Your team is already small', text: 'With fewer people, everything takes longer to build.' },
      () => crew(up),
    );
  };
  const crew = (up: boolean) => {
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
      else if (v.pending === 'series' && easy && (k === '1' || k === '2')) fund(k === '1' ? cleanOffer(v) : null);
      else if (v.pending === 'series' && !easy && ['1', '2', '3'].includes(k)) fund(k === '1' ? TOUGH : k === '2' ? cleanOffer(v) : null);
      else if (!v.pending && /^[1-6]$/.test(k) && list[Number(k) - 1]) (setFocus(v, list[Number(k) - 1].id), refresh());
      else if (!v.pending && k === 'h') team(true);
      else if (!v.pending && k === 'm' && !easy) ads();
      else if (!v.pending && k === 'l') team(false);
      else if (!v.pending && k === ' ' && v.bugs[0]) hit(v.bugs[0].id);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  useNow(() => {
    const c = s.current;
    if (c.pending === 'bug') return 'Delay a month and fix it. A broken launch loses four in ten users.';
    if (c.pending) return runway(c) > 12 ? 'You have plenty of cash, so you could keep your whole share. Taking the money lets you build faster.' : 'Take the money. You need it to keep paying your team.';
    if (c.bugs.length) return 'Tap the bug before it scares users away.';
    if (runway(c) < 3) return 'Your money is running out. Let someone go, or finish Payments so users start to pay.';
    if (!c.launched) return 'Finish the core app. Nobody can use it until you launch.';
    if (!c.shipped.includes('chat')) return 'Build Group chat. Users invite their friends, so you grow faster.';
    if (!c.shipped.includes('pay')) return 'Build Payments. Each user brings in six times as much.';
    return c.engineers < 4 && runway(c) > 6 ? 'You can afford one more engineer.' : 'You are on track. Keep squashing bugs.';
  });

  const v = s.current;
  const list = featuresFor(v), MONTHS = v.months;
  const rw = runway(v);
  const rev = monthlyRevenue(v);
  const meters: MeterSpec[] = [
    { label: 'Cash', icon: '💰', value: v.cash, fill: Math.max(0, Math.min(1, v.cash / 1_000_000)), text: usd(v.cash), purse: true, tone: v.cash < burn(v) * 2 ? 'bad' : undefined },
    { label: 'Runway', icon: '🚀', value: rw, fill: Math.min(1, rw / 12), text: rw >= 99 ? 'Profitable!' : `${rw.toFixed(1)} months`, tone: rw < 3 ? 'bad' : rw >= 99 ? 'good' : undefined },
    { label: 'Users', icon: '📱', value: v.users, fill: Math.min(1, v.users / 20000), text: `${v.users.toLocaleString('en-US')} · ${usd(rev)}/mo`, tone: v.launched ? 'good' : undefined },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={(v.month - 1 + v.t / MONTH_SECONDS) / MONTHS} label={`Month ${v.month} of ${MONTHS} · burn ${usd(burn(v))}/mo · you own ${v.own}%`} />
      <News note={note} />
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
          <b>{easy ? 'An investor wants to buy part of your company' : 'Series A: pick one, or neither'}</b>
          <span className="small">{easy ? `You own ${v.own}% now. More cash means more time to build, but you keep a smaller share.` : 'A 2x liquidation preference means that if the company is sold, those investors get twice their money back before anyone else gets a cent.'}</span>
          <div className="lf-choices">
            {!easy && (
              <button type="button" className="lf-choice right" onClick={() => fund(TOUGH)}>
                {TOUGH.label} (1)
              </button>
            )}
            <button type="button" className="lf-choice left" onClick={() => fund(cleanOffer(v))}>
              {easy ? cleanOffer(v).label.split(',').slice(0, 2).join(',') : cleanOffer(v).label} ({easy ? 1 : 2})
            </button>
            <button type="button" className="lf-choice right" onClick={() => fund(null)}>
              {easy ? 'No thanks (2)' : 'Neither (3)'}
            </button>
          </div>
        </div>
      )}
      <div className="si-desk">
        <div className="si-col">
          <b className="small">Build next (1 to {list.length})</b>
          <div className="si-list">
          {list.map((f, i) => {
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
          {easy && <Light tone={rw < 3 ? 'bad' : rw < 6 ? 'warn' : 'good'} text={rw >= 99 ? 'Making money' : `Money for ${rw.toFixed(0)} months`} />}
          {!easy && v.launched && (
            <button type="button" className="btn small" onClick={ads} disabled={!!v.pending || v.cash < AD_SPEND}>
              Adverts (M): {usd(AD_SPEND)} at {usd(v.adCost)} a user, {payback(v).toFixed(0)} month payback
            </button>
          )}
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

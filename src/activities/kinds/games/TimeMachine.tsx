'use client';
/**
 * Market Time Machine (Market History Tower): set a mix, press Go, and ride from 1928 to 2024 a
 * year every second or so. At each real panic the tower shakes and the front page asks: hold or
 * sell? Model: src/game/sims/timeMachine.ts.
 */
import { useEffect, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { END_YEAR, PANICS, START_MONEY, decide, pageCount, taxOn, done, floorOf, frontPages, getBackIn, liveYear, lossCause, machineScore, newMachine, panicFor, realValue, setMix, takeaway, yearReturns, type MachineState, type Mix, type Panic } from '@/game/sims/timeMachine';
import { Debrief, Meters, News, Progress, call, flash, guard, isEntry, useGameClock, useNow, useRuns, type MeterSpec, type Note } from './kit';

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;

export default function TimeMachine(props: KindProps) {
  const { run, ended, finish, again, done: close } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={close} starsDef={props.def} /> : <Tower key={run} onEnd={finish} />}</div>;
}

function MixControls({ mix, onChange }: { mix: Mix; onChange: (m: Mix) => void }) {
  const st = Math.round(mix.stocks * 100);
  const bondsOfRest = mix.stocks >= 0.999 ? 100 : Math.round((mix.bonds / (mix.bonds + mix.cash || 1)) * 100);
  const set = (stocks: number, bor: number) => onChange({ stocks: stocks / 100, bonds: ((100 - stocks) / 100) * (bor / 100), cash: ((100 - stocks) / 100) * (1 - bor / 100) });
  return (
    <div className="col" style={{ gap: 6 }}>
      <label className="bk-rate">
        <span className="row between small">
          <b>Stocks</b>
          <b>{st}%</b>
        </span>
        <input type="range" min={0} max={100} step={10} value={st} onChange={(e) => set(Number(e.target.value), bondsOfRest)} />
      </label>
      <label className="bk-rate">
        <span className="row between small">
          <b>The rest: bonds {bondsOfRest}% / cash {100 - bondsOfRest}%</b>
        </span>
        <input type="range" min={0} max={100} step={10} value={bondsOfRest} disabled={st === 100} onChange={(e) => set(st, Number(e.target.value))} />
      </label>
    </div>
  );
}

const EASY_MIXES: [string, string, Mix][] = [
  ['Mostly stocks', 'Grows the most, with scary drops', { stocks: 0.9, bonds: 0.1, cash: 0 }],
  ['Half and half', 'Grows less, drops less', { stocks: 0.5, bonds: 0.5, cash: 0 }],
  ['Mostly cash', 'No scares, but prices rise faster than it does', { stocks: 0.1, bonds: 0.2, cash: 0.7 }],
];
function EasyMix({ mix, onChange }: { mix: Mix; onChange: (m: Mix) => void }) {
  return (
    <div className="rt-pick three">
      {EASY_MIXES.map(([name, blurb, m]) => (
        <button key={name} type="button" className={cls('rt-option', Math.abs(mix.stocks - m.stocks) < 0.01 && 'on')} onClick={() => (playSfx('click'), onChange(m))}>
          <b>{name}</b>
          <span className="small">{blurb}</span>
        </button>
      ))}
    </div>
  );
}
/** Advanced: changing the mix sells stocks, and selling is taxed, so you see the bill before you confirm. */
function TaxedMix({ s, onApply }: { s: MachineState; onApply: (m: Mix) => void }) {
  const [draft, setDraft] = useState(s.mix);
  const changed = Math.abs(draft.stocks - s.mix.stocks) + Math.abs(draft.bonds - s.mix.bonds) > 0.005;
  const tax = taxOn(s, Math.max(0, s.mix.stocks - draft.stocks));
  return (
    <>
      <MixControls mix={draft} onChange={setDraft} />
      <button type="button" className={cls('btn', changed && 'gold')} disabled={!changed} onClick={() => onApply(draft)}>
        {tax > 0.5 ? `Change the mix (${usd(tax)} tax)` : 'Change the mix'}
      </button>
    </>
  );
}

function Tower({ onEnd }: { onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const s = useRef<MachineState>(null as unknown as MachineState);
  const easy = isEntry();
  const YEAR_SECONDS = easy ? 1.2 : 0.8;
  if (!s.current) s.current = newMachine(easy ? EASY_MIXES[1][2] : { stocks: 0.6, bonds: 0.3, cash: 0.1 }, { easy, taxed: !easy });
  const START_YEAR = s.current.start;
  const FLOORS = pageCount(s.current);
  const panics = PANICS.filter((p) => p.year >= START_YEAR);
  /** Decisions still playing out: worth weighing up years later. */
  const watching = useRef<{ year: number; value: number; hold: boolean; stocks: number; ghost: number }[]>([]);
  const weigh = (all = false) => {
    const v = s.current;
    watching.current = watching.current.filter((w) => {
      // Holding pays off slowly, so it gets ten years to prove itself; a sale is judged on the rebound it missed
      if (!all && v.year - w.year < (w.hold ? 10 : 3)) return true;
      if (w.hold) call(`Holding on in ${w.year}`, v.value - w.value);
      // What the stocks you sold would have done without you
      else call(`Selling in ${w.year}`, v.value - w.value - w.value * w.stocks * (v.ghost / w.ghost - 1));
      return false;
    });
  };
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [going, setGoing] = useState(false);
  const [panic, setPanic] = useState<Panic | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const [shake, setShake] = useState(false);
  const t = useRef(0);
  const asked = useRef(new Set<number>());
  const reveal = useRef<Panic | null>(null);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    weigh(true);
    const v = s.current;
    const pages = frontPages(v);
    onEnd({
      score: machineScore(v),
      won: machineScore(v) >= 45,
      icon: pages.length === FLOORS ? '🏆' : machineScore(v) >= 45 ? '🗼' : '📉',
      title: `Top floor! Your $1,000 from ${START_YEAR} is now ${usd(v.value)}`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      stats: { towerFloor: 11 },
      summary: `${usd(v.value)} by ${END_YEAR}, ${pages.length} of ${FLOORS} front pages.`,
      extra: (
        <div className="tm-pages" aria-label="Front pages earned">
          {Array.from({ length: FLOORS }, (_, i) => 2020 - (FLOORS - 1 - i) * 10).map((d) => (
            <span key={d} className={cls('tm-page', pages.includes(d) && 'got')}>
              {d}s
            </span>
          ))}
        </div>
      ),
    });
  };

  useGameClock((dt) => {
    const v = s.current;
    if (!going || panic || over.current) return;
    // Ask before the year's return lands
    const p = panicFor(v.year);
    if (p && !asked.current.has(p.year)) {
      asked.current.add(p.year);
      setPanic(p);
      setShake(true);
      playSfx('alarm');
      return;
    }
    t.current += dt;
    if (t.current >= YEAR_SECONDS) {
      t.current = 0;
      const before = v.value;
      const floor = floorOf(v.year);
      liveYear(v);
      weigh();
      const r = yearReturns(v.year - 1);
      setShake(r.stocks < -0.1);
      if (reveal.current) {
        const diff = v.value - before;
        flash(diff, `Your ${reveal.current.year}`);
        setNote({ stamp: 'What happened next', text: reveal.current.after, tone: 'info', rows: [{ label: 'Your money', from: usd(before), to: usd(v.value), tone: diff >= 0 ? 'good' : 'bad' }] });
        reveal.current = null;
      } else if (floorOf(v.year) !== floor && v.year <= END_YEAR) {
        setNote({ stamp: 'Next floor', text: `The ${Math.floor(v.year / 10) * 10}s. You have ${usd(v.value)}. ${v.inCash ? 'You are still in cash: get back in to grow again.' : 'Change your mix if you like.'}`, tone: 'info' });
        playSfx('pop');
      }
      if (v.value < before * 0.85) playSfx('wrong');
      if (done(v)) return finishRun();
    }
    refresh();
  }, going && !panic);

  const answer = (hold: boolean) => guard(!hold && { title: 'Everyone is scared. That is the trap', text: 'Selling now locks in the drop. Every crash in this tower was followed by a recovery, and most people who sold missed it.' }, () => settle(hold));
  const settle = (hold: boolean) => {
    const v = s.current;
    if (!panic) return;
    const was = v.taxPaid;
    if (!v.inCash) watching.current.push({ year: v.year, value: v.value, hold, stocks: v.mix.stocks, ghost: v.ghost });
    decide(v, hold);
    const tax = v.taxPaid - was;
    if (tax > 0.5) (flash(-tax, 'Capital gains tax'), call('Capital gains tax', -tax));
    reveal.current = panic;
    setPanic(null);
    setShake(false);
    playSfx(hold ? 'coin' : 'cash');
    setNote(hold ? { stamp: 'Held on', text: 'You did not sell. You still own everything you owned before, ready for the recovery.', tone: 'good' } : { stamp: 'Sold', text: `Everything is in cash.${tax > 0.5 ? ` The tax on your gains was ${usd(tax)}.` : ''} Press "Get back in" soon: recoveries start while the news is still bad.`, tone: 'bad' });
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (panic) {
        if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'h') answer(true);
        else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 's') answer(false);
        else return;
      } else if (e.key.toLowerCase() === 'b' && s.current.inCash) back();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  const back = () => {
    const v = s.current;
    getBackIn(v);
    playSfx('coin');
    setNote({ stamp: 'Back in', text: `You were out of the market for ${v.year - v.sold[v.sold.length - 1].year} year${v.year - v.sold[v.sold.length - 1].year === 1 ? '' : 's'}.`, tone: 'good' });
    refresh();
  };
  useNow(() => {
    const c = s.current;
    if (panic) return 'Hold on. Selling in a crash locks in the loss, and stocks came back after every one of these.';
    if (!going) return 'Pick "Mostly stocks". You have over 50 years, so there is plenty of time to recover from a crash. Then press Go.';
    if (c.inCash) return 'Press "Get back in" now. Money in cash grows slower than prices do.';
    return c.mix.stocks < 0.8 ? 'You have decades left, so more in stocks usually ends up higher. Switch to "Mostly stocks" if you can live with the drops.' : 'Nothing to do. Staying invested is the hard part, and you are doing it.';
  });

  const v = s.current;
  const floor = floorOf(Math.min(v.year, END_YEAR));
  const meters: MeterSpec[] = [
    { label: 'Your money', icon: '💰', value: v.value, fill: Math.log10(Math.max(1, v.value)) / 7, text: usd(v.value), purse: true },
    { label: `In ${START_YEAR} dollars`, icon: '🛒', value: realValue(v), fill: Math.log10(Math.max(1, realValue(v))) / 6, text: usd(realValue(v)) },
    { label: 'All stocks, never sold', icon: '🐢', value: v.ghost, fill: Math.log10(v.ghost) / 7, text: usd(v.ghost) },
    { label: 'Year', icon: '📅', value: v.year, fill: (v.year - START_YEAR) / (END_YEAR - START_YEAR + 1), text: `${Math.min(v.year, END_YEAR)}` },
  ];
  return (
    <>
      {going && <Meters items={meters} />}
      {going && <Progress value={(v.year - START_YEAR + t.current / YEAR_SECONDS) / (END_YEAR - START_YEAR + 1)} label={`Floor ${floor - 11 + FLOORS} of ${FLOORS} · ${Math.floor(Math.min(v.year, END_YEAR) / 10) * 10}s`} />}
      <News note={note} />
      <div className="tm-wrap">
        <div className={cls('tm-tower', shake && 'shake')} aria-hidden="true">
          {Array.from({ length: FLOORS }, (_, i) => 11 - i).map((f) => (
            <span key={f} className={cls('tm-floor', f === floor && going && 'here', f < floor && 'past')}>
              {1910 + f * 10}s{f === floor && going ? <i className="tm-car" /> : null}
            </span>
          ))}
        </div>
        <div className="col" style={{ gap: 8 }}>
          {panic ? (
            <div className="tm-paper" role="alertdialog">
              <span className="tm-mast">THE FIN CITY LEDGER · {panic.year}</span>
              <b className="tm-head">{panic.headline}</b>
              <span className="small">Your money: {usd(v.value)} ({Math.round(v.mix.stocks * 100)}% in stocks). Everyone around you is selling.</span>
              <div className="lf-choices">
                <button type="button" className="lf-choice right" onClick={() => answer(true)}>
                  Hold on
                </button>
                <button type="button" className="lf-choice left" onClick={() => answer(false)}>
                  Sell everything
                </button>
              </div>
            </div>
          ) : !going ? (
            <div className="bk-app">
              <b className="gk-db-title">It's {START_YEAR}. You have {usd(START_MONEY)}. Set your mix and ride to {END_YEAR}.</b>
              <span className="small">Stocks have grown the most but crash the hardest. Bonds are steadier. Cash is safe from crashes but not from rising prices. {panics.length} real panics are on the way.{!easy && ' Selling at a profit costs 15% capital gains tax.'}</span>
              {easy ? <EasyMix mix={v.mix} onChange={(m) => (setMix(v, m), refresh())} /> : <MixControls mix={v.mix} onChange={(m) => (setMix(v, m), refresh())} />}
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn gold big" onClick={() => (playSfx('coin'), setGoing(true))}>
                  Go!
                </button>
              </div>
            </div>
          ) : (
            <div className="bk-app">
              {v.inCash ? (
                <>
                  <b>You're sitting in cash ({v.outYears} year{v.outYears === 1 ? '' : 's'} out of the market).</b>
                  <button type="button" className="btn gold" onClick={back}>
                    Get back in (B)
                  </button>
                </>
              ) : (
                <>
                  <b className="small">Your mix (change it any time)</b>
                  {easy ? (
                    <EasyMix mix={v.mix} onChange={(m) => (setMix(v, m), refresh())} />
                  ) : (
                    <TaxedMix
                      key={v.mix.stocks}
                      s={v}
                      onApply={(m) => {
                        const was = v.taxPaid;
                        setMix(v, m);
                        const tax = v.taxPaid - was;
                        if (tax > 0.5) (flash(-tax, 'Capital gains tax', true), call('Capital gains tax', -tax));
                        setNote({ stamp: 'New mix', text: tax > 0.5 ? `Selling some stocks cost ${usd(tax)} in tax.` : 'No tax to pay on that change.', tone: tax > 0.5 ? 'bad' : 'info' });
                        refresh();
                      }}
                    />
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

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
import { END_YEAR, PANICS, START_MONEY, START_YEAR, YEAR_SECONDS, decide, done, floorOf, frontPages, getBackIn, liveYear, lossCause, machineScore, newMachine, panicFor, realValue, setMix, takeaway, yearReturns, type MachineState, type Mix, type Panic } from '@/game/sims/timeMachine';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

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

function Tower({ onEnd }: { onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const s = useRef<MachineState>(newMachine({ stocks: 0.6, bonds: 0.3, cash: 0.1 }));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [going, setGoing] = useState(false);
  const [panic, setPanic] = useState<Panic | null>(null);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>(null);
  const [shake, setShake] = useState(false);
  const t = useRef(0);
  const asked = useRef(new Set<number>());
  const reveal = useRef<Panic | null>(null);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const pages = frontPages(v);
    onEnd({
      score: machineScore(v),
      won: machineScore(v) >= 45,
      icon: pages.length === 11 ? '🏆' : machineScore(v) >= 45 ? '🗼' : '📉',
      title: `Top floor! Your $1,000 from 1928 is now ${usd(v.value)}`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      stats: { towerFloor: 11 },
      summary: `${usd(v.value)} by ${END_YEAR}, ${pages.length} of 11 front pages.`,
      extra: (
        <div className="tm-pages" aria-label="Front pages earned">
          {Array.from({ length: 11 }, (_, i) => 1920 + i * 10).map((d) => (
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
      playSfx('wrong');
      return;
    }
    t.current += dt;
    if (t.current >= YEAR_SECONDS) {
      t.current = 0;
      const before = v.value;
      const floor = floorOf(v.year);
      liveYear(v);
      const r = yearReturns(v.year - 1);
      setShake(r.stocks < -0.1);
      if (reveal.current) {
        setNote({ text: `What happened next: ${reveal.current.after}`, tone: 'info' });
        reveal.current = null;
      } else if (floorOf(v.year) !== floor && v.year <= END_YEAR) {
        setNote({ text: `Floor ${floorOf(v.year)}: the ${Math.floor(v.year / 10) * 10}s. You have ${usd(v.value)}. Change your mix if you like.`, tone: 'info' });
        playSfx('pop');
      }
      if (v.value < before * 0.85) playSfx('wrong');
      if (done(v)) return finishRun();
    }
    refresh();
  }, going && !panic);

  const answer = (hold: boolean) => {
    const v = s.current;
    if (!panic) return;
    decide(v, hold);
    reveal.current = panic;
    setPanic(null);
    setShake(false);
    playSfx(hold ? 'coin' : 'cash');
    setNote(hold ? { text: 'You hold on. The elevator keeps climbing.', tone: 'good' } : { text: 'Sold everything to cash. Tap "Get back in" whenever you feel ready.', tone: 'bad' });
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (panic) {
        if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'h') answer(true);
        else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 's') answer(false);
        else return;
      } else if (e.key.toLowerCase() === 'b' && s.current.inCash) (getBackIn(s.current), refresh());
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  const v = s.current;
  const floor = floorOf(Math.min(v.year, END_YEAR));
  const meters: MeterSpec[] = [
    { label: 'Your money', icon: '💰', value: v.value, fill: Math.log10(Math.max(1, v.value)) / 7, text: usd(v.value) },
    { label: 'In 1928 dollars', icon: '🛒', value: realValue(v), fill: Math.log10(Math.max(1, realValue(v))) / 6, text: usd(realValue(v)) },
    { label: 'All stocks, never sold', icon: '🐢', value: v.ghost, fill: Math.log10(v.ghost) / 7, text: usd(v.ghost) },
    { label: 'Year', icon: '📅', value: v.year, fill: (v.year - START_YEAR) / (END_YEAR - START_YEAR + 1), text: `${Math.min(v.year, END_YEAR)}` },
  ];
  return (
    <>
      {going && <Meters items={meters} />}
      {going && <Progress value={(v.year - START_YEAR + t.current / YEAR_SECONDS) / (END_YEAR - START_YEAR + 1)} label={`Floor ${floor} of 11 · ${Math.floor(Math.min(v.year, END_YEAR) / 10) * 10}s`} />}
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
      <div className="tm-wrap">
        <div className={cls('tm-tower', shake && 'shake')} aria-hidden="true">
          {Array.from({ length: 11 }, (_, i) => 11 - i).map((f) => (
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
              <b className="gk-db-title">It's 1928. You have {usd(START_MONEY)}. Set your mix and ride to {END_YEAR}.</b>
              <span className="small">Stocks have grown the most but crash the hardest. Bonds are steadier. Cash is safe from crashes but not from rising prices. {PANICS.length} real panics are on the way.</span>
              <MixControls mix={v.mix} onChange={(m) => (setMix(v, m), refresh())} />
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
                  <button type="button" className="btn gold" onClick={() => (getBackIn(v), playSfx('coin'), refresh())}>
                    Get back in (B)
                  </button>
                </>
              ) : (
                <>
                  <b className="small">Your mix (change it any time)</b>
                  <MixControls mix={v.mix} onChange={(m) => (setMix(v, m), refresh())} />
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

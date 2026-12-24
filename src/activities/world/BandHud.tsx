'use client';
/** Policy Band, the controls: hold to buy or sell your dollar, choose the path, and keep an eye on prices and the news. */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { cls } from '@/ui/format';
import { onAction } from '@/engine/input';
import { isPaused } from '@/store/ui';
import { useFeedback } from './feedback';
import { PATHS, SAFE, WAIT, flown, latest, priceGoal, type Band, type Path, type Year } from '@/game/sims/policyBand';
import { BAND, band, bn, carryOn, hold, launch, leaveBand, onwards, rate, shift, steer } from './bandRun';
import { EdgeBadge } from './EdgeBadge';
import { Roll } from './SimFeedback';
import { SimGoal, SimHelp } from './SimTutorial';

const TERMS: Record<string, [string, string]> = {
  band: ['Policy band', 'The range a central bank lets its currency trade in. Singapore keeps the real one secret, so traders have to guess where the edges are.'],
  reserves: ['Foreign reserves', 'Dollars, euros and yen the central bank owns. It can spend them to buy its own currency, but it cannot print them.'],
  intervene: ['Intervention', 'Buying your own currency lifts it and uses up reserves. Selling it does the reverse, and puts more of it into circulation, which warms prices.'],
  slope: ['Slope of the band', 'How fast the currency is allowed to rise. A stronger currency makes imports cheaper, and Singapore imports nearly everything it eats.'],
  inflation: ['Inflation', 'How fast prices rise in a year. Most central banks like about 2%.'],
  centre: ['Re-centring', 'Moving the whole band to where the currency already is. It is quick, but traders wonder whether you will do it again.'],
  attack: ['Speculative attack', 'Traders borrow your currency and sell it, betting you run out of reserves. If you hold, they have to buy it back at a loss.'],
};
const TermCtx = createContext<(id: string | null) => void>(() => {});
function T({ id, children }: { id: string; children: ReactNode }) {
  const set = useContext(TermCtx);
  return (
    <button type="button" className="pb-term" onPointerEnter={() => set(id)} onFocus={() => set(id)} onClick={() => set(id)}>
      {children}
    </button>
  );
}

function Push({ d, way }: { d: Band; way: 1 | -1 }) {
  const up = way > 0;
  const empty = up && d.reserves <= 0;
  const stop = () => hold(0);
  return (
    <button
      type="button"
      className={cls('pb-hold', up ? 'up' : 'down', d.push === way && 'on', empty && 'empty', Math.abs(d.x) > 0.62 && Math.sign(d.x) === -way && 'want')}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        hold(way);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      <svg viewBox="0 0 24 16" aria-hidden="true">
        <path d={up ? 'M12 1 23 15H1z' : 'M12 15 1 1h22z'} />
      </svg>
      <span>
        <b>{up ? 'Buy your dollar' : 'Sell your dollar'}</b>
        <small>{empty ? 'no reserves left' : up ? 'spends reserves' : 'adds reserves'}</small>
      </span>
    </button>
  );
}
const LINE = ['M3 14h34', 'M3 18 37 9', 'M3 21 37 3'];
function Paths({ d }: { d: Band }) {
  return (
    <div className={cls('pb-path', d.wait > 0 && 'wait')}>
      <p>
        {d.entry ? 'Path of the band' : <T id="slope">Path of the band</T>}
        {d.wait > 0 && <i style={{ width: `${(d.wait / WAIT) * 100}%` }} />}
      </p>
      <div role="radiogroup" aria-label="Path of the band">
        {([0, 1, 2] as Path[]).map((p) => (
          <button key={p} type="button" role="radio" aria-checked={d.path === p} disabled={d.wait > 0 && d.path !== p} className={d.path === p ? 'on' : undefined} onClick={() => steer(p)}>
            <svg viewBox="0 0 40 24" aria-hidden="true">
              <path d={LINE[p]} />
            </svg>
            <b>{PATHS[p].name}</b>
            <small>{PATHS[p].does}</small>
          </button>
        ))}
      </div>
      {!d.entry && (
        <button type="button" className="pb-centre" disabled={d.recentred || Math.abs(d.x) < 0.3} onClick={shift}>
          {d.recentred ? 'Band already moved this year' : 'Move the band to the dollar (once a year)'}
        </button>
      )}
    </div>
  );
}
const at = (v: number) => Math.max(2, Math.min(98, ((v + 0.5) / 5) * 100));
function Prices({ d }: { d: Band }) {
  const to = priceGoal(d);
  const off = d.price > SAFE[1] || d.price < SAFE[0];
  const trend = to > d.price + 0.35 ? 'rising' : to < d.price - 0.35 ? 'falling' : 'steady';
  return (
    <div className={cls('pb-price', off && 'off')}>
      <p>
        {d.entry ? 'Prices go up' : <T id="inflation">Inflation</T>} <b>{rate(d.price)}</b> a year
      </p>
      <div className="pb-gauge" role="img" aria-label={`Prices are rising ${rate(d.price)} a year. The goal is 2%.`}>
        <i className="safe" style={{ left: `${at(SAFE[0])}%`, width: `${at(SAFE[1]) - at(SAFE[0])}%` }} />
        <i className="trend" style={{ left: `${at(Math.min(d.price, to))}%`, width: `${Math.abs(at(to) - at(d.price))}%` }} />
        <i className="pin" style={{ left: `${at(d.price)}%` }} />
      </div>
      <small>{trend === 'steady' ? 'Holding steady' : trend === 'rising' ? 'Heating up' : 'Cooling down'}. Goal: 2%</small>
    </div>
  );
}
function Headline({ d }: { d: Band }) {
  const n = latest(d);
  if (!n || d.t > n.from + (n.kind === 'last' ? 9 : n.to - n.from + 0.6)) return null;
  return (
    <div className={cls('pb-news', n.way > 0 ? 'up' : 'down', n.kind === 'attack' && 'attack')} key={n.from} role="status">
      <b>{n.kind === 'attack' ? 'Attack!' : n.way > 0 ? 'Pushing up' : 'Pushing down'}</b>
      <span>{d.entry ? n.easy : n.text}</span>
      {d.entry && n.kind !== 'attack' && <em className={n.kind}>{n.kind === 'last' ? 'Here to stay' : 'It will pass'}</em>}
    </div>
  );
}
const INTRO = [
  ['Take off', 'Keep your dollar between the two lines of lanterns, and keep prices rising about 2% a year.'],
  ['More news', 'Ask yourself each time: will this pass, or is it here to stay?'],
  ['Speculators', 'Someone is going to bet against you this year. Keep some reserves for it.'],
];
function DoneCard({ d, y }: { d: Band; y: Year }) {
  const o = y.out!;
  return (
    <div className="pb-card pb-done">
      <h2>Year {d.i + 1}</h2>
      <ul>
        <li className={o.breaks ? 'out' : 'in'}>
          <span>{d.entry ? 'Left the band' : <T id="band">Band broken</T>}</span>
          <b>{o.breaks ? `${o.breaks} ${o.breaks === 1 ? 'time' : 'times'}` : 'never'}</b>
        </li>
        <li className={Math.abs(o.price - 2) > 1 ? 'out' : 'in'}>
          <span>{d.entry ? 'Prices go up' : 'Inflation'} at year end</span>
          <b>{rate(o.price)}</b>
        </li>
        <li className={o.to < o.from - 12 ? 'out' : undefined}>
          <span>{d.entry ? 'Reserves' : <T id="reserves">Reserves</T>}</span>
          <b>{bn(o.to - o.from, true)}</b>
        </li>
        <li>
          <span>A careful player</span>
          <b>{bn(y.par, true)}</b>
        </li>
      </ul>
      <p className="pb-recap">{d.entry ? 'What the news was' : 'Which news lasted'}</p>
      <ul>
        {y.news.map((n) => (
          <li key={n.from}>
            <span>{n.kind === 'attack' ? 'Speculators attacked' : d.entry ? n.easy : n.text}</span>
            <b>{n.kind === 'last' ? 'stayed' : n.kind === 'attack' ? (n.broke ? 'they won' : 'you won') : 'passed'}</b>
          </li>
        ))}
      </ul>
      <button type="button" className="go pb-on" onClick={onwards}>
        {d.i + 1 < d.years.length ? 'Next year' : 'See how you did'}
      </button>
    </div>
  );
}

export function BandHud() {
  const [, tick] = useState(0);
  const [term, setTerm] = useState<string | null>(null);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 100);
    const busy = () => isPaused() || !!useFeedback.getState().warning || !band.run || !band.ready;
    const off = onAction((a) => {
      if (!busy() && a === 'jump') carryOn();
    });
    const way = (k: string) => (k === 'arrowup' || k === 'w' ? 1 : k === 'arrowdown' || k === 's' ? -1 : 0);
    const down = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || busy()) return;
      const k = e.key.toLowerCase();
      if (way(k)) hold(way(k) as 1 | -1);
      else if (['1', '2', '3'].includes(k)) steer((Number(k) - 1) as Path);
      else if (k === 'c' && !band.run!.entry) shift();
    };
    const up = (e: KeyboardEvent) => {
      const w = way(e.key.toLowerCase());
      if (w && band.run?.push === w) hold(0);
    };
    const drop = () => hold(0);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', drop);
    return () => {
      clearInterval(id);
      off();
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', drop);
    };
  }, []);
  const d = band.run;
  if (!d || !band.ready || d.phase === 'over') return null;
  const y = d.years[d.i];
  const def = term ? TERMS[term] : null;
  const say = performance.now() - band.sayAt < 4200 && d.phase === 'fly' ? band.say : '';
  const left = Math.max(0, Math.ceil(d.rank.time - d.t));
  return (
    <TermCtx.Provider value={setTerm}>
      <div className="pb" onClick={() => tick((n) => n + 1)} onPointerLeave={() => setTerm(null)}>
        <div className="pb-top">
          <b>
            Year {d.i + 1} of {d.years.length}
          </b>
          <span className="pb-money">
            Reserves <Roll purse className={d.reserves < 15 ? 'bad' : 'good'} value={d.reserves} show={(v) => bn(v)} />
          </span>
          {d.phase === 'fly' && (
            <span>
              <b>{left}s</b>
            </span>
          )}
          <EdgeBadge edges={d.edges} />
          <SimHelp id={BAND} terms={TERMS} />
          <button type="button" onClick={leaveBand}>
            Leave
          </button>
          <SimGoal id={BAND} />
        </div>
        {d.phase === 'fly' && (
          <div className="pb-feed">
            <Headline d={d} />
            {say && (
              <p className={cls('pb-say', band.tone)} role="status">
                {say}
              </p>
            )}
          </div>
        )}
        {d.phase === 'fly' && (
          <div className="pb-deck">
            <div className="pb-push">
              <Push d={d} way={1} />
              <Push d={d} way={-1} />
            </div>
            <Prices d={d} />
            <Paths d={d} />
          </div>
        )}
        {d.phase === 'ready' && (
          <div className="pb-card pb-ready">
            <h2>{INTRO[d.i][0]}</h2>
            <p>{d.i === 2 && !d.entry ? 'The last year. Expect more of everything.' : d.i === 1 && !d.entry ? 'Ask of every headline: will it pass, or is it here to stay? Speculators are watching too.' : INTRO[d.i][1]}</p>
            <button type="button" className="go pb-go" onClick={launch}>
              Start year {d.i + 1} {!d.entry && <kbd>Space</kbd>}
            </button>
          </div>
        )}
        {d.phase === 'done' && y.out && <DoneCard d={d} y={y} />}
        {def && (
          <p className="pb-def">
            <b>{def[0]}.</b> {def[1]}
          </p>
        )}
      </div>
    </TermCtx.Provider>
  );
}
export { flown };

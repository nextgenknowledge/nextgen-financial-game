'use client';
/**
 * Harbor Tower's controls: what to build next along the bottom, the loan and its two covenants on a
 * deal sheet at the side, the forecast above it. Tapping the scene (or Space) lets go of the floor.
 */
import { SimHelp } from './SimTutorial';
import { EdgeBadge } from './EdgeBadge';
import { useEffect, useState, type ReactNode } from 'react';
import { cls } from '@/ui/format';
import { onAction } from '@/engine/input';
import { isPaused } from '@/store/ui';
import {
  DRAW, DROPS, DSCR_FROM, DSCR_MIN, EQUITY, FIX_COST, HURDLE, MIN_SELL, NEWS, USES, USE_IDS, canDraw, canDrop, canRepay, canSell, capRate, dscr, falseAlarm, floorCost, fullNoi, interestYear, irr, loanRate, ltv, ltvMax, multiple, netWorth, newsNow, newsSoon, noiNow, quartersHeld, repayStep, tested, towerValue, usdK, wobble,
  type Crane, type Use, leaseOf } from '@/game/sims/harbourTower';
import { crane, pressCrane, type CraneAction, endCrane } from './craneRun';

const TERMS: Record<string, [string, string]> = {
  cap: ['Cap rate', 'The yearly income buyers want for each dollar they pay. Value is income divided by cap rate, so when cap rates rise, the same rent is worth less.'],
  noi: ['Net operating income', 'A year of rent after running costs, before interest. New floors take time to fill, so income lags behind what you build.'],
  ltv: ['Loan-to-value', 'Your loan as a share of what the tower is worth. It can break the limit without you borrowing a cent, if values fall.'],
  dscr: ['Debt service coverage', `Yearly income divided by yearly interest. The bank wants at least ${DSCR_MIN}. It starts testing in quarter ${DSCR_FROM}, once the first floors have had time to fill.`],
  irr: ['IRR', `The return per year on the ${usdK(EQUITY)} investors put in, if you sold today. Time matters: the same profit a year later is a lower IRR.`],
  rate: ['Loan rate', `A floating rate moves with the market. Fixing it costs ${(FIX_COST * 100).toFixed(1)} points more today, and nothing can move it afterwards.`],
  hurdle: ['Hurdle', `Investors could earn about ${HURDLE * 100}% a year elsewhere at this risk. Only what you make beyond that counts as value created.`],
};

function useTower() {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 100);
    return () => clearInterval(id);
  }, []);
  return crane.run;
}

/** What one more floor of this use would add once it is full. */
const worth = (s: Crane, use: Use) => fullNoi(s, s.floors.length, use) / capRate(s, use);

function Meter({ value, max, limit, bad, under }: { value: number; max: number; limit: number; bad: boolean; under?: boolean }) {
  return (
    <i className={cls('tw-meter', bad && 'bad', under && 'under')}>
      <em style={{ width: `${Math.max(0, Math.min(1, value / max)) * 100}%` }} />
      <u style={{ left: `${(limit / max) * 100}%` }} />
    </i>
  );
}

const KEYS: Record<string, CraneAction> = { Digit1: 'homes', Digit2: 'offices', Digit3: 'hotel', KeyD: 'draw', KeyR: 'repay', KeyF: 'fix', KeyQ: 'next', KeyX: 'sell' };

export function TowerHud() {
  const s = useTower();
  const [term, setTerm] = useState<string | null>(null);
  useEffect(() => {
    const off = onAction((a) => {
      if (a === 'jump' && !isPaused()) pressCrane('drop');
    });
    const key = (e: KeyboardEvent) => {
      const a = KEYS[e.code];
      if (a && !e.repeat && !e.metaKey && !e.ctrlKey && !isPaused()) pressCrane(a);
    };
    window.addEventListener('keydown', key);
    return () => {
      off();
      window.removeEventListener('keydown', key);
    };
  }, []);
  if (!s || s.phase === 'end') return null;
  const T = ({ id, children }: { id: string; children: ReactNode }) => (
    <button type="button" className="tw-term" onPointerEnter={() => setTerm(id)} onPointerLeave={() => setTerm(null)} onFocus={() => setTerm(id)} onBlur={() => setTerm(null)} onClick={() => setTerm(id)}>
      {children}
    </button>
  );
  // Buttons give up focus at once, or Space would press them again on the next drop
  const hit = (a: CraneAction) => ({
    type: 'button' as const,
    onPointerDown: (e: React.PointerEvent) => e.preventDefault(),
    onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
      e.currentTarget.blur();
      pressCrane(a);
    },
  });
  const now = newsNow(s);
  const soon = newsSoon(s);
  const calm = falseAlarm(s);
  const cover = dscr(s);
  const overLtv = ltv(s) > ltvMax(s);
  const thin = tested(s) && cover < DSCR_MIN;
  const said = crane.said && performance.now() - crane.said.at < 4200 ? crane.said : null;
  const w = wobble(s);
  const year = irr(netWorth(s), quartersHeld(s));
  const net = (noiNow(s) - interestYear(s)) / 4;
  const ready = s.phase !== 'swing';
  const hint = !s.floors.length
    ? 'Pick a use, then let go when the floor lines up with the lot. Aim as long as you like: the calendar only moves after three drops.'
    : s.breach
      ? `${s.why}. Pay some of the loan back before this quarter ends.`
      : !canDrop(s) && s.phase === 'swing'
        ? `This floor costs ${usdK(floorCost(s))}. ${canDraw(s) ? 'Draw on the loan, or end the quarter.' : 'End the quarter to collect rent, or sell.'}`
        : w > 0.7
          ? 'The tower is leaning badly. Land perfect drops to straighten it, or sell.'
          : null;
  return (
    <div className="tw">
      <div className="tw-top">
        <span>
          <b>
            Quarter {s.season + 1} of {s.rank.quarters}
          </b>
          <span className="tw-pips" aria-label={`${DROPS - s.drops} drops left this quarter`}>
            {Array.from({ length: DROPS }, (_, i) => (
              <i key={i} className={cls(i < s.drops && 'used')} />
            ))}
          </span>
        </span>
        <span className={cls(!canDrop(s) && !ready && 'bad')}>
          Cash <b>{usdK(s.cash)}</b>
        </span>
        <span>
          Tower value <b>{usdK(towerValue(s))}</b>
        </span>
        <span className={cls('tw-irr', year >= HURDLE && 'good')}>
          <T id="irr">IRR if sold now</T> <b>{s.season + s.drops ? `${(year * 100).toFixed(0)}%` : '0%'}</b>
        </span>
        <span className="tw-x">
          Equity <b>{multiple(s).toFixed(2)}x</b>
        </span>
        <EdgeBadge edges={s.edges} />
        <SimHelp className="tw-leave" />
        <button type="button" className="tw-leave" onPointerDown={(e) => e.preventDefault()} onClick={endCrane}>
          Leave
        </button>
      </div>

      <aside className="tw-deal">
        <h3>Construction loan</h3>
        <div className="tw-row">
          <span>You owe</span>
          <b>{usdK(s.debt)}</b>
        </div>
        <div className="tw-row">
          <T id="rate">{s.fixed !== null ? 'Fixed rate' : 'Floating rate'}</T>
          <b>{(loanRate(s) * 100).toFixed(1)}%</b>
        </div>
        <div className={cls('tw-test', overLtv && 'bad')}>
          <span>
            <T id="ltv">Loan-to-value</T>
            <b>{(ltv(s) * 100).toFixed(0)}%</b>
          </span>
          <Meter value={ltv(s)} max={0.9} limit={ltvMax(s)} bad={overLtv} />
          <small>Limit {(ltvMax(s) * 100).toFixed(0)}%</small>
        </div>
        <div className={cls('tw-test', thin && 'bad')}>
          <span>
            <T id="dscr">Coverage</T>
            <b>{s.debt > 0 ? `${cover.toFixed(2)}x` : 'No debt'}</b>
          </span>
          <Meter value={s.debt > 0 ? cover : 3} max={3} limit={DSCR_MIN} bad={thin} under />
          <small>{tested(s) ? `At least ${DSCR_MIN}x` : `Tested from quarter ${DSCR_FROM}`}</small>
        </div>
        <div className="tw-money">
          <button {...hit('draw')} disabled={!ready && !canDraw(s)}>
            Draw {usdK(DRAW)}
          </button>
          <button {...hit('repay')} disabled={s.debt <= 0 || (!ready && !canRepay(s))}>
            Repay {s.debt > 0 ? usdK(repayStep(s)) : ''}
          </button>
          {s.rank.floating && s.fixed === null && (
            <button {...hit('fix')} className="wide">
              Fix the rate at {((loanRate(s) + FIX_COST) * 100).toFixed(1)}%
            </button>
          )}
        </div>
      </aside>

      <div className="tw-news" role="status">
        {now.map((n) => (
          <p key={n.kind} className={n.kind === 'travel' ? 'up' : 'down'}>
            <b>{NEWS[n.kind].title}.</b> {NEWS[n.kind].now}
          </p>
        ))}
        {soon && (
          <p className="soon">
            <b>
              Forecast: {soon.odds * 100}% chance of {NEWS[soon.kind].title.charAt(0).toLowerCase() + NEWS[soon.kind].title.slice(1)}
            </b>{' '}
            {soon.from - s.season === 1 ? 'next quarter.' : 'in two quarters.'}
          </p>
        )}
        {calm && !now.length && <p className="up">The {NEWS[calm.kind].title.toLowerCase()} forecast did not come true.</p>}
      </div>

      <div className="tw-say" role="status">
        {term ? (
          <p>
            <b>{TERMS[term][0]}.</b> {TERMS[term][1]}
          </p>
        ) : said ? (
          <p className={said.tone}>{said.text}</p>
        ) : (
          hint && <p>{hint}</p>
        )}
      </div>

      <div className="tw-bottom">
        <div className="tw-uses" role="group" aria-label="What to build next">
          {USE_IDS.filter((u) => s.rank.uses.includes(u)).map((u, i) => {
            const up = worth(s, u) - floorCost(s, u);
            return (
              <button key={u} {...hit(u)} className={cls('tw-use', u, s.use === u && 'on')} aria-pressed={s.use === u}>
                <b>
                  <kbd>{i + 1}</kbd>
                  {USES[u].name}
                </b>
                <span>
                  Cost {usdK(floorCost(s, u))}, worth {usdK(worth(s, u))}
                </span>
                <small className={up < 0 ? 'bad' : ''}>
                  {((fullNoi(s, s.floors.length, u) / floorCost(s, u)) * 100).toFixed(1)}% yield on cost, {(capRate(s, u) * 100).toFixed(1)}% cap. Fills in {leaseOf(s, u) * 3} months
                </small>
              </button>
            );
          })}
        </div>
        <button {...hit('drop')} className="tw-drop" disabled={!canDrop(s) && !ready}>
          <b>Drop floor</b>
          <small>Space or tap the site</small>
        </button>
        <div className="tw-turn">
          <button {...hit('next')} className={cls(!canDrop(s) && !ready && 'go')}>
            <b>End quarter</b>
            <small className={net < 0 ? 'bad' : 'good'}>
              {net < 0 ? '-' : '+'}
              {usdK(Math.abs(net))} rent less interest
            </small>
          </button>
          <button {...hit('sell')} disabled={!canSell(s) && !ready}>
            <b>Sell the tower</b>
            <small>{s.floors.length < MIN_SELL ? `From ${MIN_SELL} floors` : `${usdK(netWorth(s))} to investors`}</small>
          </button>
        </div>
      </div>
      <p className="tw-foot">
        Value is <T id="noi">yearly income</T> divided by the <T id="cap">cap rate</T>. Investors need more than the <T id="hurdle">{HURDLE * 100}% hurdle</T>.
      </p>
    </div>
  );
}

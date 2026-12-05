'use client';
/**
 * Fantasy Stock League (Investment Club): a snake draft against two computer managers, then a
 * twelve-week season with slumps, scandals and booms. Swap players for free agents (for a fee),
 * and decide at the trade deadline whether to hold or swap your worst performer.
 * Model: src/game/sims/fantasyLeague.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { DEADLINE_WEEK, PICKS, PICK_SECONDS, SECTORS, SWAP_FEE, WEEKS, WEEK_SECONDS, autoPick, botPick, draft, freeAgents, leagueScore, lossCause, newLeague, owner, playWeek, ret, roster, standings, swap, takeaway, team, value, type Company, type LeagueState, type TeamId } from '@/game/sims/fantasyLeague';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

const usd = (v: number) => `${v < 0 ? '-' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;
const pct = (v: number) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;

export default function FantasyLeague(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <League key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

function CoTag({ c, extra }: { c: Company; extra?: string }) {
  return (
    <>
      <b>{c.name}</b>
      <span className={cls('fl-sector', c.sector)}>
        <span aria-hidden="true">{SECTORS[c.sector].icon}</span> {SECTORS[c.sector].name}
      </span>
      {extra && <span className="tiny">{extra}</span>}
    </>
  );
}

function League({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<LeagueState>(newLeague(rng));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>({ text: 'Draft five companies. Last year\'s return is shown, but last year is not this year.', tone: 'info' });
  const [picking, setPicking] = useState<number | null>(null);
  const [deadline, setDeadline] = useState<null | { out: Company; inn: Company }>(null);
  const t = useRef(0);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const place = standings(v).findIndex((x) => x.id === 'you') + 1;
    onEnd({
      score: leagueScore(v),
      won: leagueScore(v) >= 45,
      icon: place === 1 ? '🏆' : leagueScore(v) >= 45 ? '📊' : '📉',
      title: `Season over: you finished ${['1st', '2nd', '3rd', '4th'][place - 1]} (${pct(ret(v, 'you'))})`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      summary: `${pct(ret(v, 'you'))} vs the Index Club ${pct(ret(v, 'index'))}.`,
    });
  };

  const drafting = s.current.order.length > 0;
  useGameClock((dt) => {
    const v = s.current;
    if (over.current || deadline) return;
    t.current += dt;
    if (v.order.length) {
      const who = v.order[0];
      if (who !== 'you') {
        if (t.current >= 0.7) {
          t.current = 0;
          const cid = botPick(v, who, rng);
          draft(v, who, cid);
          setNote({ text: `${team(v, who).name} drafted ${v.companies[cid].name} (${pct(v.companies[cid].lastYear)} last year).`, tone: 'info' });
          playSfx('pop');
        }
      } else if (t.current >= PICK_SECONDS) {
        t.current = 0;
        const cid = autoPick(v);
        draft(v, 'you', cid);
        setNote({ text: `Time's up: auto-picked ${v.companies[cid].name}.`, tone: 'bad' });
      }
      if (!v.order.length) {
        t.current = 0;
        setNote({ text: 'Draft done. The season starts now: twelve weeks, the Index Club owns all 20 companies.', tone: 'good' });
      }
      refresh();
      return;
    }
    if (t.current >= WEEK_SECONDS) {
      t.current = 0;
      const news = playWeek(v, rng);
      const mine = new Set(roster(v, 'you').map((c) => c.id));
      const parts = news.map((n) => (n.kind === 'slump' ? `${SECTORS[n.sector].name} slump: the whole sector drops about 9%.` : n.kind === 'boom' ? `${SECTORS[n.sector].name} boom this week.` : `Scandal at ${v.companies[n.id].name}! The stock falls 25%.`));
      const hurt = news.some((n) => (n.kind === 'scandal' && mine.has(n.id)) || (n.kind === 'slump' && roster(v, 'you').some((c) => c.sector === n.sector)));
      if (parts.length) (setNote({ text: `Week ${v.week}: ${parts.join(' ')}`, tone: hurt ? 'bad' : 'info' }), playSfx(hurt ? 'wrong' : 'pop'));
      if (v.week === DEADLINE_WEEK) {
        const out = roster(v, 'you').sort((a, b) => a.price - b.price)[0];
        const inn = freeAgents(v).sort((a, b) => b.price - a.price)[0];
        if (out && inn) setDeadline({ out, inn });
      }
      if (v.week >= WEEKS) return finishRun();
    }
    refresh();
  }, true);

  const pick = (c: Company) => {
    const v = s.current;
    if (v.order[0] !== 'you' || !draft(v, 'you', c.id)) return;
    t.current = 0;
    playSfx('coin');
    setNote({ text: `You drafted ${c.name}.`, tone: 'good' });
    refresh();
  };
  const doSwap = (inn: Company) => {
    const v = s.current;
    if (picking === null) return;
    const out = v.companies[picking];
    if (swap(v, 'you', picking, inn.id)) {
      playSfx('cash');
      setNote({ text: `Swapped ${out.name} for ${inn.name} (${usd(SWAP_FEE)} fee).`, tone: 'info' });
    }
    setPicking(null);
    refresh();
  };
  const decide = (doIt: boolean) => {
    const v = s.current;
    if (!deadline) return;
    if (doIt) {
      swap(v, 'you', deadline.out.id, deadline.inn.id);
      setNote({ text: `Deadline deal: ${deadline.out.name} out, ${deadline.inn.name} in.`, tone: 'info' });
    } else setNote({ text: `You held ${deadline.out.name}.`, tone: 'info' });
    playSfx('click');
    setDeadline(null);
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (!deadline) return;
      if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'h') decide(false);
      else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 's') decide(true);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  const v = s.current;
  if (drafting) {
    const yours = v.order[0] === 'you';
    const round = PICKS - Math.ceil(v.order.length / 3) + 1;
    return (
      <>
        <Progress value={yours ? t.current / PICK_SECONDS : 0} label={yours ? `Round ${round} of ${PICKS}: your pick (${Math.ceil(PICK_SECONDS - t.current)}s)` : `Round ${round}: ${team(v, v.order[0]).name} is picking…`} />
        {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
        <div className="fl-pool">
          {v.companies.map((c) => {
            const by = owner(v, c.id);
            return (
              <button key={c.id} type="button" className={cls('fl-co', by && 'taken', by === 'you' && 'mine')} disabled={!!by || !yours} onClick={() => pick(c)}>
                <CoTag c={c} extra={by ? (by === 'you' ? 'Your team' : team(v, by).name) : `Last year ${pct(c.lastYear)}`} />
              </button>
            );
          })}
        </div>
      </>
    );
  }

  const table = standings(v);
  const meters: MeterSpec[] = [
    { label: 'Your team', icon: '🏅', value: value(v, 'you'), fill: value(v, 'you') / 13000, text: `${usd(value(v, 'you'))} (${pct(ret(v, 'you'))})`, tone: ret(v, 'you') >= ret(v, 'index') ? 'good' : 'bad' },
    { label: 'Index Club', icon: '🐢', value: value(v, 'index'), fill: value(v, 'index') / 13000, text: `${usd(value(v, 'index'))} (${pct(ret(v, 'index'))})` },
    { label: 'Place', icon: '🏆', value: 0, fill: 1 - table.findIndex((x) => x.id === 'you') / 4, text: `${table.findIndex((x) => x.id === 'you') + 1} of 4` },
    { label: 'Swap fees', icon: '🧾', value: team(v, 'you').fees, fill: team(v, 'you').fees / 150, text: usd(team(v, 'you').fees) },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={(v.week + t.current / WEEK_SECONDS) / WEEKS} label={`Week ${Math.min(WEEKS, v.week + 1)} of ${WEEKS}${v.week < DEADLINE_WEEK ? ` · trade deadline after week ${DEADLINE_WEEK}` : ''}`} />
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
      {deadline && (
        <div className="bk-app fm-call" role="alertdialog">
          <b>Trade deadline!</b>
          <span>
            {deadline.out.name} is your worst performer. Swap it for {deadline.inn.name}, the best free agent, for a {usd(SWAP_FEE)} fee?
          </span>
          <div className="lf-choices">
            <button type="button" className="lf-choice left" onClick={() => decide(false)}>
              Hold {deadline.out.name}
            </button>
            <button type="button" className="lf-choice right" onClick={() => decide(true)}>
              Swap for {deadline.inn.name}
            </button>
          </div>
        </div>
      )}
      <div className="fl-season">
        <div className="bk-app">
          <b>League table</b>
          {table.map((x, i) => (
            <span key={x.id} className={cls('fl-row', x.id === 'you' && 'me')}>
              <span>
                {i + 1}. {x.name}
                {x.id === 'index' ? ' (owns all 20)' : ''}
              </span>
              <b>{pct(ret(v, x.id as TeamId))}</b>
            </span>
          ))}
        </div>
        <div className="bk-app">
          <b>Your team {picking !== null ? ': now pick a free agent' : '(tap one to swap)'}</b>
          {roster(v, 'you').map((c) => (
            <button key={c.id} type="button" className={cls('fl-co small', picking === c.id && 'mine', c.injured > 0 && 'hurt')} onClick={() => setPicking(picking === c.id ? null : c.id)}>
              <CoTag c={c} extra={`${pct(c.price / 100 - 1)} this season${c.injured ? ' · scandal!' : ''}`} />
            </button>
          ))}
        </div>
        <div className="bk-app">
          <b>Free agents ({usd(SWAP_FEE)} to swap)</b>
          {freeAgents(v).map((c) => (
            <button key={c.id} type="button" className="fl-co small" disabled={picking === null} onClick={() => doSwap(c)}>
              <CoTag c={c} extra={`${pct(c.price / 100 - 1)} this season`} />
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

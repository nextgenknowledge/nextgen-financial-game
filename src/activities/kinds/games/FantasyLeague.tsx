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
import { CAPTAIN_SHARE, PICKS, PICK_SECONDS as PICK_FAST, SECTORS, SWAP_FEE, WEEK_SECONDS, nameCaptain, sectorsHeld, autoPick, botPick, draft, freeAgents, leagueScore, lossCause, newLeague, owner, playWeek, ret, roster, standings, swap, takeaway, team, value, type Company, type LeagueState, type TeamId } from '@/game/sims/fantasyLeague';
import { Debrief, Light, Meters, News, Progress, call, flash, guard, isEntry, useGameClock, useNow, useRuns, type MeterSpec, type Note } from './kit';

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
  const s = useRef<LeagueState>(null as unknown as LeagueState);
  const easy = isEntry();
  const PICK_SECONDS = easy ? 20 : PICK_FAST + 4;
  if (!s.current) s.current = newLeague(rng, easy ? 'entry' : 'advanced');
  const { weeks: WEEKS, deadline: DEADLINE_WEEK } = s.current;
  /** Money put into each company, to see at the end which picks paid. */
  const paid = useRef<Record<number, number>>({});
  const [captaining, setCaptaining] = useState(false);
  const worthOf = (c: Company) => (team(s.current, 'you').holdings[c.id] ?? 0) * c.price;
  const startSeason = () => {
    for (const c of roster(s.current, 'you')) paid.current[c.id] = worthOf(c);
    t.current = 0;
    setCaptaining(false);
  };
  const moveMoney = (out: Company, inn: Company) => {
    const v = s.current;
    const got = worthOf(out);
    if (!swap(v, 'you', out.id, inn.id)) return false;
    call(out.name, got - (paid.current[out.id] ?? got));
    call('Swap fees', -SWAP_FEE);
    flash(-SWAP_FEE, 'Swap fee', true);
    paid.current[inn.id] = worthOf(inn);
    return true;
  };
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<Note | null>({ text: 'Draft five companies. Last year\'s return is shown, but last year is not this year.', tone: 'info' });
  const [picking, setPicking] = useState<number | null>(null);
  const [deadline, setDeadline] = useState<null | { out: Company; inn: Company }>(null);
  const t = useRef(0);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    for (const c of roster(v, 'you')) call(c.name, worthOf(c) - (paid.current[c.id] ?? 0));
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
    if (over.current || deadline || captaining) return;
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
        setNote({ stamp: 'Too slow', text: `Picked for you: ${v.companies[cid].name}.`, tone: 'bad' });
      }
      if (!v.order.length) {
        startSeason();
        if (!easy) setCaptaining(true);
        setNote({ stamp: 'Draft done', text: `${easy ? 'The season starts now' : 'Name a captain, or keep the team even'}. ${WEEKS} weeks, and the Index Club owns all 20 companies.`, tone: 'good' });
      }
      refresh();
      return;
    }
    if (t.current >= WEEK_SECONDS) {
      t.current = 0;
      const before = value(v, 'you');
      const news = playWeek(v, rng);
      const moved = value(v, 'you') - before;
      const mine = new Set(roster(v, 'you').map((c) => c.id));
      const parts = news.map((n) => (n.kind === 'slump' ? `${SECTORS[n.sector].name} slump: the whole sector drops about 9%.` : n.kind === 'boom' ? `${SECTORS[n.sector].name} boom this week.` : `Scandal at ${v.companies[n.id].name}! The stock falls 25%.`));
      const hurt = news.some((n) => (n.kind === 'scandal' && mine.has(n.id)) || (n.kind === 'slump' && roster(v, 'you').some((c) => c.sector === n.sector)));
      flash(moved, `Week ${v.week}`, !(hurt && moved < 0));
      if (parts.length) setNote({ stamp: hurt ? 'Your team is hit' : 'League news', text: `${parts.join(' ')}${hurt ? '' : ' None of it hurts your team.'}`, tone: hurt ? 'bad' : 'info', rows: [{ label: 'Your team', from: usd(before), to: usd(value(v, 'you')), tone: moved >= 0 ? 'good' : 'bad' }] });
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
    const n = sectorsHeld(s.current, 'you')[c.sector];
    guard(
      n >= 2
        ? { title: `That would be ${n + 1} in ${SECTORS[c.sector].name}`, text: `If ${SECTORS[c.sector].name} has a bad week, most of your team drops together. Try a type you do not have yet.` }
        : c.lastYear > 0.4 && { title: 'Last year is over', text: `${c.name} shot up ${pct(c.lastYear)} last year. Stocks that hot usually cool off.` },
      () => sign(c, n),
    );
  };
  const sign = (c: Company, had: number) => {
    const v = s.current;
    if (v.order[0] !== 'you' || !draft(v, 'you', c.id)) return;
    t.current = 0;
    playSfx('coin');
    setNote({ stamp: had ? 'More of the same' : 'New type', text: `You drafted ${c.name}. ${had ? `That is ${had + 1} in ${SECTORS[c.sector].name}: they tend to fall together.` : `Your first in ${SECTORS[c.sector].name}, so your team is more spread out.`}`, tone: had >= 2 ? 'bad' : had ? 'info' : 'good' });
    if (!v.order.length) t.current = 0;
    refresh();
  };
  const doSwap = (inn: Company) => {
    const v = s.current;
    if (picking === null) return;
    const out = v.companies[picking];
    guard(team(v, 'you').swaps >= 2 && { title: 'Another swap?', text: `Each one costs ${usd(SWAP_FEE)}, and buying whatever went up last week usually means buying high.` }, () => trade(out, inn));
  };
  const trade = (out: Company, inn: Company) => {
    if (moveMoney(out, inn)) {
      setNote({ stamp: 'Swapped', text: `Swapped ${out.name} for ${inn.name} (${usd(SWAP_FEE)} fee).`, tone: 'info' });
    }
    setPicking(null);
    refresh();
  };
  const decide = (doIt: boolean) => {
    const v = s.current;
    if (!deadline) return;
    if (doIt) {
      moveMoney(deadline.out, deadline.inn);
      setNote({ stamp: 'Swapped', text: `Deadline deal: ${deadline.out.name} out, ${deadline.inn.name} in.`, tone: 'info' });
    } else setNote({ stamp: 'Held', text: `You kept ${deadline.out.name}, and paid no fee.`, tone: 'info' });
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

  useNow(() => {
    const c = s.current;
    const have = sectorsHeld(c, 'you');
    if (c.order.length) {
      if (c.order[0] !== 'you') return 'Wait for the other managers to pick.';
      const best = [...freeAgents(c)].sort((a, b) => have[a.sector] - have[b.sector] || Math.abs(a.lastYear) - Math.abs(b.lastYear))[0];
      return `Pick ${best.name}. You have ${have[best.sector] || 'nothing'} in ${SECTORS[best.sector].name} yet, and a team spread across types is safer.`;
    }
    if (deadline) return deadline.out.injured ? `${deadline.out.name} had a scandal, but the drop has already happened. Holding saves you the fee.` : 'Hold. Swapping costs a fee, and last week\'s winner is not next week\'s.';
    return 'Leave the team alone. Every swap costs money, and the Index Club never swaps at all.';
  });

  const v = s.current;
  if (captaining)
    return (
      <>
        <News note={note} />
        <div className="bk-app col" style={{ gap: 8 }}>
          <b className="gk-db-title">Name a captain?</b>
          <span className="small">
            A captain holds {CAPTAIN_SHARE * 100}% of your money and the other four share the rest. If the captain soars, so do you. If it has a scandal, so do you.
          </span>
          <div className="fl-pool">
            {roster(v, 'you').map((c) => (
              <button
                key={c.id}
                type="button"
                className="fl-co"
                onClick={() => {
                  nameCaptain(v, c.id);
                  playSfx('coin');
                  startSeason();
                  setNote({ stamp: 'Captain', text: `${c.name} now holds ${CAPTAIN_SHARE * 100}% of your money.`, tone: 'info' });
                }}
              >
                <CoTag c={c} extra={`Last year ${pct(c.lastYear)}`} />
              </button>
            ))}
          </div>
          <button type="button" className="btn gold big" onClick={() => (playSfx('click'), startSeason(), setNote({ stamp: 'Even team', text: 'Each company holds a fifth of your money.', tone: 'good' }))}>
            No captain: keep it even
          </button>
        </div>
      </>
    );
  if (drafting) {
    const yours = v.order[0] === 'you';
    const round = PICKS - Math.ceil(v.order.length / 3) + 1;
    return (
      <>
        <Progress value={yours ? t.current / PICK_SECONDS : 0} label={yours ? `Round ${round} of ${PICKS}: your pick (${Math.ceil(PICK_SECONDS - t.current)}s)` : `Round ${round}: ${team(v, v.order[0]).name} is picking…`} />
        <News note={note} />
        <div className="fl-pool">
          {v.companies.map((c) => {
            const by = owner(v, c.id);
            return (
              <button key={c.id} type="button" className={cls('fl-co', by && 'taken', by === 'you' && 'mine')} disabled={!!by || !yours} onClick={() => pick(c)}>
                <CoTag c={c} extra={by ? (by === 'you' ? 'Your team' : team(v, by).name) : `Last year ${pct(c.lastYear)}`} />
                {easy && !by && <Light tone={sectorsHeld(v, 'you')[c.sector] >= 2 ? 'bad' : sectorsHeld(v, 'you')[c.sector] || c.lastYear > 0.4 ? 'warn' : 'good'} text={sectorsHeld(v, 'you')[c.sector] ? `Have ${sectorsHeld(v, 'you')[c.sector]} already` : c.lastYear > 0.4 ? 'Too hot?' : 'New type'} />}
              </button>
            );
          })}
        </div>
      </>
    );
  }

  const table = standings(v);
  const meters: MeterSpec[] = [
    { label: 'Your team', icon: '🏅', value: value(v, 'you'), fill: value(v, 'you') / 13000, text: `${usd(value(v, 'you'))} (${pct(ret(v, 'you'))})`, tone: ret(v, 'you') >= ret(v, 'index') ? 'good' : 'bad', purse: true },
    { label: 'Index Club', icon: '🐢', value: value(v, 'index'), fill: value(v, 'index') / 13000, text: `${usd(value(v, 'index'))} (${pct(ret(v, 'index'))})` },
    { label: 'Place', icon: '🏆', value: 0, fill: 1 - table.findIndex((x) => x.id === 'you') / 4, text: `${table.findIndex((x) => x.id === 'you') + 1} of 4` },
    { label: 'Swap fees', icon: '🧾', value: team(v, 'you').fees, fill: team(v, 'you').fees / 150, text: usd(team(v, 'you').fees) },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={(v.week + t.current / WEEK_SECONDS) / WEEKS} label={`Week ${Math.min(WEEKS, v.week + 1)} of ${WEEKS}${v.week < DEADLINE_WEEK ? ` · trade deadline after week ${DEADLINE_WEEK}` : ''}`} />
      <News note={note} />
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
              <CoTag c={c} extra={`${v.captain === c.id ? 'Captain · ' : ''}${pct(c.price / 100 - 1)} this season${c.injured ? ' · scandal!' : ''}`} />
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

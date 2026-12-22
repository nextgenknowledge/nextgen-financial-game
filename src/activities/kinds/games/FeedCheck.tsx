'use client';
/**
 * Feed Check (Newsroom): a phone feed of money posts, one every few seconds. Follow (your
 * portfolio acts on it) or skip; results land a couple of posts later. The end shows who you
 * trusted and what it cost or earned. Model: src/game/sims/feedCheck.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { POST_SECONDS as READ_SECONDS, START_MONEY, isTrap, current, due, feedScore, follow, lossCause, newFeed, over, skip, takeaway, type FeedState, type Post } from '@/game/sims/feedCheck';
import { Debrief, Meters, News, Progress, book, guard, isEntry, useGameClock, useNow, useRuns, type MeterSpec, type Note } from './kit';

const usd = (v: number) => `${v < 0 ? '-' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;

export default function FeedCheck(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Feed key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

function Card({ p, faded }: { p: Post; faded?: boolean }) {
  return (
    <div className={cls('fc-post', faded && 'faded')}>
      <span className="row" style={{ gap: 8, alignItems: 'center' }}>
        <span className="fc-avatar" aria-hidden="true">
          {p.handle[1].toUpperCase()}
        </span>
        <span className="col" style={{ gap: 0 }}>
          <b>
            {p.handle}
            {p.verified && <span className="fc-tick" title="Verified">✓</span>}
          </b>
          <span className="tiny muted">{p.followers} followers</span>
        </span>
      </span>
      {p.tag && <span className="fc-tag">{p.tag}</span>}
      <span className="fc-text">{p.text}</span>
      <span className="tiny muted">{p.likes.toLocaleString('en-US')} likes</span>
    </div>
  );
}

function Feed({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<FeedState>(null as unknown as FeedState);
  const easy = isEntry();
  const POST_SECONDS = easy ? 16 : READ_SECONDS + 2;
  if (!s.current) s.current = newFeed(rng, easy ? 'entry' : 'advanced');
  const POSTS = s.current.queue.length;
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<Note | null>({ text: easy ? 'Follow a post and your money does what it says. Skip it and nothing happens.' : 'Follow a post and your portfolio acts on it. Skip it and nothing happens. Results land a couple of posts later.', tone: 'info' });
  const t = useRef(0);
  const finished = useRef(false);

  const finishRun = () => {
    if (finished.current) return;
    finished.current = true;
    const v = s.current;
    for (const f of due(v, true)) book(f.post.handle, f.delta, undefined, true);
    const sc = feedScore(v);
    const trusted = [...v.followed].sort((a, b) => a.delta - b.delta);
    onEnd({
      score: sc,
      won: sc >= 45,
      icon: sc >= 80 ? '🏆' : sc >= 45 ? '📱' : '💸',
      title: `Your $1,000 is now ${usd(v.value)}`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      summary: `${usd(v.value)} after ${v.followed.length} follows.`,
      extra: trusted.length ? (
        <div className="fc-trusted">
          <b className="small">Who you trusted</b>
          {trusted.slice(0, 5).map((f) => (
            <span key={f.post.id} className={cls('fc-row', f.delta < 0 ? 'bad' : 'good')}>
              <span>
                {f.post.handle} <span className="tiny muted">({f.post.flag})</span>
              </span>
              <b>{f.delta >= 0 ? '+' : ''}{usd(f.delta)}</b>
            </span>
          ))}
        </div>
      ) : undefined,
    });
  };

  /** Show what came of it: a result that has landed, or why the post you skipped was worth skipping. */
  const settle = (skipped?: Post) => {
    const v = s.current;
    const res = due(v);
    if (!res.length && skipped) setNote(isTrap(skipped.kind) ? { stamp: 'Dodged it', text: `${skipped.handle}: ${skipped.flag}`, tone: 'good' } : { stamp: 'Missed out', text: `${skipped.handle} was worth following. ${skipped.flag}`, tone: 'info' });
    if (res.length) {
      const r = res[res.length - 1];
      for (const f of res) book(f.post.handle, f.delta, undefined, f.delta > -80);
      setNote({ stamp: r.delta < 0 ? 'Bad advice' : 'Good advice', rows: [{ label: 'Portfolio', from: usd(v.value - res.reduce((a, f) => a + f.delta, 0)), to: usd(v.value), tone: r.delta < 0 ? 'bad' : 'good' }], text: `${r.post.handle}: ${r.post.reveal}`, tone: r.delta < 0 ? 'bad' : 'good' });
    }
    t.current = 0;
    if (over(v)) finishRun();
    refresh();
  };

  useGameClock((dt) => {
    if (finished.current) return;
    t.current += dt;
    if (t.current >= POST_SECONDS) {
      const p = current(s.current) ?? undefined;
      skip(s.current);
      settle(p);
    } else if (Math.floor((t.current - dt) * 5) !== Math.floor(t.current * 5)) refresh();
  }, true);

  const act = (doFollow: boolean) => {
    const v = s.current;
    if (finished.current || !current(v)) return;
    const p = current(v)!;
    guard(doFollow && isTrap(p.kind) && { title: 'Read it once more', text: `Warning sign: ${p.flag.charAt(0).toLowerCase()}${p.flag.slice(1)}` }, () => {
      if (doFollow) (follow(v), playSfx('click'));
      else (skip(v), playSfx('click'));
      settle(doFollow ? undefined : p);
    });
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'f') act(true);
      else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 's' || e.key === 'ArrowDown') act(false);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  useNow(() => {
    const c = current(s.current);
    if (!c) return 'That was the last post.';
    return isTrap(c.kind) ? 'Ask three things. Is it rushing you? Does it promise a lot? Does it want your money or a click? If any answer is yes, skip it.' : 'Nobody is rushing you, promising riches or asking for money here. Calm, plain advice like this is usually safe to follow.';
  });

  const v = s.current;
  const p = current(v);
  const prev = v.queue.slice(Math.max(0, v.i - 2), v.i);
  const pending = v.followed.filter((f) => !f.revealed).length;
  const meters: MeterSpec[] = [
    { label: 'Portfolio', icon: '💼', value: v.value, fill: v.value / (START_MONEY * 1.5), text: usd(v.value), tone: v.value < START_MONEY ? 'bad' : 'good', purse: true },
    { label: 'Following', icon: '📱', value: v.followed.length, fill: v.followed.length / 14, text: `${v.followed.length}${pending ? ` (${pending} pending)` : ''}` },
    { label: 'Lost to hype and scams', icon: '🧾', value: v.lostToTraps, fill: v.lostToTraps / 400, text: usd(v.lostToTraps), tone: v.lostToTraps > 0 ? 'bad' : 'good' },
    { label: 'Earned from good advice', icon: '🌱', value: v.gained, fill: v.gained / 250, text: usd(v.gained) },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={(v.i + t.current / POST_SECONDS) / POSTS} label={`Post ${Math.min(POSTS, v.i + 1)} of ${POSTS}`} />
      <News note={note} />
      <div className="fc-phone">
        {prev.map((q) => (
          <Card key={q.id} p={q} faded />
        ))}
        {p && (
          <div key={p.id} className="fc-now">
            <Card p={p} />
            <span className="gk-meter-bar fc-timer">
              <span style={{ width: `${(1 - t.current / POST_SECONDS) * 100}%` }} />
            </span>
            <div className="lf-choices">
              <button type="button" className="lf-choice left" onClick={() => act(false)}>
                ← Skip
              </button>
              <button type="button" className="lf-choice right" onClick={() => act(true)}>
                Follow (act on it) →
              </button>
            </div>
          </div>
        )}
      </div>
      <p className="tiny muted" style={{ textAlign: 'center', margin: 0 }}>
        Following puts a fifth of your money behind a post (or pays what it asks). Not choosing in time scrolls past.
      </p>
    </>
  );
}


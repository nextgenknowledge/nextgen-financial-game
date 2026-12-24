'use client';
/**
 * Career: the one screen for your goal. Your overall title and what the next one opens, the twelve
 * sims city by city, then challenges and quests, and trophies. (It replaced Quests, Badges and My sims.)
 */
import { useEffect, useState } from 'react';
import { useGame, act } from '@/store/game';
import { useScene } from '@/store/scene';
import { useUI } from '@/store/ui';
import { playSfx } from '@/engine/audio';
import { QUEST_BY_ID, QUESTS, currentStep } from '@/game/progress/quests';
import { nextStep } from '@/game/progress/next';
import { questWayOn, setQuestWay } from '@/ui/goal';
import { challengeDef, claimChallenge } from '@/game/progress/challenges';
import { seasonalProgress, claimSeasonal } from '@/game/progress/seasonal';
import { listedAchievements, achievementProgress } from '@/game/progress/achievements';
import { TITLES, opensAt, simPoints, titleOf } from '@/game/progress/title';
import { CITY_ORDER, bestText, career, howToOpen, jobName, jobsIn, playedJob, servedAt, simPicture } from '@/game/cityJobs';
import { CITY_META } from '@/world/cities';
import { startShift } from '@/activities/world/jobRun';
import { textFor } from '@/game/activities';
import { getHallOfFame, type FameEntry } from '@/save/fame';
import { itemDef, petDef } from '@/game/sim/catalog';
import { vehicleDef } from '@/game/sim/vehicleCatalog';
import { forDevice } from '@/ui/touch';
import { travelTo } from '../../interact';
import { money } from '../../format';
import { Section, Empty, Tabs } from '../../kit';
import { Button, ProgressBar } from '../../common';

type Tab = 'career' | 'challenges' | 'trophies';

export function CareerApp({ tab: first }: { tab?: string }) {
  const [tab, setTab] = useState<Tab>(first === 'challenges' || first === 'trophies' ? first : 'career');
  return (
    <div className="career-app">
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'career', label: 'Career' },
          { id: 'challenges', label: 'Challenges' },
          { id: 'trophies', label: 'Trophies' },
        ]}
      />
      {tab === 'career' && <CareerTab />}
      {tab === 'challenges' && <ChallengesTab />}
      {tab === 'trophies' && <TrophiesTab />}
    </div>
  );
}

function CareerTab() {
  const w = useGame((s) => s.world!);
  const here = useScene((s) => s.location);
  const t = titleOf(w);
  const opens = t.next ? opensAt(t.index + 1) : [];
  const step = nextStep(w, here, (c) => CITY_META[c].name);
  const wayOn = questWayOn(w);
  return (
    <>
      <section className="cr-title">
        <small>Your title</small>
        <b>{t.name}</b>
        {t.next ? (
          <>
            <ProgressBar value={t.points - t.at} max={t.next.at - t.at} color="var(--gold)" height={12} />
            <p>
              <b>{t.next.at - t.points} more</b> to {t.next.name}. Every star and every promotion in a sim is a point.
            </p>
            {opens.length > 0 && <p className="cr-opens">🔒 {t.next.name} opens: {opens.join(', ')}</p>}
          </>
        ) : (
          <p>You reached the top. All of Fin City is open to you.</p>
        )}
        <ol className="cr-ladder" aria-label="Titles">
          {TITLES.map((x, i) => (
            <li key={x.name} className={i < t.index ? 'past' : i === t.index ? 'now' : ''} title={`${x.name}: ${x.at} points`} />
          ))}
        </ol>
      </section>
      {step && (
        <section className="cr-next">
          <small>Do this next</small>
          <b>{forDevice(textFor(step.step, w.difficulty))}</b>
          <Button
            size="small"
            variant={wayOn ? 'ghost' : 'gold'}
            onClick={() => {
              setQuestWay(!wayOn);
              // Close the phone so the trail is right there to follow
              if (!wayOn) useUI.getState().closeAll();
            }}
          >
            🧭 {wayOn ? 'Hide the way' : 'Show the way'}
          </Button>
        </section>
      )}
      {CITY_ORDER.map((city) => {
        const open = city === 'park' || w.progress.unlocked.includes(city);
        const go = (id: string) => {
          playSfx('pop');
          if (city !== here) return travelTo(city);
          useUI.getState().closeAll();
          startShift(id);
        };
        return (
          <section key={city} className={open ? 'cr-city' : 'cr-city shut'}>
            <h4>
              {CITY_META[city].name}
              {city === here && <small>You are here</small>}
            </h4>
            {!open && <p>🔒 {howToOpen(w, city)}</p>}
            {open &&
              jobsIn(city).map((j) => {
                const seen = playedJob(w, j.id);
                const c = career(j.id, servedAt(w, j.id));
                const stars = seen ? Math.min(3, w.progress.activities[j.id]?.stars ?? 0) : 0;
                const best = w.progress.stats[`bestShift:${j.id}`] ?? 0;
                return (
                  <button key={j.id} type="button" className="cr-sim" onClick={() => go(j.id)}>
                    <img src={simPicture(j.id)} alt="" draggable={false} />
                    <span>
                      <b>{jobName(j.id)}</b>
                      <small>{seen ? `${c.rank.name}${best > 0 ? `, best ${bestText(j.id, best)}` : ''}` : j.pitch}</small>
                      <span className="cr-marks" aria-label={`${simPoints(w, j.id)} of 6 points`}>
                        {[0, 1, 2].map((i) => (
                          <i key={`s${i}`} className={i < stars ? 'star on' : 'star'}>⭐</i>
                        ))}
                        {c.ranks.slice(1).map((r, i) => (
                          <i key={r.name} className={seen && i < c.index ? 'rank on' : 'rank'} title={r.name} />
                        ))}
                      </span>
                    </span>
                    <em>{city === here ? 'Play' : 'Go'}</em>
                  </button>
                );
              })}
          </section>
        );
      })}
    </>
  );
}

function ChallengesTab() {
  const w = useGame((s) => s.world!);
  const entry = w.difficulty === 'entry';
  const season = seasonalProgress(w);
  const current = currentStep(w)?.quest.id;
  const wayOn = questWayOn(w);
  return (
    <>
      {season && (
        <Section title={`${season.def.icon} Event: ${season.def.name}`}>
          <p className="small">{textFor(season.def, w.difficulty)}</p>
          <div className="card tint-gold">
            <b>{textFor(season.def.challenge, w.difficulty)}</b>
            <ProgressBar value={season.progress} max={season.def.challenge.count} color="var(--gold)" />
            <div className="row between" style={{ marginTop: 6 }}>
              <span className="small">
                Reward: {season.def.reward.cash ? `$${season.def.reward.cash} · ` : ''}
                {season.def.reward.xp} XP{season.def.reward.title ? ` · honor "${season.def.reward.title}"` : ''}
              </span>
              <Button size="small" variant="gold" disabled={season.claimed || season.progress < season.def.challenge.count} onClick={() => act((d, fx) => claimSeasonal(d, fx))}>
                {season.claimed ? 'Claimed ✓' : 'Claim'}
              </Button>
            </div>
          </div>
        </Section>
      )}
      <Section title="📅 Daily challenges">
        <ChallengeList list={w.progress.daily.list} />
        <div className="tiny muted">New ones every day.</div>
      </Section>
      <Section title="🗓️ Weekly challenges">
        <ChallengeList list={w.progress.weekly.list} />
      </Section>
      <Section title="📜 Quests">
        {w.progress.quests.active.every((a) => QUEST_BY_ID.get(a.id)?.epic) && <Empty icon="🌟">All quests done! Daily challenges keep coming.</Empty>}
        {w.progress.quests.active.map((a) => {
          const q = QUEST_BY_ID.get(a.id);
          if (!q || q.epic) return null;
          return (
            <div key={a.id} className="card flat" style={{ marginBottom: 6 }}>
              <b>
                {q.icon} {q.title}
              </b>
              <ol className="small" style={{ margin: '4px 0 0', paddingLeft: '1.2rem' }}>
                {q.steps.map((s, i) => (
                  <li key={s.id} style={{ opacity: i < a.step ? 0.5 : 1, fontWeight: i === a.step ? 800 : 600 }}>
                    {i < a.step ? '✅ ' : i === a.step ? '👉 ' : ''}
                    {forDevice(textFor(s, w.difficulty))}
                  </li>
                ))}
              </ol>
              {current === a.id && (
                <div style={{ marginTop: 6 }}>
                  <Button size="small" variant={wayOn ? 'ghost' : 'gold'} onClick={() => {
                      setQuestWay(!wayOn);
                      // Close the phone so the trail is right there to follow
                      if (!wayOn) useUI.getState().closeAll();
                    }}>
                    🧭 {wayOn ? 'Hide the way' : 'Show the way'}
                  </Button>
                </div>
              )}
            </div>
          );
        })}
      </Section>
      <Section title="✅ Completed">
        <div className="row wrap" style={{ gap: 6 }}>
          {w.progress.quests.completed.map((id) => {
            const q = QUEST_BY_ID.get(id);
            return q ? (
              <span key={id} className="chip">
                {q.icon} {q.title}
              </span>
            ) : null;
          })}
          {!w.progress.quests.completed.length && <span className="muted small">None yet.</span>}
        </div>
      </Section>
      <Section title="👑 Legendary quests">
        <p className="small muted" style={{ marginTop: 0 }}>Long journeys with prizes you can't buy anywhere. They track themselves while you play.</p>
        <div className="col" style={{ gap: 8 }}>
          {QUESTS.filter((q) => q.epic && (!q.difficulty || q.difficulty === w.difficulty)).map((q) => {
            const done = w.progress.quests.completed.includes(q.id);
            const a = w.progress.quests.active.find((x) => x.id === q.id);
            const stepIdx = done ? q.steps.length : a?.step ?? 0;
            return (
              <div key={q.id} className={`epic-card ${done ? 'done' : ''}`}>
                <div className="row" style={{ gap: 10 }}>
                  <span className="epic-icon">{q.icon}</span>
                  <div className="col grow" style={{ gap: 2 }}>
                    <b>{q.title}</b>
                    <span className="tiny muted">Prize: {q.prize}</span>
                  </div>
                  <span className={`chip ${done ? 'good' : 'gold'}`}>{done ? 'Complete' : `${stepIdx}/${q.steps.length}`}</span>
                </div>
                <div className="epic-steps">
                  {q.steps.map((s, i) => (
                    <div key={s.id} className={`epic-step ${i < stepIdx ? 'past' : i === stepIdx ? 'now' : ''}`}>
                      <span className="epic-dot">{i < stepIdx ? '✓' : i + 1}</span>
                      <span className="small">{forDevice(textFor(s, w.difficulty))}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </Section>
    </>
  );
}

function TrophiesTab() {
  const w = useGame((s) => s.world!);
  const list = listedAchievements(w);
  return (
    <>
      <Section title={`🏆 Achievements: ${Object.keys(w.progress.achievements).length} of ${list.length}`}>
        <div className="badge-grid">
          {list.map((a) => {
            const got = !!w.progress.achievements[a.id];
            const p = achievementProgress(w, a);
            return (
              <div key={a.id} className={`badge-card ${got ? 'tier-3' : ''}`} style={{ opacity: got ? 1 : 0.75 }}>
                <div className="badge-medal" style={{ background: got ? '#ffcf3f' : '#e8e1d0', filter: got ? 'none' : 'grayscale(1)' }}>
                  {a.icon}
                </div>
                <b className="small">{a.name}</b>
                <span className="tiny muted">{a.desc}</span>
                {!got && <ProgressBar value={p.value} max={p.target} height={8} />}
                {got && <span className="tiny good bold">Unlocked! +{a.xp} XP</span>}
              </div>
            );
          })}
        </div>
            </Section>
      {w.progress.titles.length > 0 && (
        <Section title="🏅 Honors">
          <div className="row wrap" style={{ gap: 6 }}>
            {w.progress.titles.map((t) => (
              <span key={t} className="chip gold">
                {t}
              </span>
            ))}
          </div>
        </Section>
      )}
      <CollectionLog />
      <HallOfFame />
    </>
  );
}

function ChallengeList({ list }: { list: { id: string; progress: number; claimed: boolean }[] }) {
  if (!list.length) return <Empty icon="📅">Challenges appear after you start playing.</Empty>;
  return (
    <div className="col" style={{ gap: 6 }}>
      {list.map((c) => {
        const d = challengeDef(c.id);
        if (!d) return null;
        const done = c.progress >= d.count;
        return (
          <div key={c.id} className={`card ${done ? 'tint-green' : 'flat'}`}>
            <div className="row between">
              <b>
                {d.icon} {textFor(d, useGame.getState().world?.difficulty ?? 'entry')}
              </b>
              <span className="small mono">
                {Math.floor(c.progress)}/{d.count}
              </span>
            </div>
            <ProgressBar value={c.progress} max={d.count} color={done ? 'var(--good)' : 'var(--teal)'} />
            <div className="row between" style={{ marginTop: 4 }}>
              <span className="tiny">
                Reward: {d.reward.cash ? `$${d.reward.cash} + ` : ''}
                {d.reward.xp} XP
              </span>
              <Button size="small" variant="gold" disabled={!done || c.claimed} onClick={() => act((w, fx) => claimChallenge(w, fx, c.id))}>
                {c.claimed ? 'Claimed ✓' : 'Claim'}
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function CollectionLog() {
  const w = useGame((s) => s.world!);
  const entries = Object.keys(w.progress.collection);
  const label = (k: string) => {
    if (k.startsWith('pet:')) {
      const p = petDef(k.slice(4));
      return p ? `${p.icon} ${p.name}` : k;
    }
    if (k.startsWith('vehicle:')) {
      const v = vehicleDef(k.slice(8));
      return v ? `${v.icon} ${v.name}` : k;
    }
    if (k.startsWith('prize:')) {
      const i = itemDef(k.slice(6));
      return i ? `${i.icon} ${i.name}` : k;
    }
    if (k.startsWith('lesson:')) return `📖 ${k.slice(7)}`;
    const i = itemDef(k);
    return i ? `${i.icon} ${i.name}` : k;
  };
  return (
    <Section title={`Collection log (${entries.length})`}>
      <p className="small muted">Everything you&apos;ve ever owned, adopted, won or discovered.</p>
      <div className="row wrap" style={{ gap: 6 }}>
        {entries.map((k) => (
          <span key={k} className="chip">
            {label(k)}
          </span>
        ))}
        {!entries.length && <span className="muted small">Nothing collected yet.</span>}
      </div>
    </Section>
  );
}

function HallOfFame() {
  const [list, setList] = useState<FameEntry[] | null>(null);
  useEffect(() => {
    getHallOfFame().then(setList);
  }, []);
  return (
    <Section title="⭐ Hall of Fame: best net worth on this device">
      {!list ? (
        <span className="muted">Loading…</span>
      ) : list.length === 0 ? (
        <span className="muted">Save a world to get on the board!</span>
      ) : (
        <ol className="fame-list">
          {list.slice(0, 15).map((e, i) => (
            <li key={e.worldId}>
              <span className="pixel">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`}</span>
              <b>{e.nickname}</b> <span className="muted small">({e.worldName}, {e.difficulty})</span>
              <b className="mono" style={{ marginLeft: 'auto' }}>
                {money(e.netWorth, { cents: false })}
              </b>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}

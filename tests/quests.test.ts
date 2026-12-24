import { describe, expect, it } from 'vitest';
import { createWorld, migrateWorld } from '@/game/world';
import { recordEvent } from '@/game/progress/events';
import { QUEST_BY_ID, STORY, currentStep, inTutorial, openCities } from '@/game/progress/quests';
import { ALL_JOBS, howToOpen } from '@/game/cityJobs';
import { STARTER } from '@/game/starter';
import { sameActivity } from '@/game/activities';
import { CITIES } from '@/world/cities';
import questData from '@/data/quests.json';
import type { Fx } from '@/game/effects';

const cur = (w: ReturnType<typeof createWorld>) => currentStep(w)?.step.id;

/** Finish a sim (or any activity) the way the game does: the save first, then the event. */
const played = (w: ReturnType<typeof createWorld>, fx: Fx, id: string, stars = 2) => {
  w.progress.activities[id] = { best: 80, stars, plays: 1, last: 0 };
  recordEvent(w, fx, { type: 'activityComplete', target: id, stars });
};
const go = (w: ReturnType<typeof createWorld>, fx: Fx, to: 'park' | 'new-york' | 'san-francisco') => {
  w.player.location = to;
  recordEvent(w, fx, { type: 'travel', target: to });
};
const fresh = (difficulty: 'entry' | 'advanced' = 'entry') => createWorld({ name: 'T', nickname: 'T', difficulty, seed: 1 });

describe('the opening', () => {
  it('goes café, bank, scooter, Loan Desk, New York in eleven steps', () => {
    const w = fresh();
    const fx: Fx = [];
    const seen = [cur(w)];
    const then = (f: () => void) => (f(), seen.push(cur(w)));
    then(() => recordEvent(w, fx, { type: 'move', value: 6 }));
    then(() => played(w, fx, 'corner-cafe-cash', 0)); // a bad first run still moves on
    then(() => recordEvent(w, fx, { type: 'enterBuilding', target: 'bank' }));
    then(() => recordEvent(w, fx, { type: 'openChecking' }));
    then(() => recordEvent(w, fx, { type: 'deposit' }));
    then(() => recordEvent(w, fx, { type: 'menu', target: 'phone' }));
    then(() => recordEvent(w, fx, { type: 'ownRide', target: 'scooter' }));
    then(() => recordEvent(w, fx, { type: 'rideVehicle', target: 'scooter' }));
    expect(w.progress.unlocked).not.toContain('new-york');
    then(() => played(w, fx, 'loan-desk', 0));
    expect(w.progress.unlocked).toContain('new-york');
    then(() => go(w, fx, 'new-york'));
    expect(inTutorial(w)).toBe(true);
    expect(seen).toEqual(['walk', 'cafe-sim', 'enter-bank', 'open-checking', 'deposit', 'phone', 'ride-buy', 'ride-on', 'park-sim', 'travel-ny', 'ny-sim']);
    played(w, fx, 'earnings-desk', 0);
    // Out of the tutorial, with the first lesson in the city it belongs to
    expect(inTutorial(w)).toBe(false);
    expect(cur(w)).toBe('buy-share');
    // Playing both of a city's sims opens the next one, not the first alone
    expect(w.progress.unlocked).not.toContain('san-francisco');
    played(w, fx, 'ipo-bell', 0);
    expect(w.progress.unlocked).toContain('san-francisco');
    expect(cur(w)).toBe('buy-share'); // the lesson is still to do
  });

  it('says how to open a closed city', () => {
    const w = fresh();
    expect(howToOpen(w, 'new-york')).toBe('Play The Loan Desk and Corner Café Cash Flow in the park to open New York.');
    expect(howToOpen(w, 'london')).toMatch(/one at a time/);
    played(w, [], 'loan-desk', 0);
    expect(howToOpen(w, 'new-york')).toBe('Play Corner Café Cash Flow in the park to open New York.');
  });

  it('leaves enough money for the scooter even after a poor first run', () => {
    const w = fresh();
    recordEvent(w, [], { type: 'move', value: 6 });
    played(w, [], 'corner-cafe-cash', 0);
    expect(w.finance.cash).toBeGreaterThanOrEqual(STARTER.ride.price + 20);
  });

  it('lets a player skip the scooter by going straight to the Loan Desk', () => {
    const w = fresh();
    w.progress.quests.active = [{ id: 'start-ride', step: 0, progress: 0 }];
    played(w, [], 'loan-desk', 1);
    expect(cur(w)).toBe('travel-ny');
  });

  it('skips what the player already did before being asked', () => {
    const w = fresh();
    const fx: Fx = [];
    recordEvent(w, fx, { type: 'menu', target: 'phone' });
    recordEvent(w, fx, { type: 'enterBuilding', target: 'bank' });
    recordEvent(w, fx, { type: 'openChecking' });
    expect(cur(w)).toBe('walk');
    played(w, fx, 'corner-cafe-cash');
    expect(cur(w)).toBe('deposit');
    recordEvent(w, fx, { type: 'deposit' });
    expect(cur(w)).toBe('ride-buy');
  });

  it('runs through every city once, with a lesson after each of the first three', () => {
    expect(STORY).toEqual(['start-cafe', 'start-bank', 'start-ride', 'start-portal', 'q5-invest', 'q4-sf', 'q6-goal', 'q9-london', 'q8-networth', 'q10-hk', 'q11-sg']);
    // A city is always open before the story sends you there
    const w = fresh();
    const sims: string[] = [];
    for (const id of STORY)
      for (const s of QUEST_BY_ID.get(id)!.steps) {
        if (s.goal.type === 'travel') expect(w.progress.unlocked, `${id} needs ${s.goal.target}`).toContain(s.goal.target);
        if (s.goal.type === 'activity') {
          sims.push(s.goal.target!);
          w.progress.activities[s.goal.target!] = { best: 0, stars: 0, plays: 1, last: 0 };
          openCities(w, []);
        }
      }
    expect(w.progress.unlocked).toHaveLength(6);
    // Both sims of every city are in the story
    expect(sims.sort()).toEqual(ALL_JOBS.map((j) => j.id).sort());
  });

  it('keeps the shopping trip as a side quest', () => {
    const w = fresh();
    w.progress.quests.active = [{ id: 'start-portal', step: 1, progress: 0 }];
    const fx: Fx = [];
    w.player.location = 'new-york';
    played(w, fx, 'earnings-desk');
    expect(w.progress.quests.active.map((a) => a.id)).toEqual(expect.arrayContaining(['q5-invest', 'q3b-starter']));
    expect(cur(w)).toBe('buy-share');
    expect(fx.some((e) => e.type === 'narwhal' && /Bucket Hat/.test(e.text))).toBe(false);
  });
});

describe('starter quest teaches riding', () => {
  it('goes from buying the scooter to riding it to hopping off, then the home', () => {
    const w = createWorld({ name: 'T', nickname: 'T', difficulty: 'entry', seed: 1 });
    const fx: Fx = [];
    w.progress.quests.active = [{ id: 'q3b-starter', step: 2, progress: 0 }];
    recordEvent(w, fx, { type: 'ownRide', target: 'scooter' });
    expect(cur(w)).toBe('starter-hop-on');
    recordEvent(w, fx, { type: 'rideVehicle', target: 'scooter' });
    expect(cur(w)).toBe('starter-drive');
    recordEvent(w, fx, { type: 'getOff' });
    expect(cur(w)).toBe('starter-home');
  });

  it('skips the riding steps for someone who already rode', () => {
    const w = createWorld({ name: 'T', nickname: 'T', difficulty: 'entry', seed: 1 });
    const fx: Fx = [];
    recordEvent(w, fx, { type: 'rideVehicle', target: 'x' });
    recordEvent(w, fx, { type: 'getOff' });
    w.progress.quests.active = [{ id: 'q3b-starter', step: 2, progress: 0 }];
    recordEvent(w, fx, { type: 'ownRide', target: 'scooter' });
    expect(cur(w)).toBe('starter-home');
  });
});

describe('older saves', () => {
  /** A save from the 13-quest opening. */
  const old = (active: [string, number][], completed: string[], unlocked = ['park']) => {
    const w = fresh();
    w.version = 3;
    w.progress.quests = { active: active.map(([id, step]) => ({ id, step, progress: 0 })), completed };
    w.progress.unlocked = unlocked as typeof w.progress.unlocked;
    return migrateWorld(w);
  };
  it('starts at the café if the player had only just begun', () => {
    expect(cur(old([['q1-welcome', 0]], []))).toBe('walk');
    expect(cur(old([['q1-welcome', 4]], []))).toBe('cafe-sim');
  });
  it('carries on at the bank, at the same step', () => {
    expect(cur(old([['q1b-portal', 1]], ['q1-welcome'], ['park', 'new-york']))).toBe('enter-bank');
    expect(cur(old([['q2-bank', 2]], ['q1-welcome', 'q1b-portal'], ['park', 'new-york']))).toBe('deposit');
    expect(cur(old([['q2-bank', 4]], ['q1-welcome', 'q1b-portal'], ['park', 'new-york']))).toBe('ride-buy');
  });
  it('keeps the shopping trip going beside the story', () => {
    const w = old([['q3b-starter', 6]], ['q1-welcome', 'q1b-portal', 'q2-bank'], ['park', 'new-york', 'san-francisco']);
    expect(w.progress.quests.active.find((a) => a.id === 'q3b-starter')?.step).toBe(6);
    expect(w.progress.quests.active[0].id).toBe('q5-invest');
  });
  it('never strands anyone: from every point of the old story the new one can be finished', () => {
    const chain: [string, number][] = [['q1-welcome', 6], ['q1b-portal', 3], ['q2-bank', 5], ['q3b-starter', 8], ['q4-sf', 2], ['q5-invest', 2], ['q6-goal', 2], ['q8-networth', 1], ['q9-london', 2], ['q10-hk', 2], ['q11-sg', 2]];
    chain.forEach(([id, steps], i) => {
      for (let s = 0; s < steps; s++) {
        const w = old([[id, s]], chain.slice(0, i).map((c) => c[0]));
        for (const st of w.progress.quests.active) expect(QUEST_BY_ID.has(st.id), `${id}/${s} left ${st.id}`).toBe(true);
        let guard = 0;
        while (currentStep(w)?.quest.onboarding && guard++ < 60) {
          const g = currentStep(w)!.step.goal;
          if (g.type === 'travel') {
            expect(w.progress.unlocked, `${id}/${s} sent to a locked ${g.target}`).toContain(g.target);
            w.player.location = g.target as typeof w.player.location;
          }
          if (g.type === 'activity') played(w, [], g.target!);
          else recordEvent(w, [], { type: g.type === 'enter' ? 'enterBuilding' : g.type === 'event' ? g.target! : g.type, target: g.type === 'event' ? undefined : g.target, value: 99 });
        }
        expect(w.progress.quests.completed, `${id}/${s}`).toContain('q11-sg');
        expect(w.progress.unlocked.length, `${id}/${s}`).toBe(6);
      }
    });
  });
  it('leaves someone who finished the old story alone', () => {
    const w = old([['side-explorer', 0]], ['q1-welcome', 'q1b-portal', 'q2-bank', 'q3b-starter', 'q4-sf', 'q5-invest', 'q6-goal', 'q8-networth', 'q9-london', 'q10-hk', 'q11-sg'], ['park', 'new-york', 'san-francisco', 'london', 'hong-kong', 'singapore']);
    expect(w.progress.quests.active.map((a) => a.id)).toEqual(['side-explorer']);
    expect(STORY.every((id) => w.progress.quests.completed.includes(id))).toBe(true);
  });
});

describe('legendary quests', () => {
  it('start silently, stay out of the main guide, and pay out their prize', async () => {
    const { startEpics, QUESTS } = await import('@/game/progress/quests');
    const outfits = (await import('@/data/shop/outfits.json')).default as { items: { id: string }[] };
    const w = createWorld({ name: 'T', nickname: 'T', difficulty: 'entry', seed: 3 });
    const fx: Fx = [];
    const guide = cur(w);
    startEpics(w, fx);
    expect(fx.filter((e) => e.type === 'narwhal').length).toBe(0);
    expect(cur(w)).toBe(guide);
    // Entry worlds don't get the Advanced-only career
    expect(w.progress.quests.active.some((a) => a.id === 'epic-wallstreet')).toBe(false);
    // Every prize exists as an outfit item
    for (const q of QUESTS.filter((x) => x.epic)) if (q.reward.item) expect(outfits.items.some((i) => i.id === q.reward.item)).toBe(true);
    // Finish the whole Learn course → Scholar completes with its hat
    w.progress.stats.lessonsRead = 24;
    recordEvent(w, fx, { type: 'move', value: 1 });
    expect(w.progress.quests.completed).toContain('epic-scholar');
    expect(w.assets.items.some((i) => i.itemId === 'scholar-cap')).toBe(true);
  });

  it('Advanced worlds get the Wall Street career', async () => {
    const { startEpics } = await import('@/game/progress/quests');
    const w = createWorld({ name: 'T', nickname: 'T', difficulty: 'advanced', seed: 4 });
    startEpics(w, []);
    expect(w.progress.quests.active.some((a) => a.id === 'epic-wallstreet')).toBe(true);
  });
});

describe('Narwhal cards name things that exist', () => {
  const steps = (questData.quests as unknown as { id: string; difficulty?: string; steps: { id: string; text: string; proText?: string; entryText?: string; say?: string[]; proSay?: string[]; entrySay?: string[]; goal: { type: string; target?: string } }[] }[]).flatMap((q) =>
    q.steps.map((s) => ({ q, s })),
  );
  const buildings = Object.values(CITIES).flatMap((c) => c.buildings);
  const renamed = buildings.filter((b) => b.pro?.name && b.pro.name !== b.name);

  it('every activity goal has a station to play in both modes', () => {
    for (const { q, s } of steps) {
      // Odd Jobs is the board by the fountain, not a station
      if (s.goal.type !== 'activity' || !s.goal.target || s.goal.target === '*' || s.goal.target === 'odd-jobs') continue;
      const t = s.goal.target;
      const pro = buildings.some((b) => b.stations.some((st) => sameActivity(st.activity, t)));
      const entry = buildings.some((b) => (b.entryStations ?? b.stations).some((st) => st.activity === t));
      expect(pro, `${q.id}/${s.id} advanced`).toBe(true);
      if (q.difficulty !== 'advanced') expect(entry, `${q.id}/${s.id} entry`).toBe(true);
    }
  });

  it('cards use the building name the player actually sees in their mode', () => {
    for (const { q, s } of steps) {
      const advanced = [s.proText ?? s.text, ...(s.proSay ?? s.say ?? [])].join(' ');
      const entry = q.difficulty === 'advanced' ? '' : [s.entryText ?? s.text, ...(s.entrySay ?? s.say ?? [])].join(' ');
      for (const b of renamed) {
        expect(advanced.includes(b.name), `${q.id}/${s.id} says ${b.name} in Advanced`).toBe(false);
        expect(entry.includes(b.pro!.name!), `${q.id}/${s.id} says ${b.pro!.name} in Entry`).toBe(false);
      }
    }
  });
});

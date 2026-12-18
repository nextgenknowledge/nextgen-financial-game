/** The Next card's one step, and FinPhone apps appearing as they're needed. */
import { describe, expect, it } from 'vitest';
import { createWorld } from '@/game/world';
import { servedKey } from '@/game/cityJobs';
import { careerStep, nextStep } from '@/game/progress/next';
import { QUEST_BY_ID } from '@/game/progress/quests';
import { appShown } from '@/ui/phone/reveal';
import type { WorldState } from '@/game/types';

const world = () => createWorld({ name: 'Next', nickname: 'Fin', difficulty: 'entry', seed: 7 });
const name = (c: string) => c;
const play = (w: WorldState, id: string) => (w.progress.activities[id] = { plays: 1, stars: 2, best: 1 } as WorldState['progress']['activities'][string]);
const noQuests = (w: WorldState) => {
  w.progress.quests.active = [];
};

describe('Next card', () => {
  it('a new player follows the tutorial quest first', () => {
    const w = world();
    const n = nextStep(w, 'park', name);
    expect(n?.kind).toBe('quest');
  });

  it('then the city career: play the sim, earn an edge, take it back, then a new city', () => {
    const w = world();
    noQuests(w);
    expect(careerStep(w, 'park', name)).toMatchObject({ activity: 'loan-desk' });
    play(w, 'loan-desk');
    const earn = careerStep(w, 'park', name)!;
    expect(['score-climber', 'run-the-bank']).toContain(earn.activity);
    expect(earn.text).toMatch(/^Earn an edge: get two stars in /);
    w.progress.stats['edge:bureau-access'] = 1;
    expect(careerStep(w, 'park', name)).toMatchObject({ activity: 'loan-desk', text: expect.stringMatching(/^Back to the Loan Desk/) });
    w.progress.stats['edge:bureau-access'] = 0;
    w.progress.stats[servedKey('loan-desk')] = 50;
    w.progress.unlocked.push('new-york');
    expect(careerStep(w, 'park', name)).toMatchObject({ activity: 'earnings-desk', city: 'new-york' });
  });

  it('a career step has an activity goal the gold line can follow', () => {
    const w = world();
    noQuests(w);
    const n = nextStep(w, 'park', name)!;
    expect(n.kind).toBe('career');
    expect(n.step.goal).toEqual({ type: 'activity', target: 'loan-desk' });
  });
});

describe('FinPhone apps appear as needed', () => {
  it('a new player sees the basics only', () => {
    const w = world();
    for (const id of ['bank', 'quests', 'map', 'learn', 'settings']) expect(appShown(w, id), id).toBe(true);
    for (const id of ['goals', 'portfolio', 'bills', 'news', 'credit']) expect(appShown(w, id), id).toBe(false);
  });

  it('a quest asking for an app shows it, and level 5 shows everything', () => {
    const w = world();
    w.progress.quests.active = [{ id: 'q6-goal', step: 0, progress: 0 }];
    expect(QUEST_BY_ID.get('q6-goal')).toBeTruthy();
    expect(appShown(w, 'goals')).toBe(true);
    const v = world();
    v.progress.level = 5;
    for (const id of ['goals', 'portfolio', 'bills', 'news', 'credit', 'badges']) expect(appShown(v, id), id).toBe(true);
  });
});

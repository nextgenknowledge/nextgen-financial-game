/** The Next card's one step, and FinPhone apps appearing as they're needed. */
import { describe, expect, it } from 'vitest';
import { createWorld } from '@/game/world';
import { leadJob, servedKey } from '@/game/cityJobs';
import { careerStep, nextStep } from '@/game/progress/next';
import { QUEST_BY_ID } from '@/game/progress/quests';
import { PAGE_OF, REVEALED, appShown } from '@/ui/phone/reveal';
import { QUESTS } from '@/game/progress/quests';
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

  it('then the city career: play both sims, earn an edge, take it back, then a new city', () => {
    const w = world();
    noQuests(w);
    expect(careerStep(w, 'park', name)).toMatchObject({ activity: 'loan-desk' });
    expect(leadJob(w, 'park').id).toBe('loan-desk');
    play(w, 'loan-desk');
    // The other sim comes before anything else, even an edge you hold
    w.progress.stats['edge:bureau-access'] = 1;
    expect(careerStep(w, 'park', name)).toMatchObject({ activity: 'corner-cafe-cash', city: 'park' });
    expect(leadJob(w, 'park').id).toBe('corner-cafe-cash');
    w.progress.stats['edge:bureau-access'] = 0;
    play(w, 'corner-cafe-cash');
    expect(leadJob(w, 'park').id).toBe('loan-desk');
    w.progress.stats['edge:bankers-word'] = 1;
    expect(careerStep(w, 'park', name)).toMatchObject({ activity: 'corner-cafe-cash', text: expect.stringMatching(/^Back to Corner Café Cash Flow/) });
    w.progress.stats['edge:bankers-word'] = 0;
    const earn = careerStep(w, 'park', name)!;
    expect(['score-climber', 'run-the-bank']).toContain(earn.activity);
    expect(earn.text).toMatch(/^Earn an edge: get two stars in /);
    w.progress.stats['edge:bureau-access'] = 1;
    expect(careerStep(w, 'park', name)).toMatchObject({ activity: 'loan-desk', text: expect.stringMatching(/^Back to the Loan Desk/) });
    w.progress.stats['edge:bureau-access'] = 0;
    w.progress.stats[servedKey('loan-desk')] = 50;
    w.progress.unlocked.push('new-york');
    expect(careerStep(w, 'park', name)).toMatchObject({ activity: 'earnings-desk', city: 'new-york' });
    play(w, 'earnings-desk');
    expect(careerStep(w, 'park', name)).toMatchObject({ activity: 'ipo-bell', city: 'new-york', title: 'A new sim' });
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
  it('either kind of sim brings out the leaderboard', () => {
    const w = world();
    expect(appShown(w, 'leaderboard')).toBe(false);
    play(w, 'corner-cafe-cash');
    expect(appShown(w, 'leaderboard')).toBe(true);
  });

  it('a new player sees the basics only', () => {
    const w = world();
    for (const id of ['bank', 'career', 'map', 'learn', 'settings']) expect(appShown(w, id), id).toBe(true);
    for (const id of ['goals', 'portfolio', 'bills', 'news', 'credit']) expect(appShown(w, id), id).toBe(false);
  });

  it('a quest asking for an app shows it, and level 5 shows everything', () => {
    const w = world();
    w.progress.quests.active = [{ id: 'q6-goal', step: 0, progress: 0 }];
    expect(QUEST_BY_ID.get('q6-goal')).toBeTruthy();
    expect(appShown(w, 'goals')).toBe(true);
    const v = world();
    v.progress.level = 5;
    for (const id of ['goals', 'portfolio', 'bills', 'news', 'credit']) expect(appShown(v, id), id).toBe(true);
  });

  it('keeps to eight apps, and every app a quest points at is one of them or a page inside one', () => {
    const apps = ['bank', 'career', 'bag', 'portfolio', 'map', 'leaderboard', 'learn', 'settings'];
    for (const id of REVEALED) expect(apps).toContain(id);
    for (const [app] of Object.values(PAGE_OF)) expect(apps).toContain(app);
    for (const s of QUESTS.flatMap((q) => q.steps)) if (s.appSpot) expect([...apps, ...Object.keys(PAGE_OF)], s.id).toContain(s.appSpot);
  });
});

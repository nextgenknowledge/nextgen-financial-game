# Activity audit (December 2026)

> **Update (December 2026):** the building-games rework retired every activity this audit covered
> except the jobs and Pitch Night, and deleted their code, question banks and data. The fixes
> below to rewards (`repeatFactor`, job shift steps, `STAKE_CAP`) still apply. The content work
> that was left is no longer needed: the games ask no questions.

All 124 activities were played through by 40 review bots (about 3 each), each one trying to learn
from it and to game it: farm money, replay the same answers, break the scoring. This page brings
their findings together: what was fixed straight away, and the content work that is left.

## The money glitch: what was going on

1. **Jobs had no limit.** A shift paid wages every time with no daily taper, and paid 50% even for a
   score of 0. Players could earn $600 to $1,400 a minute at Junior dev or Financial analyst.
2. **Every activity paid forever.** Repeat rewards tapered to 30% and then never stopped, so any
   memorised activity paid 45 to 160 FinBucks a minute, all day.
3. **Pitch Night (Advanced) staked real cash** on startups that paid back about 2x on average, with
   no cap.
4. Smaller leaks: Coding Cafe let you re-run a solved puzzle for more points (scores over 100), the
   change-making shift could pay twice, and delivery tips never tapered.

## Fixed in this pass

- **Daily reward steps** (`repeatFactor`, `src/game/progress/activities.ts`): full pay for the first
  2 plays of an activity a day, then 50%, 25%, then no FinBucks until tomorrow (XP at a quarter so
  practice still counts). Tickets taper the same way. An Advanced desk and the Entry activity it
  replaces share one allowance, so switching difficulty can't reset it. Scores are clamped to 0..100.
- **Jobs** (`src/game/finance/jobs.ts`): no pay under 1 star; 4 full-pay shifts a day across all
  jobs, then overtime at 50% and 25%, then no pay until tomorrow. The job board says how many
  full-pay shifts are left. A shift can only pay once even if its skill game reports twice.
- **Pitch Night**: at most $500 of real money riding on startups at once (`STAKE_CAP`), hit
  multiples lowered from 3-15x to 2-8x, double-submit guarded.
- **Delivery** tips taper with replays; the stale Resume button no longer replaces a live run.
- **Coding Cafe** scores each puzzle once, at its best.
- **Answers always in the same place**: every multiple-choice question is now shuffled when shown
  (`shuffleForDisplay` in `src/game/questions/engine.ts`, used by `QuestionView`), including 2-option
  questions and the ones desks build themselves (Deals, Accounting, Loan Compare, Currency Exchange,
  DCA, Rent vs Buy). Only a real "All of the above" style option stays last. The old rule pinned
  any question containing the word "both", so those were always answer A. Story choices shuffle
  too, and the VisualQuiz shuffle is now unbiased (Fisher-Yates).
- **Case desks** (`src/activities/kinds/cases/kit.tsx`): each step now picks its version
  independently, so runs mix versions instead of always being one of two fixed sets. Dials never
  start on (or next to) the answer.
- **Scoring exploits**: Fraud Ops "block everything" no longer scores 3 stars; Order Book gives no
  star for sitting out; Portfolio Lab can't lock in an all-zero portfolio.
- **Numeric answers on phones**: the answer box now opens a keyboard with a minus key, and the
  typographic minus is accepted.
- **Vehicle spawn**: in every city the parking spot sat on an arrival-plaza planter, so cars
  spawned stuck. Cars now park on the nearest clear ground. "Bring it here" also checks for clear
  ground (it used to drop the car into walls, water or even indoor rooms).

## Left to do

Nothing from this audit. The content items it listed (long right answers in case desks, fixed
scenarios, answers shown on screen, sort sets, small quiz pools and per-desk content bugs) all
belonged to activities the building games replaced. Playtest notes on the new games belong in a
fresh audit.

The per-activity reports in [docs/activity-audit/](activity-audit/) describe the old activities
and are kept for history.

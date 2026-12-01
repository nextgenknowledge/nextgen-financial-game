# Activity audit (December 2026)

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

## Left to do (content work)

These are about the questions themselves and need writing, not code:

- **The longest option is usually right** in the case desks (often 8/8 or 10/10 per activity).
  Rewrite wrong options to the same length as the right one. A content test that flags it would
  stop it coming back.
- **Only 2 versions per case step.** With the engine fix runs now mix them, but a third version per
  step, plus more numbers randomised from the seed, would stop memorising.
- **Fixed scenarios** with one best answer every time: Stress Test, Budget Planner, City Budget,
  Insurance Year, Credit Sim, Car Deal, Retirement Tower, Salary Negotiation, Start Early, Sovereign Fund
  (score shown before you commit), Fintech Lab (fixed
  seed), Loan Officer (applicants in a fixed risk order), Paycheck Decoder (error always in
  scenarios 2 and 4).
- **Answers shown on screen**: Impact Desk (Q3 bar, Q4 table), Commodities Q2, Retail Analyst Q3,
  Franchise Deal equity bar, DCA average cost, Night Market's customer estimate.
- **Sort sets**: hype-check's hype cards all start with a quote mark; duplicate cards; childish
  Entry cards (teddy bears, cupcakes); 1-star threshold of 50 on 2-bin sorts is reachable by
  guessing.
- **Smaller pools**: Entry quizzes for New York, Hong Kong, London and SF repeat about half their
  questions by the sixth play; profit-puzzle draws from a subset of hk-quiz's pool.
- **Content bugs** worth a quick pass: Concert Pricing face value mismatch, Crash Stories
  wording, Apartment Hunt roommate story, Cofounder Split story branches, Study Abroad exchange
  rate, Score Tanks card limits, Which Company cash figure, Tax Return ignores pretax 401(k).

The full per-activity reports, with file and line references, are in [docs/activity-audit/](activity-audit/)
(one file per group of about 3 activities). They describe the code before the fixes above.

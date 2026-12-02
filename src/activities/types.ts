import type { ActivityDef } from '@/game/content';
import type { Difficulty } from '@/game/types';
import type { ActivityResult, RewardOutcome } from '@/game/progress/activities';

export interface KindProps<P = Record<string, unknown>> {
  def: ActivityDef;
  params: P;
  difficulty: Difficulty;
  /** Call once when the round ends. */
  onFinish: (r: ActivityResult) => void;
  /** Review items shown on the results screen. */
  addReview?: (item: ReviewItem) => void;
  seed: number;
  /**
   * Simulation games: pay one finished run into the real game right away (so Play Again can
   * start the next run instantly) and get the stars and rewards back. Leaving then calls
   * onFinish with `paid` set, so nothing is paid twice.
   */
  payRun?: (r: ActivityResult) => RewardOutcome;
}

export interface ReviewItem {
  q: string;
  ok: boolean;
  answer: string;
  explanation: string;
}

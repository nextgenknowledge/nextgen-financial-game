/**
 * The building-games rework (December 2026): every quiz and old activity is being replaced by a
 * short simulation game per building, one city at a time. This file says which cities are done
 * and which old activities are retired. Stations for activities in cities that aren't done yet
 * show "Opening soon"; utility stations (accounts, shops, the garage…) always stay open.
 */
import type { LocationId } from './types';

/** Cities whose buildings all run their new games. The rest show "Opening soon". */
export const GAME_CITIES: LocationId[] = ['park', 'new-york', 'london', 'hong-kong', 'san-francisco', 'singapore'];

/** Old activities that a new game has replaced. They keep their saved progress but have no station. */
export const RETIRED = new Set<string>(['first-quiz', 'placement-test', 'park-quiz', 'myth-fact', 'car-deal', 'dealer-playbook', 'loan-officer', 'account-showdown', 'bank-teller', 'credit-sim', 'score-tanks', 'loot-box-lab', 'city-budget', 'vote-on-it', 'civics-sort', 'order-book', 'coin-catcher', 'market-memory', 'money-memory', 'rapid-fire', 'price-dash', 'vet-practice', 'pet-hustle', 'pet-budget', 'apartment-hunt', 'mortgage-math', 'travel-desk', 'spring-break', 'travel-budget', 'candle-predict', 'market-quiz', 'meme-stock', 'balance-sheet', 'valuation-desk', 'which-company', 'asset-sort', 'portfolio-challenge', 'dca-lab', 'beat-index', 'quiz-tower', 'crash-stories', 'newsroom', 'headline-hype', 'short-desk', 'investor-seat', 'hype-check', 'commodities', 'london-quiz', 'shrinkflation', 'grocery', 'retail-analyst', 'pay-later', 'dept-store', 'fx-dealing', 'change-counter', 'currency-exchange', 'bond-desk', 'study-abroad', 'rent-vs-buy', 'roommate-split', 'budget-planner', 'client-plans', 'first-year-out', 'subscription-purge', 'jars', 'futures-pit', 'hk-quiz', 'night-market', 'harbor-trading', 'tariff-shock', 'sneaker-flip', 'biz-structure', 'cofounder-split', 'cost-sort', 'accounting', 'money-trail', 'break-even', 'supply-chain', 'dim-sum-delivery', 'delivery-squeeze', 'franchise-deal', 'profit-puzzle', 'concert-pricing', 'lemonade-story', 'cyber-lab', 'fraud-ops', 'deepfake-desk', 'password-lab', 'tax-return', 'paycheck-decoder', 'side-hustle-tax', 'needs-wants', 'fintech-lab', 'first-paycheck', 'algo-backtest', 'coding-cafe', 'salary-negotiation', 'stock-options', 'venture-round', 'creator-economy', 'sf-quiz', 'offer-showdown', 'gig-or-job', 'college-roi', 'sovereign-fund', 'savings-garden', 'retirement-tower', 'portfolio-lab', 'summer-job', 'start-early', 'insurance-sim', 'claim-denied', 'stress-test', 'life-happens', 'emergency-fund', 'borrowing-booth', 'loan-signing', 'impact-desk', 'charity-check', 'sg-quiz', 'give-thousand']);

/** False for an activity station in a city whose games aren't ready yet. */
export function activityOpen(city: LocationId, activity: string | undefined): boolean {
  if (!activity) return true;
  return GAME_CITIES.includes(city);
}

/** Activity kinds that are the new simulation games (no questions: the money idea is the mechanic). */
export const GAME_KINDS = new Set<string>(['lifeIn60', 'roadTrip', 'runTheBank', 'scoreClimber', 'dropDay', 'mysteryRooms', 'mayor', 'scamSmash', 'compoundRunner', 'clawOfOdds', 'flipRoom', 'petHotel', 'landlord', 'backpacker', 'tradingFloor', 'fundManager', 'fantasyLeague', 'timeMachine', 'feedCheck', 'investorChair', 'marketSweep', 'saleDay', 'shopkeeper', 'exchangeRush', 'twinLives', 'budgetSurvival', 'nightRush', 'cargoCaptain', 'garageGlobal', 'ledgerDetective', 'dimSumDash', 'lemonadeEmpire', 'scamDefender', 'taxDayRush', 'conveyorChaos', 'freelancePuzzles', 'shipIt', 'shiftGames', 'moneyGarden', 'futureYou', 'disasterYear', 'rainyDayRun', 'debtKnockdown', 'impactMission']);

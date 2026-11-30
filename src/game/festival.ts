/**
 * Winter Festival: from 20 November to 6 January (the player's own calendar) the whole game dresses
 * up. Snow falls and settles in the park, New York, London and San Francisco (Hong Kong and
 * Singapore stay mild but get the lights), giant Christmas trees, string lights between the street
 * lamps, wreaths on doors and snowmen go up, and presents are hidden round every city to find.
 * Settings > Holiday decorations can switch it on or off by hand.
 */
import type { LocationId, WorldState } from './types';
import type { Fx } from './effects';
import { grantXp } from './progress/xp';

export type HolidaySetting = 'auto' | 'on' | 'off';

/** 20 November to 6 January, the same window as the home screen's holiday theme. */
export function inFestivalSeason(now = new Date()): boolean {
  const m = now.getMonth();
  const d = now.getDate();
  return (m === 10 && d >= 20) || m === 11 || (m === 0 && d <= 6);
}

/** On by the calendar, by the setting, or by ?season=winter / ?season=off in the address. */
export function festivalOn(setting: HolidaySetting = 'auto', now = new Date()): boolean {
  if (setting === 'on') return true;
  if (setting === 'off') return false;
  if (typeof window !== 'undefined') {
    const q = new URLSearchParams(window.location.search).get('season');
    if (q === 'winter') return true;
    if (q === 'off') return false;
  }
  return inFestivalSeason(now);
}

/** The real Santa tracker the Christmas Eve card links to (opened only when the player taps it). */
export const SANTA_TRACKER_URL = 'https://www.noradsanta.org/';

/** Christmas Eve (24 December, the player's own calendar), or ?santa=on in the address for testing. */
export function isChristmasEve(now = new Date()): boolean {
  if (typeof window !== 'undefined') {
    const q = new URLSearchParams(window.location.search).get('santa');
    if (q === 'on') return true;
    if (q === 'off') return false;
  }
  return now.getMonth() === 11 && now.getDate() === 24;
}

/** Places where it snows and the snow settles during the festival. */
export const SNOWY: LocationId[] = ['park', 'new-york', 'london', 'san-francisco'];

/** The festival year a December or early January date belongs to (Jan 2027 counts as 2026). */
export function festivalYear(now = new Date()): number {
  return now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
}

/** Presents hidden in each place. */
export const PRESENTS_PER_PLACE = 10;
export const PRESENT_REWARD = { cash: 5, xp: 10 };
export const PRESENT_SET_BONUS = { cash: 50, xp: 50 };

const giftKey = (year: number, city: LocationId, i: number) => `gift:${year}:${city}:${i}`;

export function presentFound(w: WorldState, city: LocationId, i: number, now = new Date()): boolean {
  return w.progress.flags[giftKey(festivalYear(now), city, i)] === true;
}

export function presentsFound(w: WorldState, city: LocationId, now = new Date()): number {
  let n = 0;
  for (let i = 0; i < PRESENTS_PER_PLACE; i++) if (presentFound(w, city, i, now)) n++;
  return n;
}

/** Open present `i` in `city`: a little money and XP, and a bonus for finding them all. */
export function openPresent(w: WorldState, fx: Fx, city: LocationId, i: number, cityName: string, now = new Date()): boolean {
  if (i < 0 || i >= PRESENTS_PER_PLACE || presentFound(w, city, i, now)) return false;
  w.progress.flags[giftKey(festivalYear(now), city, i)] = true;
  w.finance.cash += PRESENT_REWARD.cash;
  grantXp(w, fx, PRESENT_REWARD.xp);
  const n = presentsFound(w, city, now);
  fx.push({ type: 'sfx', name: 'coin' });
  if (n === PRESENTS_PER_PLACE) {
    w.finance.cash += PRESENT_SET_BONUS.cash;
    grantXp(w, fx, PRESENT_SET_BONUS.xp);
    fx.push({ type: 'confetti' });
    fx.push({ type: 'toast', text: `Every present in ${cityName} found! Bonus +$${PRESENT_SET_BONUS.cash}`, icon: '🎁', tone: 'gold' });
  } else {
    fx.push({ type: 'toast', text: `Present found! +$${PRESENT_REWARD.cash} (${n}/${PRESENTS_PER_PLACE} in ${cityName})`, icon: '🎁', tone: 'gold' });
  }
  return true;
}

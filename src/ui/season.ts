'use client';
import { useEffect, useState } from 'react';

/*
 * The winter holiday theme for the home screen: snow, a lit tree, Narwhal in a hat and scarf, and
 * a music-box tune. It switches itself on for the holiday season. Add ?season=winter to the address
 * to see it any time of year, or ?season=off to turn it off.
 */

/** 20 November to 6 January. */
export function isHolidaySeason(now: Date = new Date()): boolean {
  const m = now.getMonth();
  const d = now.getDate();
  return (m === 10 && d >= 20) || m === 11 || (m === 0 && d <= 6);
}

export function useHoliday(): boolean {
  // Off until mounted, so the server-rendered page and the first client render agree
  const [on, setOn] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('season');
    setOn(q === 'winter' ? true : q === 'off' ? false : isHolidaySeason());
  }, []);
  return on;
}

'use client';
import { useEffect, useMemo } from 'react';
import { useUI } from '@/store/ui';
import { useGame, act } from '@/store/game';
import { recordEvent } from '@/game/progress/events';
import { hourOf } from '@/engine/Sky';
import { playSfx } from '@/engine/audio';
import { BANK_PAGES, BankApp } from './apps/BankApp';
import { PortfolioApp } from './apps/PortfolioApp';
import { BagApp } from './apps/BagApp';
import { CareerApp } from './apps/CareerApp';
import { LeaderboardApp } from './apps/LeaderboardApp';
import { AdminApp } from './apps/AdminApp';
import { LEADERBOARD_URL } from '../leaderboard';
import { xpForLevel } from '@/game/progress/xp';
import { titleOf } from '@/game/progress/title';
import { toClaim } from '@/game/progress/challenges';
import { netWorth } from '@/game/finance/netWorth';
import { monthLabel } from '@/game/world';
import { shortMoney } from '../format';
import { PAGE_OF, shownApps } from './reveal';
import { openStreakCalendar } from '../hud/Streak';
import { dayKey, liveStreak } from '@/game/progress/streak';

interface AppDef {
  id: string;
  name: string;
  icon: string;
  color: string;
}

/** The whole phone: keep it to these eight. Anything new belongs inside one of them. */
export const APPS: AppDef[] = [
  { id: 'bank', name: 'Bank', icon: '🏦', color: '#2ebaba' },
  { id: 'career', name: 'Career', icon: '💼', color: '#ff8a3d' },
  { id: 'bag', name: 'My Stuff', icon: '🎒', color: '#8a5cf6' },
  { id: 'portfolio', name: 'Investing', icon: '💹', color: '#2f6bdb' },
  { id: 'map', name: 'Map', icon: '🗺️', color: '#2f9a6a' },
  // Hidden until the team's sheet is connected (docs/LEADERBOARD.md)
  ...(LEADERBOARD_URL ? [{ id: 'leaderboard', name: 'Leaderboard', icon: '🏆', color: '#c9952a' }] : []),
  { id: 'learn', name: 'Learn', icon: '📚', color: '#8a3f2e' },
  { id: 'settings', name: 'Settings', icon: '⚙️', color: '#7a7f8f' },
];
/** Team only, opened from Settings. */
const ADMIN: AppDef = { id: 'admin', name: 'Admin', icon: '🔑', color: '#1b2030' };

export function Phone({ app: asked, arg: sub }: { app?: string; arg?: string }) {
  // Goals, Bills, News and the like are pages inside an app now (./reveal.ts)
  const page = asked ? PAGE_OF[asked] : undefined;
  const app = page ? page[0] : asked;
  const arg = page ? page[1] : sub;
  const bankPage = app === 'bank' ? BANK_PAGES.find((p) => p.id === arg) : undefined;
  const close = useUI((s) => s.close);
  const open = useUI((s) => s.open);
  // Apps appear as the player first needs them (./reveal.ts)
  const shown = useGame((s) => shownApps(s.world!, APPS.map((a) => a.id)).join(','));
  const claimable = useGame((s) => toClaim(s.world!));

  useEffect(() => {
    if (app)
      act((d, fx) => {
        recordEvent(d, fx, { type: 'menu', target: app });
        // A page counts as opened under its own name too, for quests that ask for it
        if (arg && arg !== app) recordEvent(d, fx, { type: 'menu', target: arg });
        delete d.progress.flags[`appNew:${app}`];
      });
  }, [app, arg]);
  const isNew = useGame((s) => Object.keys(s.world!.progress.flags).filter((k) => k.startsWith('appNew:') && s.world!.progress.flags[k]).join(','));

  const go = (id: string) => {
    playSfx('pop');
    if (id === 'learn') return open({ type: 'learn' });
    if (id === 'map') return open({ type: 'map' });
    if (id === 'settings') return open({ type: 'settings' });
    open({ type: 'phone', app: id });
  };

  const def = app === 'admin' ? ADMIN : APPS.find((a) => a.id === app);
  const t = useGame((s) => s.world!.time.t);
  const h = hourOf(t);
  const clock = `${Math.floor(h) % 12 || 12}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
  // Escape closes the phone (it isn't a modal, so it handles this itself)
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [close]);
  return (
    <div className="finphone-dock">
      <div className="modal finphone" role="dialog" aria-label="FinPhone">
        <div className="fp-top">
          <span className="fp-speaker" />
        </div>
        <div className="fp-status">
          <span>{clock}</span>
          <span>FinPhone</span>
          <span className="fp-battery" aria-hidden="true">
            <span />
          </span>
        </div>
        <div className="fp-bar">
          {app ? (
            <button className="fp-back" onClick={() => (playSfx('click'), open(bankPage ? { type: 'phone', app: 'bank' } : { type: 'phone' }))} aria-label={bankPage ? 'Back to Bank' : 'All apps'}>
              ◀
            </button>
          ) : (
            <span className="fp-back placeholder" />
          )}
          <b className="fp-title">{bankPage ? `${bankPage.icon} ${bankPage.name}` : def ? `${def.icon} ${def.name}` : 'Home'}</b>
          <button className="fp-close" onClick={() => (playSfx('click'), close())} aria-label="Close FinPhone">
            ✕
          </button>
        </div>
      <div className="phone-screen">
        {!app && <PhoneProfile />}
        {!app && (
          <div className="app-grid">
            {APPS.filter((a) => shown.split(',').includes(a.id)).map((a) => (
              <button key={a.id} className="app-icon" data-app={a.id} onClick={() => go(a.id)}>
                <span className="app-tile" style={{ background: a.color }}>
                  {a.icon}
                  {a.id === 'career' && claimable > 0 && <span className="app-badge">{claimable}</span>}
                  {isNew.split(',').includes(`appNew:${a.id}`) && <span className="app-new">New</span>}
                </span>
                <span className="app-name">{a.name}</span>
              </button>
            ))}
          </div>
        )}
        {app === 'bank' && <BankApp page={bankPage?.id} />}
        {app === 'portfolio' && <PortfolioApp key={arg} tab={arg} />}
        {app === 'bag' && <BagApp tab={arg} />}
        {app === 'career' && <CareerApp tab={arg} />}
        {app === 'leaderboard' && <LeaderboardApp />}
        {app === 'admin' && <AdminApp />}
      </div>
        <button className="fp-home" onClick={() => (playSfx('click'), app ? open({ type: 'phone' }) : close())} aria-label={app ? 'Home' : 'Close FinPhone'} />
      </div>
    </div>
  );
}

/* Top of the phone's home screen: level and XP, happiness, net worth and the date
   (these used to sit on the main screen). */
function PhoneProfile() {
  const w = useGame((s) => s.world!);
  const open = useUI((s) => s.open);
  const nw = useMemo(() => netWorth(w).total, [w]);
  const { level, xp } = w.progress;
  const lo = xpForLevel(level);
  const hi = xpForLevel(level + 1);
  const happy = w.player.happiness;
  const streak = w.progress.streak ? liveStreak(w.progress.streak, dayKey()) : 0;
  return (
    <div className="fp-profile">
      <div className="fp-profile-top">
        <span className="fp-lvl">{level}</span>
        <div className="fp-profile-text">
          <button type="button" className="fp-name" title="Change your nickname" onClick={() => open({ type: 'settings' })}>
            <b>{w.nickname}</b> <span aria-hidden="true">✏️</span>
          </button>
          <span>
            {titleOf(w).name}, {monthLabel(w.time.month)}
          </span>
        </div>
      </div>
      <div className="fp-stat">
        <span>XP</span>
        <span className="fp-meter">
          <span style={{ width: `${Math.max(0, Math.min(100, ((xp - lo) / (hi - lo)) * 100))}%`, background: 'var(--px-gold, #f2c94c)' }} />
        </span>
        <span className="fp-num">
          {xp - lo}/{hi - lo}
        </span>
      </div>
      <div className="fp-stat" title="Above 70 boosts XP!">
        <span>Happy</span>
        <span className="fp-meter">
          <span style={{ width: `${happy}%`, background: happy >= 70 ? 'var(--good)' : happy >= 40 ? 'var(--gold)' : 'var(--bad)' }} />
        </span>
        <span className="fp-num">{happy}</span>
      </div>
      <div className="fp-row">
        <button className="fp-networth" onClick={() => (playSfx('pop'), open({ type: 'phone', app: 'networth' }))}>
          <span>Net worth</span>
          <b className={nw < 0 ? 'bad' : ''}>{shortMoney(nw)}</b>
        </button>
        <button className="fp-networth fp-streak" title="Daily streak and XP calendar" onClick={() => (playSfx('pop'), openStreakCalendar())}>
          <span>Streak</span>
          <b>🔥 {streak}</b>
        </button>
      </div>
    </div>
  );
}

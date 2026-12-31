'use client';
import { COMPETE_URL, loadContest, useContest } from '@/compete/contest';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useUI } from '@/store/ui';
import { playMusic, playSfx, unlockAudio } from '@/engine/audio';
import { Button, FIN_LOGO, FIN_LOGO_CUT, ORG_LOGO, NARWHAL_SHEET } from '../common';
import { SettingsModal } from '../SettingsModal';
import { listWorlds, loadWorld, saveWorld } from '@/save/db';
import type { WorldMeta } from '@/save/format';
import { createWorld } from '@/game/world';
import { startWorld } from '../startWorld';
import { NewGameFlow } from './NewGame';
import playerStats from '@/data/players.json';
import { isIOS, isStandalone } from '../viewport';
import { money, timeAgo } from '../format';
import { TitleNarwhal } from './TitleNarwhal';
import { useHoliday } from '../season';
import { LoadingBackdrop } from '../loading/LoadingBackdrop';
import type { Mood } from '@/game/effects';

/** NextGen Knowledge's website. Only ever opened by the player clicking the logo; the game itself never goes online. */
export const ORG_SITE = 'https://nextgenknowledge.org';

/** The daytime city behind the start screens (Load Saved Game, Credits), snowy in the holidays. */
export function SkyBackdrop() {
  return (
    <div className="day-backdrop">
      <LoadingBackdrop />
    </div>
  );
}

/** "NextGen Knowledge presents" with the org logo, then the title. Click to skip. */
export function IntroScreen() {
  const setScreen = useUI((s) => s.setScreen);
  useEffect(() => {
    const t = setTimeout(() => setScreen('title'), 3300);
    return () => clearTimeout(t);
  }, [setScreen]);
  return (
    <div className="screen intro-day" onClick={() => setScreen('title')} style={{ cursor: 'pointer' }}>
      <LoadingBackdrop />
      <div className="intro-org">
        <div className="presents">NextGen Knowledge presents</div>
        <img src={ORG_LOGO} alt="NextGen Knowledge" />
      </div>
    </div>
  );
}

/** All-time player count as a little scoreboard whose digits roll into place. */
const TIP_KEY = 'fincity-home-screen-tip';

/**
 * On an iPhone or iPad in Safari: how to add Fin City to the Home Screen, where it opens full
 * screen with no address bar or tab bar over the game. Shown until it's closed.
 */
function HomeScreenTip() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    let closed = false;
    try {
      closed = localStorage.getItem(TIP_KEY) === 'closed';
    } catch {
      /* private browsing: just show it */
    }
    setShow(isIOS() && !isStandalone() && !closed);
  }, []);
  if (!show) return null;
  return (
    <div className="st-install" role="note">
      <span className="st-install-text">
        <b>Play full screen:</b> tap{' '}
        <svg className="st-install-share" viewBox="0 0 20 24" width="14" height="17" aria-label="Share">
          <path d="M10 2v13M5.5 6.5 10 2l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M6.5 10H3v12h14V10h-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
        </svg>{' '}
        Share, then <b>Add to Home Screen</b>.
      </span>
      <button
        type="button"
        className="st-install-close"
        aria-label="Close this tip"
        onClick={() => {
          setShow(false);
          try {
            localStorage.setItem(TIP_KEY, 'closed');
          } catch {
            /* nothing to remember it in */
          }
        }}
      >
        ×
      </button>
    </div>
  );
}

function PlayerCount({ n }: { n: number }) {
  const [rolled, setRolled] = useState(false);
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setRolled(true);
      return;
    }
    const t = setTimeout(() => setRolled(true), 1300);
    return () => clearTimeout(t);
  }, []);
  const text = n.toLocaleString('en-US');
  let col = 0;
  return (
    <div className="st-players">
      <span className="sr-only">{text} players so far</span>
      <span className="st-players-digits" aria-hidden>
        {text.split('').map((ch, i) => {
          if (ch === ',') return <span key={i} className="st-players-sep">,</span>;
          const d = Number(ch);
          const delay = col++ * 0.15;
          return (
            <span key={i} className="st-players-d">
              <span className="st-players-strip" style={{ transform: `translateY(-${rolled ? (d + 10) * 1.25 : 0}em)`, transitionDelay: `${delay}s` }}>
                {'01234567890123456789'.split('').map((x, j) => (
                  <span key={j}>{x}</span>
                ))}
              </span>
            </span>
          );
        })}
      </span>
      <span className="st-players-label" aria-hidden>
        <span className="st-players-live">
          <span className="st-players-dot" />
          Live
        </span>
        Players so far
      </span>
    </div>
  );
}

type MenuItem = { label: string; hint?: string; color: 'yellow' | 'blue' | 'cyan' | 'lime' | 'navy'; action: () => void };

export function TitleScreen() {
  const setScreen = useUI((s) => s.setScreen);
  const pushToast = useUI((s) => s.pushToast);
  const [settings, setSettings] = useState(false);
  const [newGame, setNewGame] = useState(false);
  const [worlds, setWorlds] = useState<WorldMeta[]>([]);
  const [selected, setSelected] = useState(0);
  const [ready, setReady] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  // The winter holiday theme (snow, a lit tree, a music-box tune) for the holiday season
  const holiday = useHoliday();
  const holidayRef = useRef(holiday);
  const musicOn = useRef(false);
  useEffect(() => {
    holidayRef.current = holiday;
    if (musicOn.current) playMusic(holiday ? 'winter' : 'title');
  }, [holiday]);
  // Building a 3D town takes a moment and blocks the page; draw the menu first, then start it
  const [show3d, setShow3d] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow3d(true), 400);
    return () => clearTimeout(t);
  }, []);
  // Narwhal hops whenever the highlighted button changes, and talks for a moment on arrival
  const [hop, setHop] = useState(0);
  const [greeting, setGreeting] = useState(true);
  useEffect(() => {
    setGreeting(true);
    const t = setTimeout(() => setGreeting(false), 2600);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    // Browsers only allow audio after a gesture; start music on the first click. iOS Safari only
    // counts touchend and click as gestures, so listen for those too.
    const events = ['pointerdown', 'touchend', 'click', 'keydown'] as const;
    const start = () => {
      const ok = unlockAudio();
      playMusic(holidayRef.current ? 'winter' : 'title');
      musicOn.current = true;
      if (ok) events.forEach((ev) => window.removeEventListener(ev, start));
    };
    events.forEach((ev) => window.addEventListener(ev, start));
    return () => events.forEach((ev) => window.removeEventListener(ev, start));
  }, []);

  useEffect(() => {
    listWorlds()
      .then(setWorlds)
      .catch(() => setWorlds([]));
  }, []);

  const last = worlds[0] ?? null;
  const menu = useMemo(() => {
    const items: MenuItem[] = [];
    if (last) {
      items.push({
        label: 'Continue',
        hint: last.name,
        color: 'lime',
        action: async () => {
          const w = await loadWorld(last.id).catch(() => null);
          if (w) startWorld(w);
          else pushToast({ text: "Couldn't open that game.", tone: 'bad' });
        },
      });
    }
    items.push({ label: 'New Game', color: 'yellow', action: () => setNewGame(true) });
    items.push({ label: 'Load Saved Game', hint: worlds.length ? `${worlds.length} saved` : undefined, color: 'blue', action: () => setScreen('worlds') });
    items.push({ label: 'Settings', color: 'cyan', action: () => setSettings(true) });
    items.push({ label: 'Credits', color: 'navy', action: () => setScreen('credits') });
    return items;
  }, [last, worlds.length, setScreen, pushToast]);

  const index = Math.min(selected, menu.length - 1);
  useEffect(() => setHop((h) => h + 1), [index]);
  const overlay = settings || newGame;

  // Arrow keys (or W/S) move, Enter picks.
  useEffect(() => {
    if (overlay) return;
    const h = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        playSfx('click');
        setSelected((i) => (Math.min(i, menu.length - 1) + 1) % menu.length);
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        playSfx('click');
        setSelected((i) => (Math.min(i, menu.length - 1) - 1 + menu.length) % menu.length);
      } else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        playSfx('pop');
        menu[index]?.action();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [overlay, menu, index]);

  return (
    <div className={`screen start-screen hs hs-narwhal hs-stage hs-retro${holiday ? ' hs-winter' : ''}${ready ? ' hs-ready' : ''}`}>
      <div className="hs-bg" aria-hidden>
        <div className="hs-sky" />
        {show3d && <TitleNarwhal winter={holiday} anchor={anchor} mood={MOODS[menu[index]?.label] ?? 'confident'} hop={hop} talking={greeting} onReady={() => setReady(true)} />}
      </div>
      <div className="hs-shade" aria-hidden />
      {/* The player count sits on the ground right under Narwhal's island */}
      {playerStats.players > 0 && (
        <div className="hs-anchor" ref={anchor}>
          <PlayerCount n={playerStats.players} />
        </div>
      )}

      <header className="hs-top">
        <a className="hs-org" href={ORG_SITE} target="_blank" rel="noopener noreferrer" title="Visit NextGen Knowledge (opens nextgenknowledge.org in a new tab)">
          <img src={ORG_LOGO} alt="" draggable={false} />
          <span>
            <span className="hs-org-kicker">A game by</span>
            <span className="hs-org-name">NextGen Knowledge</span>
          </span>
        </a>
        <CompeteBanner />
      </header>

      <section className="hs-main">
        <h1 className="hs-logo-wrap">
          <img className="hs-logo" src={FIN_LOGO_CUT} alt="Fin City" draggable={false} />
        </h1>
        <p className="hs-bubble">
            {last ? (
              <>
                {holiday ? 'Happy holidays' : 'Welcome back'}, <b>{last.nickname || 'friend'}</b>! Ready to keep building your fortune?
              </>
            ) : (
              <>
                Hi, I&apos;m <b>Narwhal</b>!{holiday ? ' Happy holidays!' : ''} Want to travel the world and learn to make your money grow?
              </>
            )}
          </p>
        <HomeScreenTip />
        {!newGame && (
          <div className="hs-menu" role="menu">
            {menu.map((item, i) => {
              const save = item.label === 'Continue' ? last : null;
              return (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  className={`hs-item${save ? ' hs-save' : ''}${item.label === 'New Game' && !last ? ' hs-primary' : ''}${i === index ? ' on' : ''}`}
                  onMouseEnter={() => setSelected(i)}
                  onFocus={() => setSelected(i)}
                  onClick={() => {
                    playSfx('pop');
                    unlockAudio();
                    item.action();
                  }}
                >
                  {save ? (
                    <>
                      <span className="hs-thumb">{save.thumbnail ? <img src={save.thumbnail} alt="" /> : <img src={FIN_LOGO} alt="" className="hs-thumb-logo" />}</span>
                      <span className="hs-save-text">
                        <span className="hs-save-kicker">Continue</span>
                        <span className="hs-save-name">{save.name}</span>
                        <span className="hs-save-stats">
                          Level {save.level} · {money(save.netWorth)} · {timeAgo(save.lastPlayed)}
                        </span>
                      </span>
                      <span className="hs-go" aria-hidden>
                        ▶
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="hs-label">{item.label}</span>
                      {item.hint && <span className="hs-hint">{item.hint}</span>}
                    </>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      <footer className="hs-foot">
        <span className="hs-links">
          Your game saves on this device · <a href={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/about/`}>About</a> · <a href={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/privacy/`}>Privacy</a> · <a href={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/terms/`}>Terms</a> · <a href={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/accessibility/`}>Accessibility</a>
        </span>
      </footer>
      {newGame && (
        <NewGameFlow
          onCancel={() => setNewGame(false)}
          onCreate={async (opts) => {
            const w = createWorld(opts);
            await saveWorld(w, null).catch(() => {});
            startWorld(w);
          }}
        />
      )}
      {settings && <SettingsModal onClose={() => setSettings(false)} />}
    </div>
  );
}

/** Narwhal's face for each menu button. */
const MOODS: Record<string, Mood> = { Continue: 'hyped', 'New Game': 'hyped', 'Load Saved Game': 'confident', Settings: 'skeptical', Credits: 'talking' };

export function CreditsScreen() {
  const setScreen = useUI((s) => s.setScreen);
  return (
    <div className="screen">
      <SkyBackdrop />
      <div className="screen-inner" style={{ maxWidth: 760 }}>
        <div className="panel" style={{ padding: '1.6rem', color: 'var(--ink)' }}>
          <div className="row between">
            <h1 className="pixel" style={{ margin: 0 }}>Credits</h1>
            <Button onClick={() => setScreen('title')}>← Back</Button>
          </div>
          <div className="row" style={{ gap: '1.2rem', margin: '1rem 0', flexWrap: 'wrap' }}>
            <a href={ORG_SITE} target="_blank" rel="noopener noreferrer" title="nextgenknowledge.org">
              <img src={ORG_LOGO} alt="NextGen Knowledge" style={{ width: 220, borderRadius: 12, display: 'block' }} />
            </a>
            <img src={FIN_LOGO} alt="Fin City" style={{ width: 150 }} />
          </div>
          <p>
            <b>Fin City</b> is made by <b>NextGen Knowledge</b>, a student-led organization teaching financial literacy to
            kids and teens.
          </p>
          <div className="credits-team">
            <b>Created by</b>
            <dl>
              <dt>Lead Developer</dt>
              <dd>Esh Bompali</dd>
              <dt>Supervisor</dt>
              <dd>Svar Patel</dd>
            </dl>
          </div>
          <div className="row" style={{ alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap' }}>
            <img src={NARWHAL_SHEET} alt="NextGen Narwhal character sheet" style={{ width: 300, borderRadius: 12, border: '3px solid var(--ink)' }} />
            <div className="col grow" style={{ minWidth: 220 }}>
              <b>Starring NextGen Narwhal</b>
              <span className="muted">Your guide to money, markets and everything in between.</span>
              <b style={{ marginTop: '0.6rem' }}>Built with</b>
              <span className="muted small">
                Next.js, React, three.js, React Three Fiber, drei, Zustand, immer and idb (all MIT). Fonts: Nunito and
                Montserrat (SIL Open Font License), bundled locally. All 3D models and sound effects are
                generated in code for this game; the background music comes from the team&apos;s earlier NextGen
                Financial Hub game, and the holiday tune on the home screen is an original piece played live in code. See CREDITS.md for full details.
              </span>
              <b style={{ marginTop: '0.6rem' }}>Privacy</b>
              <span className="muted small">
                No game accounts, no ads, no chat. Your worlds are saved only in this browser. The Trading Competition is a separate page: if you enter it for a prize, it asks for your full name and a phone number or email (and a parent&apos;s for under 18s) so the team can reach winners, and keeps them only until the prizes are paid. The live site uses Google Analytics to count visits and game milestones, like finishing a first quiz, but never your nickname, world name or answers. Your nickname, level and net worth appear on the online leaderboard as you play. You can turn that off any time in the FinPhone Leaderboard app.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Top right of the home screen: the trading competition (its own page, opened in a new tab). */
function CompeteBanner() {
  const state = useContest((s) => s.state);
  useEffect(() => loadContest(), []);
  if (state === 'closed') return null;
  return (
    <a className="hs-compete" href={COMPETE_URL} target="_blank" rel="noopener" title="The Fin City Trading Competition (opens in a new tab)">
      <span className="hs-compete-icon" aria-hidden>
        📈
      </span>
      <span>
        <span className="hs-compete-title">Trading Competition</span>
        <span className="hs-compete-sub">{state === 'open' ? 'Win a share of $300. Play now' : 'Win a share of $300. Coming soon'}</span>
      </span>
    </a>
  );
}

'use client';
/**
 * Fin City Competition Manager (fincity.dev/compete/admin): the team's private page for the
 * trading competition, installable as an app. Cloudflare Access signs organizers in; the server
 * also checks the email against ORGANIZER_EMAILS, so the page is useless to anyone else. Shows
 * the overview, every entry with contact details, each player's runs and trades, entries that
 * need a look, the winners and their prize status, and the contest dates.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import './manager.css';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const API = `${BASE}/api/compete/organizer`;

interface Entrant {
  id: string;
  rank: number | null;
  nickname: string;
  fullName: string | null;
  contact: string | null;
  age: number;
  ageGroup: string;
  parentName: string | null;
  parentContact: string | null;
  parentOk: boolean;
  best: number | null;
  bestAt: number | null;
  bestRun: string | null;
  runs: number;
  browsers: number;
  disqualified: boolean;
  dqReason: string | null;
  prizeStatus: string;
  joinedAt: number;
  contactsDeleted: boolean;
}

interface Overview {
  signups: number;
  runs: number;
  runsToday: number;
  playing: number;
  players: number;
  under13: number;
  disqualified: number;
  top: { nickname: string; ret: number } | null;
  start: number | null;
  end: number | null;
  now: number;
}

interface Flag {
  kind: string;
  who: string[];
  detail: string;
}

type Tab = 'overview' | 'entries' | 'flags' | 'winners' | 'dates';
const TABS: [Tab, string][] = [
  ['overview', 'Overview'],
  ['entries', 'Everyone who entered'],
  ['flags', 'Needs a look'],
  ['winners', 'Winners'],
  ['dates', 'Contest dates'],
];
const STATUSES = ['not contacted', 'contacted', 'confirmed', 'paid'];
const pct = (x: number | null | undefined) => (x === null || x === undefined ? '--' : `${x >= 0 ? '+' : ''}${(x * 100).toFixed(2)}%`);
const when = (t: number | null | undefined) => (t ? new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '--');
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

async function get<T>(route: string): Promise<T> {
  const r = await fetch(`${API}/${route}`, { credentials: 'same-origin', cache: 'no-store' });
  if (r.status === 403 || r.redirected) throw new Error('signin');
  if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? `Error ${r.status}`);
  return r.json() as Promise<T>;
}

async function post<T>(route: string, body: unknown): Promise<T> {
  const r = await fetch(`${API}/${route}`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(data.error ?? `Error ${r.status}`);
  return data;
}

export function Manager() {
  const [email, setEmail] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);
  const [tab, setTab] = useState<Tab>('overview');
  const [test, setTest] = useState(false);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [entrants, setEntrants] = useState<Entrant[]>([]);
  const [flags, setFlags] = useState<Flag[]>([]);
  const [player, setPlayer] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [toast, setToast] = useState('');

  const q = `test=${test ? 1 : 0}`;
  const refresh = useCallback(async () => {
    try {
      const [o, e, f] = await Promise.all([get<Overview>(`overview?${q}`), get<{ entrants: Entrant[] }>(`entrants?${q}`), get<{ flags: Flag[] }>(`flags?${q}`)]);
      setOverview(o);
      setEntrants(e.entrants);
      setFlags(f.flags);
      setErr('');
    } catch (x) {
      if ((x as Error).message === 'signin') setDenied(true);
      else setErr((x as Error).message);
    }
  }, [q]);

  useEffect(() => {
    get<{ email: string }>('me')
      .then((m) => setEmail(m.email))
      .catch(() => setDenied(true));
  }, []);

  useEffect(() => {
    if (!email) return;
    refresh();
    const id = setInterval(refresh, 30_000);
    return () => clearInterval(id);
  }, [email, refresh]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(''), 3000);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register(`${BASE}/compete/manager-sw.js`, { scope: `${BASE}/compete/admin/` }).catch(() => {});
  }, []);

  const byId = useMemo(() => new Map(entrants.map((e) => [e.id, e])), [entrants]);
  const act = async (fn: () => Promise<unknown>, done: string) => {
    try {
      await fn();
      setToast(done);
      refresh();
    } catch (x) {
      setToast((x as Error).message);
    }
  };

  if (denied)
    return (
      <main className="mg-page">
        <div className="mg-signin mg-panel">
          <h1>Fin City Competition Manager</h1>
          <p>This page is only for the Fin City team. Sign in with Cloudflare Access using an organizer email.</p>
          <p className="mg-muted">If you are an organizer and still see this, check the Access and ORGANIZER_EMAILS setup in docs/COMPETE.md.</p>
          <button className="mg-btn" onClick={() => location.reload()}>
            Try again
          </button>
        </div>
      </main>
    );

  if (!email)
    return (
      <main className="mg-page">
        <p className="mg-muted mg-pad">Signing in...</p>
      </main>
    );

  return (
    <main className="mg-page">
      <header className="mg-head">
        <div>
          <h1>Fin City Competition Manager</h1>
          <p className="mg-muted">Signed in as {email}</p>
        </div>
        <div className="mg-head-tools">
          <div className="mg-switch" role="group" aria-label="Which leaderboard">
            <button className={!test ? 'on' : ''} onClick={() => setTest(false)}>
              Real contest
            </button>
            <button className={test ? 'on' : ''} onClick={() => setTest(true)}>
              Team tests
            </button>
          </div>
          <InstallButton />
        </div>
      </header>

      <nav className="mg-tabs" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => (setTab(k), setPlayer(null))}>
            {label}
            {k === 'flags' && flags.length > 0 && <span className="mg-badge">{flags.length}</span>}
          </button>
        ))}
      </nav>

      {err && <p className="mg-error">{err}</p>}
      {test && <p className="mg-note">Showing team test entries. These never appear on the real leaderboard.</p>}

      {player ? (
        <History id={player} onBack={() => setPlayer(null)} />
      ) : (
        <>
          {tab === 'overview' && overview && <OverviewTab o={overview} />}
          {tab === 'entries' && <Entries list={entrants} test={test} onOpen={setPlayer} act={act} />}
          {tab === 'flags' && <Flags flags={flags} byId={byId} onOpen={setPlayer} />}
          {tab === 'winners' && <Winners list={entrants} onOpen={setPlayer} act={act} />}
          {tab === 'dates' && overview && <Dates o={overview} test={test} act={act} />}
        </>
      )}

      {toast && (
        <div className="mg-toast" role="status">
          {toast}
        </div>
      )}
    </main>
  );
}

function OverviewTab({ o }: { o: Overview }) {
  const state = !o.start || !o.end ? 'Coming soon (no dates set)' : o.now < o.start ? `Starts ${when(o.start)}` : o.now < o.end ? `Open until ${when(o.end)}` : `Ended ${when(o.end)}`;
  return (
    <section>
      <div className="mg-tiles">
        <Tile label="Signed up" value={o.signups} />
        <Tile label="Runs played" value={o.runs} sub={`${o.runsToday} in the last 24 hours`} />
        <Tile label="Playing right now" value={o.playing} />
        <Tile label="Top score" value={o.top ? pct(o.top.ret) : '--'} sub={o.top?.nickname} />
        <Tile label="Players (any run)" value={o.players} />
        <Tile label="Disqualified" value={o.disqualified} />
      </div>
      <div className="mg-panel">
        <h2>Contest</h2>
        <p>{state}</p>
        <p className="mg-muted">{o.under13} browsers said they are under 13. They can play for fun; nothing about them is saved.</p>
      </div>
    </section>
  );
}

function Tile({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="mg-tile mg-panel">
      <span>{label}</span>
      <b>{value}</b>
      {sub && <i>{sub}</i>}
    </div>
  );
}

function Entries({ list, test, onOpen, act }: { list: Entrant[]; test: boolean; onOpen: (id: string) => void; act: (fn: () => Promise<unknown>, done: string) => void }) {
  const [q, setQ] = useState('');
  const shown = list.filter((e) => !q || [e.nickname, e.fullName, e.contact, e.parentName, e.parentContact].some((v) => v?.toLowerCase().includes(q.toLowerCase())));
  return (
    <section className="mg-panel">
      <div className="mg-toolbar">
        <input className="mg-input" placeholder="Search nickname, name, phone or email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search entries" />
        <a className="mg-btn" href={`${API}/export?test=${test ? 1 : 0}`} download>
          Download for Google Sheets
        </a>
      </div>
      <p className="mg-muted">
        {shown.length} of {list.length} entries. The download is a CSV file: in Google Sheets choose File, Import, Upload.
      </p>
      <div className="mg-scroll">
        <table className="mg-table">
          <thead>
            <tr>
              <th>Rank</th>
              <th>Nickname</th>
              <th>Full name</th>
              <th>Phone or email</th>
              <th>Best</th>
              <th>Runs</th>
              <th>Age</th>
              <th>Parent (under 18)</th>
              <th>Prize</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((e) => (
              <tr key={e.id} className={e.disqualified ? 'dq' : ''}>
                <td>{e.disqualified ? 'DQ' : (e.rank ?? '--')}</td>
                <td>
                  <button className="mg-link" onClick={() => onOpen(e.id)}>
                    {e.nickname}
                  </button>
                </td>
                <td>{e.fullName ?? (e.contactsDeleted ? 'deleted' : '')}</td>
                <td className="mg-contact">{e.contact ?? ''}</td>
                <td>{pct(e.best)}</td>
                <td>{e.runs}</td>
                <td>{e.age}</td>
                <td>{e.ageGroup === '13-17' ? `${e.parentName ?? ''} ${e.parentContact ?? ''}${e.parentOk ? ' (said yes)' : ''}` : ''}</td>
                <td>{cap(e.prizeStatus)}</td>
                <td className="mg-actions">
                  <button className="mg-btn mg-btn-sm" onClick={() => onOpen(e.id)}>
                    History
                  </button>
                  {e.disqualified ? (
                    <button className="mg-btn mg-btn-sm" onClick={() => act(() => post('disqualify', { id: e.id, undo: true }), `${e.nickname} is back on the board`)}>
                      Reinstate
                    </button>
                  ) : (
                    <button
                      className="mg-btn mg-btn-sm mg-btn-bad"
                      onClick={() => {
                        const reason = prompt(`Disqualify ${e.nickname}? They come off the leaderboard right away. Reason:`);
                        if (reason !== null) act(() => post('disqualify', { id: e.id, reason }), `${e.nickname} is disqualified`);
                      }}
                    >
                      Disqualify
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Flags({ flags, byId, onOpen }: { flags: Flag[]; byId: Map<string, Entrant>; onOpen: (id: string) => void }) {
  return (
    <section className="mg-panel">
      <h2>Needs a look</h2>
      <p className="mg-muted">Possible duplicate accounts, trades too fast for a real person, and scores far above everyone else. These are hints, not proof: check the history before you disqualify anyone.</p>
      {flags.length === 0 ? (
        <p>Nothing to check right now.</p>
      ) : (
        <ul className="mg-flags">
          {flags.map((f, i) => (
            <li key={i}>
              <span className={`mg-flag mg-flag-${f.kind.replace(/\s/g, '-')}`}>{cap(f.kind)}</span>
              <span>{f.detail}:</span>{' '}
              {f.who.map((id) => (
                <button key={id} className="mg-link" onClick={() => onOpen(id)}>
                  {byId.get(id)?.nickname ?? id}
                </button>
              ))}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Winners({ list, onOpen, act }: { list: Entrant[]; onOpen: (id: string) => void; act: (fn: () => Promise<unknown>, done: string) => void }) {
  const top = list.filter((e) => e.rank !== null).slice(0, 3);
  const prizes = [150, 100, 50];
  return (
    <section>
      <div className="mg-winners">
        {top.length === 0 && <p className="mg-panel">No scores yet.</p>}
        {top.map((e, i) => (
          <div key={e.id} className="mg-panel mg-winner">
            <h2>
              {['1st', '2nd', '3rd'][i]} place, ${prizes[i]}
            </h2>
            <p className="mg-win-nick">
              <button className="mg-link" onClick={() => onOpen(e.id)}>
                {e.nickname}
              </button>{' '}
              {pct(e.best)}
            </p>
            <p>
              {e.fullName}
              <br />
              <b className="mg-contact">{e.contact}</b>
            </p>
            {e.ageGroup === '13-17' && (
              <p className="mg-parent">
                Under 18: parent or guardian <b>{e.parentName}</b>, {e.parentContact}. A parent must confirm before the prize is paid.
              </p>
            )}
            <label className="mg-field">
              <span>Status</span>
              <select className="mg-input" value={e.prizeStatus} onChange={(ev) => act(() => post('prize', { id: e.id, status: ev.target.value }), `${e.nickname}: ${ev.target.value}`)}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {cap(s)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ))}
      </div>
      <div className="mg-panel">
        <h2>Picking the winners</h2>
        <ol>
          <li>The contest closes at the set time. A run counts only if it finished before then.</li>
          <li>Check the top 10 in Needs a look for duplicate people and strange trading.</li>
          <li>Contact the top 3 by the phone number or email they gave. They have 7 days to reply.</li>
          <li>For anyone under 18, a parent confirms before the prize is paid.</li>
          <li>If someone doesn&apos;t reply or broke the rules, disqualify them and the prize goes to the next person.</li>
          <li>Announce winners by nickname, unless they agree to share their name.</li>
        </ol>
      </div>
    </section>
  );
}

const toLocalInput = (t: number | null) => {
  if (!t) return '';
  const d = new Date(t);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

function Dates({ o, test, act }: { o: Overview; test: boolean; act: (fn: () => Promise<unknown>, done: string) => void }) {
  const [start, setStart] = useState(toLocalInput(o.start));
  const [end, setEnd] = useState(toLocalInput(o.end));
  const [confirm, setConfirm] = useState('');
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const save = () => {
    const s = start ? new Date(start).getTime() : null;
    const e = end ? new Date(end).getTime() : null;
    if (!s || !e) return act(async () => Promise.reject(new Error('Set both a start and an end, or use Clear dates.')), '');
    act(() => post('settings', { start: s, end: e }), 'Contest dates saved');
  };
  return (
    <section>
      <div className="mg-panel">
        <h2>Contest dates</h2>
        <p>
          While no dates are set, the contest shows Coming soon to everyone and nobody without the admin code can play. Once set, it opens and closes by itself. Times are in your time zone (
          {zone}).
        </p>
        <div className="mg-dates">
          <label className="mg-field">
            <span>Starts</span>
            <input className="mg-input" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label className="mg-field">
            <span>Ends</span>
            <input className="mg-input" type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
        </div>
        <div className="mg-toolbar">
          <button className="mg-btn mg-btn-good" onClick={save}>
            Save dates
          </button>
          <button className="mg-btn" onClick={() => confirmClear() && act(() => post('settings', { start: null, end: null }), 'Dates cleared: back to Coming soon')}>
            Clear dates
          </button>
        </div>
        <p className="mg-muted">Before opening: publish the rules page with these dates, switch Cloudflare to the paid plan and back up the database (docs/COMPETE.md).</p>
      </div>
      <div className="mg-panel mg-danger">
        <h2>Delete contact details</h2>
        <p>
          Do this 30 days after the prizes are paid. It removes every full name, phone number, email and parent detail from the {test ? 'test' : 'real'} entries and keeps the
          nicknames and scores. It can&apos;t be undone.
        </p>
        <div className="mg-toolbar">
          <input className="mg-input" placeholder="Type DELETE" value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-label="Type DELETE to confirm" />
          <button className="mg-btn mg-btn-bad" disabled={confirm !== 'DELETE'} onClick={() => act(() => post('purge', { confirm }), 'Contact details deleted')}>
            Delete contact details
          </button>
        </div>
      </div>
    </section>
  );
}

const confirmClear = () => confirm('Clear the dates? The contest goes back to Coming soon and nobody without the admin code can play.');

interface RunRow {
  id: string;
  started_at: number;
  status: string;
  final_return: number | null;
  counted: number;
  trades: number;
}

function History({ id, onBack }: { id: string; onBack: () => void }) {
  const [data, setData] = useState<{ entrant: Entrant; runs: RunRow[] } | null>(null);
  const [run, setRun] = useState<string | null>(null);
  useEffect(() => {
    get<{ entrant: Entrant; runs: RunRow[] }>(`entrant?id=${encodeURIComponent(id)}`).then(setData);
  }, [id]);
  if (!data) return <p className="mg-muted mg-pad">Loading...</p>;
  const e = data.entrant;
  return (
    <section>
      <button className="mg-btn" onClick={run ? () => setRun(null) : onBack}>
        Back
      </button>
      <div className="mg-panel">
        <h2>
          {e.nickname} {e.disqualified && <span className="mg-flag mg-flag-duplicate">Disqualified: {e.dqReason}</span>}
        </h2>
        <p>
          {e.fullName} · <b className="mg-contact">{e.contact}</b> · age {e.age} · best {pct(e.best)} · {e.runs} runs · joined {when(e.joinedAt)} · {e.browsers} browser{e.browsers === 1 ? '' : 's'}
        </p>
        {e.ageGroup === '13-17' && (
          <p>
            Parent or guardian: {e.parentName}, {e.parentContact} {e.parentOk ? '(said yes)' : ''}
          </p>
        )}
      </div>
      {run ? (
        <RunDetail id={run} />
      ) : (
        <div className="mg-panel mg-scroll">
          <h2>Every run</h2>
          <table className="mg-table">
            <thead>
              <tr>
                <th>Started</th>
                <th>Return</th>
                <th>Trades</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.runs.map((r) => (
                <tr key={r.id} className={r.id === e.bestRun ? 'best' : ''}>
                  <td>{when(r.started_at)}</td>
                  <td>{pct(r.final_return)}</td>
                  <td>{r.trades}</td>
                  <td>
                    {cap(r.status)}
                    {r.id === e.bestRun ? ', best' : r.status === 'finished' && !r.counted ? ', not counted' : ''}
                  </td>
                  <td>
                    <button className="mg-btn mg-btn-sm" onClick={() => setRun(r.id)}>
                      Trades
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

interface Order {
  at: number;
  day: number;
  step: number;
  side: string;
  asset: string;
  share: number | null;
  qty: number;
  price: number;
  fee: number;
  cash_after: number;
  auto: number;
}

interface RunData {
  started_at: number;
  final_return: number | null;
  results: { missed?: string } | null;
  orders: Order[];
  days: { day: number; headlines: { id: number; at: number; text: string; tag: string }[] }[];
}

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

/** Every trade of one run, with how soon after the latest headline it came. */
function RunDetail({ id }: { id: string }) {
  const [d, setD] = useState<{ run: RunData; assets: { id: string; name: string }[] } | null>(null);
  useEffect(() => {
    get<{ run: RunData; assets: { id: string; name: string }[] }>(`run?id=${encodeURIComponent(id)}`).then(setD);
  }, [id]);
  if (!d) return <p className="mg-muted mg-pad">Loading...</p>;
  const name = (a: string) => d.assets.find((x) => x.id === a)?.name ?? a;
  return (
    <div className="mg-panel mg-scroll">
      <h2>
        Run of {when(d.run.started_at)}: {pct(d.run.final_return)}
      </h2>
      {DAY_NAMES.map((dn, day) => {
        const heads = d.run.days.find((x) => x.day === day)?.headlines ?? [];
        const orders = d.run.orders.filter((o) => o.day === day);
        const events = [...heads.map((h) => ({ at: h.at, h })), ...orders.map((o) => ({ at: o.at, o }))].sort((a, b) => a.at - b.at);
        let lastHead = 0;
        return (
          <details key={day} open={orders.length > 0}>
            <summary>
              {dn}: {orders.filter((o) => !o.auto).length} trades
            </summary>
            <table className="mg-table mg-table-tight">
              <tbody>
                {events.map((ev, i) => {
                  const t = `${((ev.at - d.run.started_at) / 1000).toFixed(1)}s`;
                  if ('h' in ev && ev.h) {
                    lastHead = ev.at;
                    return (
                      <tr key={i} className="mg-headline">
                        <td>{t}</td>
                        <td colSpan={5}>
                          <span className="mg-tag">{cap(ev.h.tag)}</span> {ev.h.text}
                        </td>
                      </tr>
                    );
                  }
                  const o = (ev as { o: Order }).o;
                  const gap = lastHead ? ev.at - lastHead : null;
                  return (
                    <tr key={i} className={gap !== null && gap < 900 && !o.auto ? 'fast' : ''}>
                      <td>{t}</td>
                      <td>
                        {o.auto ? 'Sold at close' : o.side === 'buy' ? `Buy ${o.share === 1 ? 'all' : `${(o.share ?? 0) * 100}%`}` : 'Sell all'}
                      </td>
                      <td>{name(o.asset)}</td>
                      <td>${o.price}</td>
                      <td>cash ${o.cash_after.toFixed(2)}</td>
                      <td>{gap !== null && !o.auto ? `${(gap / 1000).toFixed(2)}s after headline` : ''}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </details>
        );
      })}
    </div>
  );
}

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
}

/** Install as an app (Chrome, Edge, Android), or a hint for iPhone and Safari. */
function InstallButton() {
  const [ev, setEv] = useState<InstallEvent | null>(null);
  const [hint, setHint] = useState(false);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    setInstalled(matchMedia('(display-mode: standalone)').matches);
    const on = (e: Event) => {
      e.preventDefault();
      setEv(e as InstallEvent);
    };
    window.addEventListener('beforeinstallprompt', on);
    return () => window.removeEventListener('beforeinstallprompt', on);
  }, []);
  if (installed) return null;
  return (
    <div className="mg-install">
      <button className="mg-btn mg-btn-good" onClick={() => (ev ? ev.prompt().then(() => setEv(null)) : setHint((h) => !h))}>
        Install app
      </button>
      {hint && (
        <p className="mg-hint mg-panel">
          Chrome or Edge on a computer: click the install icon at the right of the address bar. iPhone or iPad: tap Share, then Add to Home Screen. Android: tap the menu, then Install app.
        </p>
      )}
    </div>
  );
}

# Trading Competition setup

The Fin City Trading Competition lives at **fincity.dev/compete**. It has its own pretend money and
leaderboard and never touches the game's saves or FinBucks. Its server runs as Cloudflare Pages
Functions (`functions/api/compete/[[path]].ts`, code in `functions/_lib/compete/`) and keeps its data
in a Cloudflare D1 database.

Until the steps below are done, the page simply shows **Coming soon** and no one can play.

## What the team gets

- **fincity.dev/compete**: the competition, its how to play page, the entry form and the top 20.
- **fincity.dev/compete/rules**: the official rules. Fill in `START` and `END` at the top of
  `app/compete/rules/page.tsx` before launch, with the time zone (e.g. `January 10, 2027, 9:00 AM ET`).
- **fincity.dev/compete/admin**: the **Fin City Competition Manager**, only for the two organizers.
  Overview, everyone who entered (with full name, phone or email and parent details), each player's
  runs and every trade, Needs a look (possible duplicates, trades too fast for a person, scores far
  above everyone else), Winners with their prize status, Contest dates, search, a CSV download for
  Google Sheets and Disqualify (takes them off the leaderboard at once). It refreshes by itself every
  30 seconds, and everything you change saves straight away.
- **Install it as an app**: open the manager and press **Install app** (Chrome or Edge on a computer,
  or Android). On an iPhone or iPad tap Share, then Add to Home Screen. The app always shows live
  data and stores nothing on the device.

## 1. Create the database

In the Cloudflare dashboard: **Storage & Databases > D1 > Create**, name it `fincity-compete`.
Then open the Pages project (fincity.dev) **> Settings > Bindings > Add > D1 database**:

- Variable name: `COMPETE_DB`
- Database: `fincity-compete`

The tables are created by themselves on the first request.

## 2. Add the secrets

Pages project **> Settings > Variables and Secrets**, for **Production**, type **Secret**:

| Name | What it is |
| --- | --- |
| `COMPETE_ADMIN_CODE` | The contest's team code. Not the game's admin code. It is never in the source code. Entering it on fincity.dev/compete (Team access, at the bottom) lets you play before launch; those runs and entries are tests and only show on the test board. Wrong guesses are limited. |
| `TURNSTILE_SECRET` | From **Turnstile > Add widget** (domain `fincity.dev`, mode Managed). |
| `TURNSTILE_SITE_KEY` | The site key from the same widget (a plain variable is fine). |

Without the Turnstile pair, real players can't enter the leaderboard (team tests still work).

## 3. Lock the Competition Manager with Cloudflare Access

**Zero Trust > Access > Applications > Add an application > Self-hosted**:

- Name: `Fin City Competition Manager`
- Domain: `fincity.dev`, path `compete/admin`. Add a second destination: `fincity.dev`, path `api/compete/organizer`.
- Policy: **Allow**, Include **Emails**: the two organizer emails.
- Login method: One-time PIN (an emailed code) is enough.

Then add three plain variables to the Pages project (Production):

| Name | Value |
| --- | --- |
| `ACCESS_TEAM_DOMAIN` | Your team domain, like `yourteam.cloudflareaccess.com` (Zero Trust > Settings > Custom pages). |
| `ACCESS_AUD` | The application's **Application Audience (AUD) Tag** (on the application's Overview). |
| `ORGANIZER_EMAILS` | Both organizer emails, separated by commas. |

The server checks Access's signed token **and** that the email is on this list, so the manager's
data can't be read even if Access were set up wrong. Never set `ORGANIZER_DEV_EMAIL` on Cloudflare:
it is only for testing on a computer (`wrangler pages dev`), and only works on localhost.

Redeploy (or push a commit) after changing variables.

## 4. Before launch

1. **Switch Workers to the paid plan** (Workers Paid, about $5 a month). Every player sends a small
   request every half second during a run, and the free plan's 100,000 requests a day would run out
   with a few hundred runs.
2. Play a few runs with the team code and check the test board in the manager (Team tests).
3. Fill in the dates in `app/compete/rules/page.tsx` and push.
4. In the manager's **Contest dates**, set the same start and end. The page opens and closes by
   itself at those times; the in-game Compete button drops its Coming soon tag and the one-time
   "Win a share of $300" card starts showing to players (never during the tutorial or a sim).
5. Check the coin names (Lanterno, Quillcoin, Gridmint) still aren't real coins. A web search on
   31 December 2026 found none.
6. Back up the database now and then: **D1 > fincity-compete > Backups**, or
   `npx wrangler d1 export fincity-compete --remote --output compete-backup.sql`.

## 5. After the close

Follow **Winners > Picking the winners** in the manager: check the top 10 in Needs a look, contact
the top 3 (7 days to reply), get a parent's confirmation for anyone under 18, then mark each
Contacted, Confirmed and Paid. **30 days after paying**, use **Contest dates > Delete contact
details**: it removes every name, phone number, email and parent detail and keeps the nicknames and
scores. The privacy policy promises this.

## How the game stays fair

The server owns everything: it makes each run with secure randomness, sends prices and headlines
only up to the current half second (never the future), prices every order itself at that moment,
allows one run at a time, closes each day and the run by itself, and scores only finished runs.
Refreshing rejoins the run; quitting gives no score. `tests/compete/server.test.ts` tries the
cheats. `tests/compete/fairness.test.ts` plays bot tournaments (`tools/compete/bots.ts`):

```
npx -y tsx tools/compete/simulate.ts 30 10 10
```

On 30 tournaments, players who read the news and its links won every time (+12.5% on a typical run),
players who traded only on confirmed news made about +3%, and clicking at random lost about 11%.

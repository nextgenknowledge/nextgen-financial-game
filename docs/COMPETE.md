# Trading Competition setup

The Fin City Trading Competition lives at **fincity.dev/compete**. It has its own pretend money and
leaderboard and never touches the game's saves or FinBucks. Its server runs as Cloudflare Pages
Functions (`functions/api/compete/[[path]].ts`, code in `functions/_lib/compete/`) and keeps its data
in a Cloudflare D1 database.

Until the contest opens, the page shows the real trading screen, blurred and playing a pretend market
(`src/compete/demo.ts`), behind a **Coming soon** card. **Nothing works, including the team code, until
the database in step 1 is connected.**

## What the team gets

- **fincity.dev/compete**: the competition. Everything opens as a pop-up over the trading
  screen: how to play, the top 20, rules, privacy, results and the entry form.
- **fincity.dev/compete/rules**: the same official rules on their own page. Fill in `START` and `END` at the
  top of `src/compete/RulesText.tsx` before launch, with the time zone (e.g. `January 10, 2027, 9:00 AM ET`).
- **fincity.dev/compete/admin**: the **Fin City Competition Manager**, only for the two organizers.
  Overview, everyone who entered (with full name and phone or email), each player's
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

## 2. The team code, and Turnstile

**Team code.** On fincity.dev/compete, **Team access** opens the contest before launch; those runs and
entries are tests and only show on the test board. Only a hash of the code is in the source
(`ADMIN_CODE_HASH` in `functions/_lib/compete/security.ts`), never the code itself. It is not the
game's admin code. To change it without touching the source, set a `COMPETE_ADMIN_CODE` secret on
Cloudflare, which replaces it. Wrong guesses are limited.

**Turnstile**, the "I am human" check, needs two values. Pages project **> Settings > Variables and
Secrets**, for **Production**:

| Name | What it is |
| --- | --- |
| `TURNSTILE_SECRET` | From **Turnstile > Add widget** (domain `fincity.dev`, mode Managed). Type **Secret**. |
| `TURNSTILE_SITE_KEY` | The site key from the same widget (a plain variable is fine). |

Without the Turnstile pair, real players can't enter the leaderboard (team tests still work).

## 3. Connect the Google Sheet

The **Fin City Trading Competition** sheet has a **Players** tab (one row per player: nickname, name,
phone or email, then what every run made across the row; the two parent
columns are left over from the first version and stay blank) and a **Leaderboard** tab
that works itself out. **Test players** and **Test leaderboard** are the same for team tests. The
server sends each sign-up and finished run within seconds; if Google is down, it keeps them and
sends them later.

1. In the sheet: **Extensions > Apps Script**. Replace the sample code with everything in
   [`docs/compete/competition-sheet.gs`](compete/competition-sheet.gs) and **Save**.
2. **Deploy > New deployment**, type **Web app**, Execute as **Me**, Who has access **Anyone**.
   Press **Deploy** and allow it. ("Anyone" only means the server can reach it: requests without the
   private key are refused.)
3. Reload the sheet, then **Fin City > Show connection link**, paste in the Web app URL from
   **Deploy > Manage deployments**, and copy the full link it gives you.
4. On Cloudflare, add it as a **Secret** named `COMPETE_SHEET_URL`, then redeploy.

**Off the board.** Tick a player's box in Players and they leave the sheet's leaderboard at once, and
the game's within about a minute (it checks while anyone has the contest page open). Untick to put
them back. Disqualifying in the Competition Manager ticks the box too.

The game works out scores from its own database, so changing a number in the sheet doesn't change the
game. The sheet holds names and contact details, many of them minors': share it only with the
organizers. **Delete contact details** in the manager clears them from the sheet as well.

## 4. Lock the Competition Manager with Cloudflare Access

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

## 5. Before launch

1. **Switch Workers to the paid plan** (Workers Paid, about $5 a month). Every player sends a small
   request every second during a run, and the free plan's 100,000 requests a day would run out
   with about 300 runs.
2. Play a few runs with the team code and check the test board in the manager (Team tests).
3. Fill in the dates in `src/compete/RulesText.tsx` and push.
4. In the manager's **Contest dates**, set the same start and end. The page opens and closes by
   itself at those times; the in-game Compete button drops its Coming soon tag and the one-time
   "Win a share of $300" card starts showing to players (never during the tutorial or a sim).
5. **Refresh the real prices.** Each run starts every price within 10% of the `base` prices in
   `functions/_lib/compete/assets.ts` (real closing prices from 31 December 2026). They don't update
   by themselves: look up the latest closes, change the 13 `base` numbers and `PRICES_AS_OF`, and push.
6. Back up the database now and then: **D1 > fincity-compete > Backups**, or
   `npx wrangler d1 export fincity-compete --remote --output compete-backup.sql`.

## 6. After the close

Follow **Winners > Picking the winners** in the manager: check the top 10 in Needs a look, contact
the top 3 (7 days to reply), ask anyone under 18 to have a parent or guardian join in, then mark each
Contacted, Confirmed and Paid. **30 days after paying**, use **Contest dates > Delete contact
details**: it removes every name, phone number and email and keeps the nicknames and
scores. The privacy policy promises this.

## How the game stays fair

A run is 100 market days of 13 real assets (ten stocks, three coins) with made-up prices and
headlines, one headline every 5 to 10 days. A day takes 3 seconds, so a run is 5 minutes plus any
pauses. Holdings carry over, and count at their last price when day 100 ends.

The server owns everything: it makes each run with secure randomness, sends prices and headlines
only up to the current half second (never the future), prices every order itself at that moment,
allows one run at a time, keeps the pause clock, closes the run by itself, and scores only finished
runs. Nothing can be bought or sold while paused. Refreshing rejoins the run; quitting gives no
score. `tests/compete/server.test.ts` tries the cheats. `tests/compete/fairness.test.ts` plays bot
tournaments (`tools/compete/bots.ts`):

```
npx -y tsx tools/compete/simulate.ts 12 10 10
```

Across four settings, players who read the news and its links won 92% to 100% of the tournaments
(about +29% on a typical run), players who traded only on direct news made about +10%, buying one
asset and waiting made about nothing, and clicking at random lost about 8%.

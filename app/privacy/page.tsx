import type { Metadata } from 'next';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const TITLE = 'Privacy Policy | Fin City';
const DESCRIPTION = 'What Fin City saves, what it sends and what it never collects. No accounts, no ads and no chat.';
const UPDATED = 'December 31, 2026';
const CONTACT = 'nextgen.knowledge123@gmail.com';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/privacy/' },
  openGraph: { title: TITLE, description: DESCRIPTION, url: 'https://fincity.dev/privacy/', siteName: 'Fin City', type: 'website', images: ['/share.jpg'] },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION, images: ['/share.jpg'] },
};

export default function PrivacyPage() {
  return (
    <main className="about-page">
      <div className="about-inner">
        <h1>Privacy policy</h1>
        <p className="muted">Last updated {UPDATED}</p>
        <p>
          Fin City is a free financial literacy game made by <a href="https://nextgenknowledge.org">NextGen Knowledge</a>, a
          student-led organization. It is built for kids and teens, so it collects as little as possible. There are no game
          accounts, no ads, no chat and no way for players to message each other. The one place that asks for contact details is
          the optional <a href="#compete">Trading Competition</a>, and only from players who enter it for a prize.
        </p>

        <h2>What stays on your device</h2>
        <p>
          Your worlds, progress and settings are saved in your own browser. They are never uploaded to us. Clearing your
          browser&apos;s site data deletes them, and you can export a world as a file from the pause menu if you want a copy.
        </p>

        <h2>What we never ask for</h2>
        <p>
          The game never asks for a real name, email address, phone number, school, location or photo. Players pick a nickname
          instead, and we ask them not to use their real name. Only the Trading Competition&apos;s prize entry form, below, asks
          for a name and a way to reach you.
        </p>

        <h2 id="compete">The Trading Competition</h2>
        <p>
          The Trading Competition at fincity.dev/compete is a separate page with its own pretend money and leaderboard. It never
          touches your game saves or FinBucks. Anyone can play it. Our server runs each game, so it keeps every run: the prices
          and headlines it showed, each trade and the result, linked to a random ID kept in a cookie on your browser.
        </p>
        <p>
          To go on the leaderboard and be able to win a prize, you fill in an entry form. It asks for your age, a nickname, your
          full name and a phone number or email (required, so we can reach you if you win). Players aged 13 to 17 also give a
          parent or guardian&apos;s name and phone or email, and a parent must confirm before any prize is paid. Players under 13
          can play for fun, but can&apos;t enter, and we don&apos;t ask them for any details. The form is protected by Cloudflare
          Turnstile, which checks you aren&apos;t a bot; it loads only on the form&apos;s last step. We also keep a scrambled
          (hashed) form of your connection&apos;s address to limit sign-ups and spot one person entering many times.
        </p>
        <p>
          Only nicknames and scores are shown on the leaderboard. Entries and scores are kept in our database on Cloudflare and in
          a private Google Sheet. Names and contact details are seen only by the two NextGen Knowledge organizers, and are used only to check entries and contact winners. Winners are announced by nickname unless
          they agree to share their name.
        </p>

        <h2>The online leaderboard</h2>
        <p>
          On fincity.dev, each world&apos;s nickname, level, net worth and mode are sent to the online leaderboard as you play,
          along with a random ID for that world. These are kept in a Google Sheet run by NextGen Knowledge. You can stop sharing at
          any time in the Leaderboard app on the FinPhone. Turning it off removes that world from the board.
        </p>

        <h2>Ratings and feedback</h2>
        <p>
          If you choose to rate the game, your star rating, anything you type in the review box, your nickname and your mode are
          sent to a Google Form run by NextGen Knowledge. The feedback form on nextgenknowledge.org works the same way. Nothing
          else is sent with them.
        </p>

        <h2>Analytics</h2>
        <p>
          The live site uses Google Analytics to count visits and game milestones, such as finishing a first quiz. This helps us
          see what players enjoy and where they get stuck. Google Analytics uses cookies and sees basic device information like
          browser type and rough location. Advertising features and Google signals are turned off, and we never send your
          nickname, world name or answers. You can block it with your browser&apos;s privacy settings or an analytics blocker,
          and the game works the same.
        </p>

        <h2>Who we share information with</h2>
        <p>
          We do not sell or rent information, and we do not share it for advertising. The services above (Google Analytics,
          Google Sheets and Google Forms) and our host, Cloudflare, process data for us to run the site.
        </p>

        <h2>Children</h2>
        <p>
          Fin City is made for ages 6 to 18. Because it has no accounts and does not ask for personal information, children can
          play without sharing who they are. If you are a parent or teacher and think a child entered personal information, such
          as a real name as a nickname or in a review, email us and we will remove it.
        </p>

        <h2 id="purposes">Why we use information, and our legal basis</h2>
        <ul>
          <li>
            <b>Analytics</b>, to learn what players enjoy and where they get stuck so we can improve the game. Legal basis: our
            legitimate interest in running and improving a free educational game, and your consent where the law requires it.
          </li>
          <li>
            <b>The leaderboard</b>, to show nicknames, levels and net worth so players can compare progress. Legal basis: your
            consent, which you can take back any time by turning sharing off on the FinPhone.
          </li>
          <li>
            <b>Ratings and reviews</b>, to read them and improve the game. Legal basis: your consent, given when you choose to
            send one.
          </li>
          <li>
            <b>Trading Competition entries</b>, to run the contest, check it was played fairly and contact and pay winners. Legal
            basis: your consent (and a parent&apos;s for players under 18), given when you enter.
          </li>
          <li>
            <b>Saved worlds and settings</b>, to keep your progress. These stay in your browser and are never sent to us.
          </li>
        </ul>
        <p>
          We never use information for advertising, profiling or automated decisions about you. Depending on where you live, you
          may have the right to see, correct or delete information about you, or to object to how we use it. Email us to use any
          of these rights.
        </p>

        <h2 id="cookies">Cookies and browser storage</h2>
        <p>We don&apos;t use advertising or tracking cookies. These are the only things Fin City stores in your browser:</p>
        <ul>
          <li>
            <b>_ga</b> and <b>_ga_</b> cookies from Google Analytics (kept up to 2 years), which tell apart returning visits so we
            can count players.
          </li>
          <li>
            <b>Your saved worlds and settings</b>, kept in your browser&apos;s storage (IndexedDB and local storage) until you
            delete them or clear your browser&apos;s data. These never leave your device.
          </li>
          <li>
            <b>fc_cp</b>, a cookie set only if you play the Trading Competition (kept up to 400 days), which holds a random ID so
            your runs and best score stay yours. The competition also keeps a note in local storage that you&apos;ve seen its how
            to play page, and the ID of a run in progress so a refresh can rejoin it.
          </li>
        </ul>
        <p>
          You can delete all of these by clearing fincity.dev&apos;s site data in your browser settings. You can block the
          analytics cookies with your browser&apos;s privacy settings or an analytics blocker, and the game works the same.
        </p>

        <h2 id="deleting-data">Keeping and deleting your data</h2>
        <p>
          Google Analytics keeps this data for no more than 14 months and then deletes it automatically. Leaderboard entries stay while a world is
          shared, and turning sharing off in the FinPhone Leaderboard app removes that world from the board. Ratings and reviews are
          kept until we&apos;ve read them, and we delete old ones regularly. Trading Competition names, phone numbers, emails and
          parent details are deleted 30 days after the prizes are paid; nicknames and scores may stay on the final leaderboard.
        </p>
        <p>
          To have anything removed, such as a leaderboard nickname or a review, email{' '}
          <a href={`mailto:${CONTACT}`}>{CONTACT}</a> with the nickname and what to remove. We&apos;ll delete it within 30 days
          and let you know when it&apos;s done.
        </p>

        <h2>Not financial advice</h2>
        <p>
          Fin City is a game for learning. Prices, markets, interest rates and returns in the game are simulated. Nothing in Fin
          City is financial, investment, tax or legal advice. Past performance, in the game or in real markets, does not
          guarantee future results.
        </p>

        <h2>Changes and contact</h2>
        <p>
          If this policy changes, we will update this page and the date at the top. Questions or removal requests can go to{' '}
          <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
        </p>

        <p>
          <a href={`${BASE}/`}>Back to the game</a> · <a href={`${BASE}/about/`}>About Fin City</a> ·{' '}
          <a href={`${BASE}/terms/`}>Terms of use</a> ·{' '}
          <a href={`${BASE}/accessibility/`}>Accessibility</a>
        </p>
      </div>
    </main>
  );
}

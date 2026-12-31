import type { Metadata } from 'next';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const TITLE = 'Trading Competition Rules | Fin City';
const DESCRIPTION = 'The official rules for the Fin City Trading Competition: who can enter, how scores work and how winners are picked.';
const CONTACT = 'nextgen.knowledge123@gmail.com';

/**
 * Fill these in before launch, with the same times as the Competition Manager's Contest dates,
 * and say which time zone. Left blank, the page says the dates are still to be announced.
 */
const START = '';
const END = '';
const UPDATED = 'December 31, 2026';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/compete/rules/' },
  openGraph: { title: TITLE, description: DESCRIPTION, url: 'https://fincity.dev/compete/rules/', siteName: 'Fin City', type: 'website', images: ['/share.jpg'] },
};

export default function RulesPage() {
  const dates = START && END;
  return (
    <main className="about-page">
      <div className="about-inner">
        <h1>Fin City Trading Competition rules</h1>
        <p className="muted">Last updated {UPDATED}</p>
        <p>
          The Fin City Trading Competition is run by <a href="https://nextgenknowledge.org">NextGen Knowledge</a>, a student-led
          organization. By entering you agree to these rules. If you&apos;re under 18, please read them with a parent or guardian.
        </p>

        <h2>When it runs</h2>
        <p>
          {dates ? (
            <>
              The competition opens at <b>{START}</b> and closes at <b>{END}</b>. A run counts only if it finished before the close.
            </>
          ) : (
            <>The dates are still to be announced. They will be posted here and on the competition page before it opens.</>
          )}
        </p>

        <h2>Free to enter</h2>
        <p>
          It costs nothing to play or enter, and nothing you buy changes your chances. Everything traded in the competition is
          pretend money and made-up companies and coins. It is separate from the Fin City game: it never touches your game saves or
          FinBucks.
        </p>

        <h2>Who can enter</h2>
        <ul>
          <li>Anyone aged 13 or older can enter for a prize. Players under 13 are welcome to play for fun, but can&apos;t enter.</li>
          <li>
            Players aged 13 to 17 must give a parent or guardian&apos;s name and phone number or email, and have their permission
            to enter. A parent or guardian must confirm before any prize is paid.
          </li>
          <li>Members of the NextGen Knowledge team who run the competition can&apos;t win prizes.</li>
          <li>One entry per person. Entering more than once, under any nickname, can get every entry disqualified.</li>
        </ul>

        <h2>How to play and enter</h2>
        <p>
          Each run starts with $10,000 of pretend money and lasts five trading days of one minute each. You buy and sell 15 made-up
          assets as headlines arrive. Every buy and sell costs a 0.4% fee, and everything you hold is sold at the end of each day.
          Your score is your total return at the end of day five. You can play as many runs as you like; only your best one counts.
        </p>
        <p>
          To go on the leaderboard, finish a run and choose Put me on the leaderboard. You give your age, a nickname, your full
          name and a phone number or email so we can reach you if you win. Nicknames must be kind and must not be your real name.
          After that, later runs on the same browser are saved by themselves.
        </p>

        <h2>Prizes</h2>
        <ul>
          <li>1st place: $150</li>
          <li>2nd place: $100</li>
          <li>3rd place: $50</li>
        </ul>
        <p>
          The leaderboard ranks each player&apos;s best run. If two players have the same best return, the one who reached it first
          ranks higher. The leaderboard is unofficial until winners are confirmed.
        </p>

        <h2>Picking and paying winners</h2>
        <ol>
          <li>After the close, we check the top entries for duplicate players and play that breaks these rules.</li>
          <li>We contact the top 3 by the phone number or email they gave. They have 7 days to reply.</li>
          <li>For players under 18, a parent or guardian confirms before the prize is paid.</li>
          <li>If a winner can&apos;t be reached in 7 days, can&apos;t confirm, or broke the rules, the prize goes to the next player.</li>
          <li>Prizes are paid by a method agreed with the winner (or their parent or guardian). Winners are announced by nickname unless they agree to share their name.</li>
        </ol>

        <h2>Fair play</h2>
        <p>
          Bots, scripts, tools that click for you, sharing an account, using more than one account, or anything that tries to get
          around how the game works are not allowed. The game is run on our server, which records every trade. We may disqualify
          any entry we believe broke these rules, and our decision is final.
        </p>

        <h2>Changes</h2>
        <p>
          We may pause, change or end the competition if something goes wrong, such as a bug that affects scores. If that happens,
          we&apos;ll explain on the competition page and treat everyone the same.
        </p>

        <h2>Your information</h2>
        <p>
          Names and contact details are used only to run the competition and reach winners, are seen only by the two organizers,
          and are deleted 30 days after the prizes are paid. See the <a href={`${BASE}/privacy/#compete`}>privacy policy</a>.
        </p>

        <h2>Not financial advice</h2>
        <p>
          The competition is a game for learning. The companies, coins, prices and news are all made up. Nothing in it is
          financial or investment advice.
        </p>

        <h2>Questions</h2>
        <p>
          Email <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
        </p>
        <p>
          <a href={`${BASE}/compete/`}>Back to the competition</a> · <a href={`${BASE}/`}>Back to Fin City</a>
        </p>
      </div>
    </main>
  );
}

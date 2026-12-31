/** The contest's official rules, shown in a pop-up on /compete and on their own page, /compete/rules. */
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const CONTACT = 'nextgen.knowledge123@gmail.com';

/**
 * Fill these in before launch, with the same times as the Competition Manager's Contest dates,
 * and say which time zone. Left blank, the page says the dates are still to be announced.
 */
const START = '';
const END = '';
export const UPDATED = 'December 31, 2026';

export function RulesText() {
  const dates = START && END;
  return (
    <>
      <p>
        The Fin City Trading Competition is run by <a href="https://nextgenknowledge.org">NextGen Knowledge</a>, a student-led
        organization. By entering you agree to these rules. If you&apos;re under 18, please read them with a parent or guardian.
      </p>

      <h2>When it runs</h2>
      <p>
        {dates ? (
          <>
            The competition opens at <b>{START}</b> and closes at <b>{END}</b>. A run counts only if it finished before the close, including any time it was paused.
          </>
        ) : (
          <>The dates are still to be announced. They will be posted here and on the competition page before it opens.</>
        )}
      </p>

      <h2>Free to enter</h2>
      <p>
        It costs nothing to play or enter, and nothing you buy changes your chances. Everything is traded with pretend money.
        The competition is separate from the Fin City game: it never touches your game saves or FinBucks.
      </p>

      <h2>Who can enter</h2>
      <ul>
        <li>Anyone aged 13 or older can enter for a prize. Players under 13 are welcome to play for fun, but can&apos;t enter.</li>
        <li>
          If you&apos;re under 18, you need a parent or guardian&apos;s permission to enter. You tick a box to say you have it;
          we don&apos;t ask for their details.
        </li>
        <li>Members of the NextGen Knowledge team who run the competition can&apos;t win prizes.</li>
        <li>One entry per person. Entering more than once, under any nickname, can get every entry disqualified.</li>
      </ul>

      <h2>How to play and enter</h2>
      <p>
        Each run starts with $10,000 of pretend money and lasts 100 market days, about five minutes in all. You can pause a run
        whenever you need to. You buy and sell ten stocks and three crypto coins as prices move, with a new headline every 5 to
        10 days. Every buy and sell costs a 0.4% fee. What you buy stays yours until you sell it. Your score is your total
        return when day 100 ends, counting anything you still own at its last price. You can play as many runs as you like;
        only your best one counts.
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
        <li>If a winner is under 18, we ask them to have a parent or guardian join in when we arrange the prize.</li>
        <li>If a winner can&apos;t be reached in 7 days, can&apos;t confirm, or broke the rules, the prize goes to the next player.</li>
        <li>Prizes are paid by a method agreed with the winner. Winners are announced by nickname unless they agree to share their name.</li>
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
        and are deleted 30 days after the prizes are paid. See the <a href={`${BASE}/privacy/#compete`} target="_blank" rel="noreferrer">
          privacy policy
        </a>.
      </p>

      <h2>Real names, made-up news</h2>
      <p>
        The companies and coins are real, and each run starts every price within 10% of a recent real one. Everything after that
        is made up by the game: every price move and every headline. None of it says anything about the real companies or what
        their prices will do. They have no part in this competition and don&apos;t sponsor or endorse it. Nothing here is
        financial or investment advice.
      </p>

      <h2>Questions</h2>
      <p>
        Email <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
      </p>
    </>
  );
}

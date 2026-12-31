/** What the contest keeps about players, shown on /privacy and in a pop-up on /compete. */
export function ContestPrivacy() {
  return (
    <>
      <p>
        The Trading Competition at fincity.dev/compete is a separate page with its own pretend money and leaderboard. It never
        touches your game saves or FinBucks. Anyone can play it. Our server runs each game, so it keeps every run: the prices and
        headlines it showed, each trade and pause, and the result, linked to a random ID kept in a cookie on your browser.
      </p>
      <p>
        To go on the leaderboard and be able to win a prize, you fill in an entry form. It asks for your age, a nickname, your
        full name and a phone number or email (required, so we can reach you if you win). Players aged 13 to 17 also tick a box to
        say a parent or guardian gave permission; we don&apos;t ask for the parent&apos;s name or details. Players under 13 can
        play for fun, but can&apos;t enter, and we don&apos;t ask them for any details. The form is protected by Cloudflare
        Turnstile, which checks you aren&apos;t a bot; it loads only on the form&apos;s last step. We also keep a scrambled
        (hashed) form of your connection&apos;s address to limit sign-ups and spot one person entering many times.
      </p>
      <p>
        Only nicknames and scores are shown on the leaderboard. Entries and scores are kept in our database on Cloudflare and in a
        private Google Sheet. Names and contact details are seen only by the two NextGen Knowledge organizers, are used only to
        check entries and contact winners, and are deleted 30 days after the prizes are paid. Winners are announced by nickname
        unless they agree to share their name.
      </p>
    </>
  );
}

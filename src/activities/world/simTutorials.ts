/**
 * First-play coaching for the six city sims. Each sim is split into stages (the screens you meet in
 * order); the first time a stage comes up in a world, its steps play one at a time, each pointing at
 * the real control it talks about, with the sim paused underneath. "How to play" in a sim's top bar
 * plays the stage you are on again. Shown stages are kept in `progress.tipsShown` as `sim:<id>:<stage>`.
 *
 * Write steps by reading the HUD: `at` is a CSS selector for the control, and a step whose control is
 * not on screen is skipped. Keep each to what the button does and the one idea behind it.
 */
import { crane } from './craneRun';
import { desk } from './deskRun';
import { auction } from './auctionRun';
import { loan } from './loanRun';
import { street } from './streetRun';
import { storm } from './stormRun';

export interface TutorialStep {
  /** The control to point at; leave out for a step about the whole screen. */
  at?: string;
  title: string;
  text: string;
  /** Extra line for keyboard players only. */
  keys?: string;
  /** Pressed first if `at` is hidden, e.g. the tab that holds it on a small screen. */
  open?: string;
}
export interface TutorialStage {
  id: string;
  /** True while this stage's screen is up. */
  when: () => boolean;
  /** Wait for this to be on screen before starting. */
  ready?: string;
  steps: TutorialStep[];
}

export const SIM_TUTORIALS: Record<string, TutorialStage[]> = {
  'loan-desk': [
    {
      id: 'meet',
      when: () => loan.run?.phase === 'meet' && loan.seated,
      ready: '.ln-asks',
      steps: [
        { title: 'You are the bank', text: 'People sit down and ask to borrow money. For each one, decide whether to lend and at what interest rate. The goal is loans that are likely to be repaid at a rate that covers the risk.' },
        { at: '.ln-form', title: 'What they told you', text: 'The application is what the borrower says they earn and owe. Some round their pay up or leave a debt off, so do not take it on trust.' },
        { at: '.ln-fig', title: 'Check the real papers', text: 'The pay record and credit report show the true numbers. Press a figure marked "Tap to use" to copy it onto your worksheet in place of what the form says.' },
        { at: '.ln-asks', title: 'Ask a question', text: 'You get only one or two questions per person. Their answer shows above the papers and changes how risky they look.' },
        { at: '.ln-sheet', title: 'Your worksheet', text: 'Debt-to-income above about 40% means payments are likely to be missed. "Chance they stop paying" is your risk estimate. "Expected profit" is what the loan earns on average after losses.' },
        { at: '.ln-rate', title: 'Set the rate', text: 'A higher rate earns more but makes the payment bigger, and good borrowers may walk out to another bank. Find a rate where expected profit turns green without being greedy.' },
        { at: '.ln-do', title: 'Make the call', text: 'Offer the loan at your rate, or turn them down. Turning away a safe borrower is a mistake too. Point at or tap any underlined word to see what it means.' },
      ],
    },
    {
      id: 'reply',
      when: () => loan.run?.phase === 'reply',
      ready: '.ln-sheet',
      steps: [{ at: '.ln-sheet', title: 'How that went', text: 'You see whether it was a sound decision, what the papers really said and the best rate you could have charged. Use it to sharpen the next one.' }],
    },
    {
      id: 'years',
      when: () => loan.run?.phase === 'years',
      ready: '.ln-ledger',
      steps: [{ at: '.ln-ledger', title: 'Five years later', text: 'Each year plays out: loans are paid off or go bad, and a recession can hit at higher ranks. You are scored on sound decisions, so a good call that was unlucky still counts.' }],
    },
  ],

  'earnings-desk': [
    {
      id: 'research',
      when: () => desk.run?.phase === 'research' && desk.seated,
      ready: '.dk-tabs',
      steps: [
        { title: 'You run a $10M fund', text: 'One company reports its results each round. Before the report, decide whether its stock will beat or miss what investors expect, take a position, then trade the live session.' },
        { at: '.dk-edges', title: 'Your edges', text: 'You earned these in New York\'s buildings: Floor contacts on the Trading Floor halves what every trade costs, and Analyst network from the Investor\'s Chair marks the line in the accounts that matters most. They last this season only.' },
        { at: '.dk-name', title: 'Today\'s company', text: 'This is the stock that reports next, with its price.' },
        { at: '.dk-tabs', title: 'Do your homework', text: 'Accounts: look for lines that moved differently from revenue. Valuation: how much growth today\'s price already assumes. Price: how far the stock has already run. A great company can still fall if the price expects too much.' },
        { at: '.dk-ticket', open: '.dk-tabs .narrow', title: 'Take a position', text: 'Long makes money if the stock rises, short if it falls. Bigger means more profit and more loss. Try to keep a bad move under 2% of the book.' },
        { at: '.dk-two', open: '.dk-tabs .narrow', title: 'Calls and puts', text: 'Options cap what you can lose. A call pays if the stock jumps, a put if it drops, and if you are wrong you lose only what you paid. They cost more than shares, so use them when the move could be big either way.' },
        { at: '.dk-hedge', open: '.dk-tabs .narrow', title: 'Index hedge', text: 'News about the whole economy moves every stock. Match beta shorts the index against your position so you only win or lose on the company itself.' },
        { at: '.dk-limit', title: 'Your risk limit', text: 'Lose 5% and your limits are halved. Lose 10% and your book is closed. When you are unsure, go small or sit out.' },
        { at: '.dk-go', title: 'Lock it in', text: 'When you are ready, lock in your position (or sit this one out) and the report comes out.' },
      ],
    },
    {
      id: 'report',
      when: () => desk.run?.phase === 'report',
      ready: '.dk-press',
      steps: [
        { at: '.dk-press', title: 'The report is out', text: 'Compare results with what was expected, and check the guidance: a raised outlook usually matters more than last quarter. Prices react to surprises, not to good or bad news on its own.' },
        { at: '.dk-go', title: 'Open the market', text: 'You can still change your mind once trading starts. Open the market when you are ready.' },
      ],
    },
    {
      id: 'live',
      when: () => desk.run?.phase === 'live',
      ready: '.dk-trade',
      steps: [
        { at: '.dk-trade', title: 'Trade the session', text: 'Buy or sell in the size picked above. The session lasts 45 seconds, and anything you still hold is sold at the close. Every trade pays a small cost, so do not churn.' },
        { at: '.dk-flat', title: 'Get out fast', text: '"Close everything" takes you flat in one go. "Skip to the close" just holds what you have until 4:00.' },
      ],
    },
    {
      id: 'review',
      when: () => desk.run?.phase === 'review',
      ready: '.dk-go',
      steps: [{ title: 'Review the day', text: 'See how much you made and why. One report can go against good homework, so judge the process: did you read the signals and keep the size sensible?' }],
    },
  ],

  'auction-room': [
    {
      id: 'book',
      when: () => auction.run?.phase === 'book',
      ready: '.au-sheet',
      steps: [
        { title: 'You run a buyout fund', text: 'Whole companies are sold here at auction. Work out what each is worth to you before the bidding, then try to buy at a price that still earns a good return.' },
        { at: '.au-comps', title: 'What similar companies sold for', text: 'Prices are quoted as a multiple of yearly profit (EBITDA). These recent sales tell you what a fair multiple looks like for this kind of business.' },
        { at: '.au-checks', title: 'Pay for checks', text: 'Each adviser costs a little, but can find hidden debts, profits that will not last or a customer about to leave. Skipping them is how buyers get burned.' },
        { at: '.au-sheet', title: 'Your walk-away price', text: 'Set the profit you believe, the multiple you would pay and any extra debts you found. That gives the most you should bid. The return it would earn is shown underneath.' },
        { at: '.au-go', title: 'Open the bidding', text: 'When your numbers are set, open the bidding.' },
      ],
    },
    {
      id: 'auction',
      when: () => auction.run?.phase === 'auction',
      ready: '.au-bid',
      steps: [
        { at: '.au-track', title: 'Watch your line', text: 'The bar fills as the price rises. The mark is your walk-away price.' },
        { at: '.au-bid', title: 'Bid', text: 'Raise the bid before the hammer falls. Rivals bid from their own guesses, and the one who guessed highest usually wins and overpays. That is the winner\'s curse.', keys: 'Space bids.' },
        { at: '.au-pass', title: 'Let it go', text: 'Once the price passes your number, let it go. Losing a lot costs nothing; overpaying costs years of returns.' },
      ],
    },
    {
      id: 'result',
      when: () => auction.run?.phase === 'result',
      ready: '.au-go',
      steps: [{ title: 'Five years on', text: 'Whoever bought it, you see how the deal did five years on: whether it beat the hurdle, and whether the return came from profit growth, paying down debt or selling at a higher multiple.' }],
    },
  ],

  'harbor-tower': [
    {
      id: 'build',
      when: () => crane.run?.phase === 'swing',
      ready: '.tw-uses',
      steps: [
        { title: 'Build a tower, sell it for a profit', text: 'You own a waterfront site. Stack floors, let them fill with tenants, then sell the tower. A tower is worth its yearly rent divided by the cap rate, so rent you have not collected yet still adds value.' },
        { at: '.tw-uses', title: 'Choose each floor', text: 'Apartments are cheap and fill fast. Offices pay more but take longer to rent. Hotels pay the most but swing with travel. Each shows what it costs and what it adds to the value.', keys: 'Keys 1, 2 and 3 pick a use.' },
        { at: '.tw-drop', title: 'Drop the floor', text: 'The floor swings on the crane. Let go when it lines up with the tower. Clean drops keep the tower straight; sloppy ones cost rework. Take as long as you like to aim.', keys: 'Space drops it.' },
        { at: '.tw-turn', title: 'Quarters and selling', text: 'You get three drops a quarter. End the quarter to collect rent, less interest. Sell the tower once it has a few floors.' },
        { at: '.tw-deal', title: 'The construction loan', text: 'Borrow to build faster. The bank checks two limits: the loan against the tower\'s value, and rent against interest. Break one and you must pay some back.' },
        { at: '.tw-news', title: 'Read the forecast', text: 'Rate rises, office gluts and storms are forecast a quarter ahead. Plan what you build, or sell, around them.' },
        { at: '.tw-top', title: 'How you win', text: 'Your score is the profit beyond what investors could have earned elsewhere (a 12% yearly hurdle). Keep an eye on the IRR if sold now.' },
      ],
    },
  ],

  'seed-street': [
    {
      id: 'pitch',
      when: () => street.run?.phase === 'pitch',
      ready: '.ss-go',
      steps: [
        { title: 'You run a $20M venture fund', text: 'Startups pitch to you in the first three years and the fund runs for eight. Most startups fail. One or two big winners pay for everything, so you are looking for the rare one that can grow huge.' },
        { at: '.ss-bottom', title: 'Meet the startups', text: 'Each startup is a building on the street. Pick one here, or tap its building, to read its pitch.' },
        { at: '.ss-card', title: 'The pitch', text: 'The deck shows yearly sales and growth, and the price they are raising at. Founders show their best side.' },
        { at: '.ss-asks', title: 'Ask the founder', text: 'Your meeting hours are limited each year. Each question shows a number the deck leaves out: what a customer costs and is worth, whether customers stay, and how fast cash is burning.' },
        { at: '.ss-cheques', title: 'Write a cheque', text: 'A bigger cheque owns more of the company but uses more of the fund. Keep some cash back: winners raise again later.' },
        { at: '.ss-go', title: 'Close the year', text: 'When you have backed the ones you want (or passed), close the year to see how they grow.' },
      ],
    },
    {
      id: 'decide',
      when: () => street.run?.phase === 'decide' && !!street.run.queue.length,
      ready: '.ss-choice',
      steps: [
        { at: '.ss-choice', title: 'Decisions come to you', text: 'When a startup raises again, put in more to keep your share or sit out and own less (dilution). When a buyer makes an offer, sell now or hold for more.' },
      ],
    },
    {
      id: 'news',
      when: () => street.run?.phase === 'decide' && !street.run.queue.length,
      ready: '.ss-news',
      steps: [{ at: '.ss-news', title: 'How the year went', text: 'Startups grow, stall, run out of cash or get bought. Tap a line to see that company. Then start the next year.' }],
    },
  ],

  'storm-desk': [
    {
      id: 'price',
      when: () => storm.run?.phase === 'price' && storm.pick === null,
      ready: '.st-list',
      steps: [
        { title: 'You insure ports against typhoons', text: 'Charge each port a yearly price (the premium). If a storm hits a port you cover, you pay its losses. Run four seasons and finish with more capital than you started.' },
        { at: '.st-list', title: 'Pick a port', text: 'Choose a port here or on the map to quote it. Taller stacks on the map mean more property at risk.' },
        { at: '.st-sums', title: 'Your book', text: 'This adds up what you would collect and your 1-in-100 year loss. Ports close together get hit by the same storm, so covering neighbours stacks up the risk. The regulator caps it.' },
        { at: '.st-re', title: 'Reinsurance', text: 'Pay another insurer to take the biggest losses. It costs part of your premium, but it can save a season.' },
        { at: '.st-go', title: 'Send your quotes', text: 'When you are happy with your quotes, send them and the season starts.' },
      ],
    },
    {
      id: 'port',
      when: () => storm.run?.phase === 'price' && storm.pick !== null,
      ready: '.st-quotes',
      steps: [
        { at: '.st-card', title: 'Expected loss', text: 'Thousands of modelled storms give this port\'s average yearly loss. Price above it to make money on average.' },
        { at: '.st-quotes', title: 'Choose your quote', text: 'A cheap quote wins the business but may not cover the losses. A dear one is safer, but the port may go to another insurer.' },
      ],
    },
    {
      id: 'sea',
      when: () => storm.run?.phase === 'sea',
      ready: '.st-cover',
      steps: [
        { at: '.st-cover', title: 'Storm at sea', text: 'Typhoons now cross the map. While one is out there you can still buy last-minute cover, at a price that rises as it heads for your ports.', keys: 'Space buys cover.' },
        { at: '.st-fast', title: 'Speed', text: 'Speed the season up once you are comfortable.' },
      ],
    },
    {
      id: 'report',
      when: () => storm.run?.phase === 'report',
      ready: '.st-report',
      steps: [{ at: '.st-report', title: 'Season report', text: 'Premiums in, claims out. A quiet season is not proof you priced well, and a bad one is not proof you priced badly: check against the expected losses.' }],
    },
  ],
};

/**
 * First-play coaching for the city sims. Each sim is split into stages (the screens you meet in
 * order); the first time a stage comes up in a world, its steps play one at a time, each pointing at
 * the real control it talks about, with the sim paused underneath. "How to play" in a sim's top bar
 * plays the stage you are on again. Shown stages are kept in `progress.tipsShown` as `guide:<id>:<stage>`.
 *
 * The first decision of each sim is guided: a step with `do` leaves the screen live and waits for the
 * player to do it. `entry` is the plain wording, `only` keeps a step to one difficulty, and `say`
 * writes a line from what is on screen now.
 *
 * Write steps by reading the HUD: `at` is a CSS selector for the control, and a step whose control is
 * not on screen is skipped. Keep each to what the button does and the one idea behind it.
 */
import { docks, picked } from './docksRun';
import { cafe } from './cafeRun';
import { ipo } from './ipoRun';
import { gilt } from './giltRun';
import { tap } from './tapRun';
import { offer } from './offerRun';
import { band } from './bandRun';
import { LIMIT as FLOOR, allServed, lean } from '@/game/sims/giltDesk';
import { allIn, deal, fairRow, landed, priceOf } from '@/game/sims/ipoBell';
import { answered, openOffer } from '@/game/sims/cafeCash';
import { desk } from './deskRun';
import { auction } from './auctionRun';
import { loan } from './loanRun';
import { street } from './streetRun';
import { storm } from './stormRun';
import type { Difficulty } from '@/game/types';
import { bookNow, leanDir, company } from '@/game/sims/earningsDesk';
import { WHAT_NOW } from './simGuide';

export interface TutorialStep {
  /** The control to point at; leave out for a step about the whole screen. */
  at?: string;
  title: string;
  text: string;
  /** Plainer wording for Entry. */
  entry?: string;
  only?: Difficulty;
  /** The player's turn: true once they have done it. */
  do?: () => boolean;
  /** Written fresh from the screen, in place of the text. */
  say?: () => string;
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
        { title: 'You are the bank', text: 'People sit down and ask to borrow money. For each one, decide whether to lend and at what interest rate. The goal is loans that are likely to be repaid at a rate that covers the risk.', entry: 'People sit down and ask to borrow money. You decide who gets a loan. Good loans earn the bank money. If someone stops paying, the bank loses. Let us do the first one together.' },
        { at: '.ln-form', title: 'What they told you', text: 'The application is what the borrower says they earn and owe. Some round their pay up or leave a debt off, so do not take it on trust.', entry: 'This is what the person says they earn and owe. It is not always right, so check it.' },
        { at: '.ln-stub', do: () => !!loan.run?.sheet.paySeen, title: 'Check the real pay', text: 'The pay record shows what they are really paid. Press the figure on it to copy it onto your worksheet.', entry: 'Press the figure on the pay record. That is what they really earn.' },
        { at: '.ln-report', do: () => !!loan.run?.sheet.debtsSeen, title: 'Check the real debts', text: 'The credit report shows what they really owe each month. Press that figure too.', entry: 'Now press the debts on the credit report. That is what they really owe.' },
        { at: '.ln-asks', do: () => !!loan.run?.asked.length, title: 'Ask a question', text: 'You get only a few questions per person. Pick one: the answer changes how risky they look.', entry: 'Pick a question to ask. The answer can make them look safer or riskier.' },
        { at: '.ln-light', only: 'entry', title: 'The risk light', text: 'Green means the loan should earn money. Red means the bank would probably lose money. Yellow could go either way.' },
        { at: '.ln-sheet', only: 'advanced', title: 'Your worksheet', text: 'Debt-to-income above about 40% means payments are likely to be missed. "Chance they stop paying" is your risk estimate. "Expected profit" is what the loan earns on average after losses.' },
        { at: '.ln-rate', title: 'Set the rate', text: 'A higher rate earns more but makes the payment bigger, and good borrowers may walk out to another bank. Find a rate where expected profit turns green without being greedy.' },
        { at: '.ln-do', do: () => loan.run?.phase !== 'meet', title: 'Make the call', text: 'Offer the loan at your rate, or turn them down. Turning away a safe borrower is a mistake too. Point at or tap any underlined word to see what it means.', say: () => (loan.run?.entry ? WHAT_NOW['loan-desk']() : 'Offer the loan at your rate, or turn them down. Turning away a safe borrower is a mistake too.') },
      ],
    },
    {
      id: 'reply',
      when: () => loan.run?.phase === 'reply',
      ready: '.ln-sheet',
      steps: [{ at: '.ln-sheet', title: 'How that went', text: 'You see whether it was a sound decision, what the papers really said and the best rate you could have charged. Use it to sharpen the next one.', entry: 'This tells you if it was a good decision and why. The next people are up to you. Press "What now?" at the top if you get stuck.' }],
    },
    {
      id: 'years',
      when: () => loan.run?.phase === 'years',
      ready: '.ln-ledger',
      steps: [{ at: '.ln-ledger', title: 'Five years later', text: 'Each year plays out: loans are paid off or go bad, and a recession can hit at higher ranks. You are scored on sound decisions, so a good call that was unlucky still counts.', entry: 'Now five years go by. Some people pay everything back and some stop. You earn stars for good decisions, even if one is unlucky.' }],
    },
  ],

  'earnings-desk': [
    {
      id: 'research',
      when: () => desk.run?.phase === 'research' && desk.seated,
      ready: '.dk-tabs',
      steps: [
        { title: 'You run a $10M fund', text: 'One company reports its results each round. Before the report, decide whether its stock will beat or miss what investors expect, take a position, then trade the live session.', entry: 'Three companies are about to tell the world how they did. Guess from the clues whether each stock will jump or drop, and bet some of the fund on it.' },
        { at: '.dk-edges', title: 'Your edges', text: 'You earned these in New York\'s buildings: Floor contacts on the Trading Floor halves what every trade costs, and Analyst network from the Investor\'s Chair marks the line in the accounts that matters most. They last this season only.' },
        { at: '.dk-name', title: 'Today\'s company', text: 'This is the stock that reports next, with its price.' },
        { at: '.dk-clues', only: 'entry', title: 'Read the clues', text: 'An arrow up is a good sign, an arrow down is a warning. The last clue matters too: when investors already expect great news, even good news can disappoint them.' },
        { at: '.dk-picks', only: 'entry', do: () => !!desk.run && Math.abs(bookNow(desk.run).shares) > 1, title: 'Place your bet', text: '', say: () => { const w = desk.run ? leanDir(company(desk.run)) : 0; return w ? `Most clues point ${w > 0 ? 'up. Pick a bet that it rises' : 'down. Pick a bet that it falls'}. A small bet is a safe way to start.` : 'These clues are mixed, so pick a small bet either way to see how it works.'; } },
        { at: '.dk-tabs', title: 'Do your homework', text: 'Accounts: look for lines that moved differently from revenue. Valuation: how much growth today\'s price already assumes. Price: how far the stock has already run. A great company can still fall if the price expects too much.' },
        { at: '.dk-ticket', only: 'advanced', open: '.dk-tabs .narrow', title: 'Take a position', text: 'Long makes money if the stock rises, short if it falls. Bigger means more profit and more loss. Try to keep a bad move under 2% of the book.' },
        { at: '.dk-two', open: '.dk-tabs .narrow', title: 'Calls and puts', text: 'Options cap what you can lose. A call pays if the stock jumps, a put if it drops, and if you are wrong you lose only what you paid. They cost more than shares, so use them when the move could be big either way.' },
        { at: '.dk-hedge', open: '.dk-tabs .narrow', title: 'Index hedge', text: 'News about the whole economy moves every stock. Match beta shorts the index against your position so you only win or lose on the company itself.' },
        { at: '.dk-limit', only: 'advanced', title: 'Your risk limit', text: 'Lose 5% and your limits are halved. Lose 10% and your book is closed. When you are unsure, go small or sit out.' },
        { at: '.dk-go', only: 'entry', do: () => desk.run?.phase !== 'research', title: 'See the report', text: 'Press this when you are ready. The company tells everyone how it did, and the stock jumps.' },
        { at: '.dk-go', only: 'advanced', open: '.dk-tabs .narrow', title: 'Lock it in', text: 'When you are ready, lock in your position (or sit this one out) and the report comes out.' },
      ],
    },
    {
      id: 'report',
      when: () => desk.run?.phase === 'report',
      ready: '.dk-press',
      steps: [
        { at: '.dk-press', title: 'The report is out', text: 'Compare results with what was expected, and check the guidance: a raised outlook usually matters more than last quarter. Prices react to surprises, not to good or bad news on its own.', entry: '"Beat" means better than investors expected and "missed" means worse. Stocks move on surprises.' },
        { at: '.dk-go', title: 'Open the market', text: 'You can still change your mind once trading starts. Open the market when you are ready.' },
      ],
    },
    {
      id: 'live',
      when: () => desk.run?.phase === 'live',
      ready: '.dk-trade',
      steps: [
        { at: '.dk-trade', title: 'Trade the session', text: 'Buy or sell in the size picked above. The session lasts 45 seconds, and anything you still hold is sold at the close. Every trade pays a small cost, so do not churn.', entry: 'The market is open for 45 seconds. You can buy more or sell while you watch the price. At the end, everything is sold for you.' },
        { at: '.dk-flat', title: 'Get out fast', text: '"Close everything" takes you flat in one go. "Skip to the close" just holds what you have until 4:00.' },
      ],
    },
    {
      id: 'review',
      when: () => desk.run?.phase === 'review',
      ready: '.dk-go',
      steps: [{ title: 'Review the day', text: 'See how much you made and why. One report can go against good homework, so judge the process: did you read the signals and keep the size sensible?', entry: 'See which clues were right and how much you made. Clues are right more often than not, but not every time.' }],
    },
  ],

  'auction-room': [
    {
      id: 'book',
      when: () => auction.run?.phase === 'book',
      ready: '.au-sheet',
      steps: [
        { title: 'You run a buyout fund', text: 'Whole companies are sold here at auction. Work out what each is worth to you before the bidding, then try to buy at a price that still earns a good return.', entry: 'Whole companies are sold here. Find out what each one is really worth, then try to buy it for less.' },
        { at: '.au-comps', only: 'advanced', title: 'What similar companies sold for', text: 'Prices are quoted as a multiple of yearly profit (EBITDA). These recent sales tell you what a fair multiple looks like for this kind of business.' },
        { at: '.au-checks', do: () => !!auction.run?.checked.length, title: 'Pay for a check', text: 'Each adviser costs a little, but can find hidden debts, profits that will not last or a customer about to leave. Pick one.', entry: 'The seller only shows the good side. Pick a check to find out what they left out.' },
        { at: '.au-most', only: 'entry', title: 'The most you should pay', text: 'This is what the company is worth to you. It drops when a check finds a problem. Never bid above it.' },
        { at: '.au-sheet', only: 'advanced', title: 'Your walk-away price', text: 'Set the profit you believe, the multiple you would pay and any extra debts you found. That gives the most you should bid. The return it would earn is shown underneath.' },
        { at: '.au-go', do: () => auction.run?.phase !== 'book', title: 'Open the bidding', text: 'When your numbers are set, open the bidding.', entry: 'Do the other checks if you like, then open the bidding.' },
      ],
    },
    {
      id: 'auction',
      when: () => auction.run?.phase === 'auction',
      ready: '.au-bid',
      steps: [
        { at: '.au-track', title: 'Watch your line', text: 'The bar fills as the price rises. The mark is your walk-away price.' },
        { at: '.au-bid', title: 'Bid', text: 'Raise the bid before the hammer falls. Rivals bid from their own guesses, and the one who guessed highest usually wins and overpays. That is the winner\'s curse.', entry: 'Press this to bid the next price. If nobody goes higher before the hammer falls, the company is yours.', keys: 'Space bids.' },
        { at: '.au-pass', title: 'Let it go', text: 'Once the price passes your number, let it go. Losing a lot costs nothing; overpaying costs years of returns.', entry: 'If the price goes past your number, let it go. Not buying costs you nothing.' },
      ],
    },
    {
      id: 'result',
      when: () => auction.run?.phase === 'result',
      ready: '.au-go',
      steps: [{ title: 'Five years on', text: 'Whoever bought it, you see how the deal did five years on: whether it beat the hurdle, and whether the return came from profit growth, paying down debt or selling at a higher multiple.', entry: 'You see what the company was really worth and what your money turned into after five years.' }],
    },
  ],

  'policy-band': [
    {
      id: 'start',
      when: () => band.run?.phase === 'ready',
      ready: '.pb-ready',
      steps: [
        { title: 'You run the central bank', text: 'The balloon is your dollar, and the lanterns are its policy band. The gold sacks on the basket are your foreign reserves.', entry: 'The balloon is your country\u2019s dollar. Keep it between the two lines of lanterns! The gold sacks are your savings, called reserves.' },
        { at: '.pb-ready', title: 'Three short years', text: 'News will push the dollar about. Take off when you are ready.', entry: 'News will push the balloon around. Press start when you are ready.', do: () => band.run?.phase !== 'ready' },
      ],
    },
    {
      id: 'fly',
      when: () => band.run?.phase === 'fly' && band.run.t > 0.6,
      ready: '.pb-deck',
      steps: [
        { at: '.pb-push', title: 'Quick pushes', text: 'Hold to buy or sell your dollar. Buying lifts it and spends reserves, selling does the reverse.', entry: 'Hold the top button to go up. It drops sacks, so it spends reserves. Hold the bottom one to go down and get some back.' },
        { at: '.pb-price', title: 'Prices', text: 'Keep inflation near 2%. The pale bar shows where it is heading.', entry: 'This shows how fast prices in the shops go up. Keep the marker in the green part, near 2%.' },
        { at: '.pb-path', title: 'The path', text: 'The slope of the band. Steeper means cheaper imports and lower inflation. This is the tool for news that lasts.', entry: 'This tilts the whole band. Steep cools prices down, flat warms them up. Use it when news is here to stay.' },
      ],
    },
    {
      id: 'news',
      when: () => band.run?.phase === 'fly' && !!band.run.years[band.run.i].news.some((n) => band.run!.t > n.from + 0.4 && band.run!.t < n.from + 3),
      ready: '.pb-news',
      steps: [{ at: '.pb-news', title: 'News!', text: 'Decide if it will pass or last. Passing: lean against it with reserves. Lasting: change the path.', entry: 'Look at the tag. If it will pass, just push back a little. If it is here to stay, change the path.' }],
    },
  ],

  'startup-offer': [
    {
      id: 'offers',
      when: () => offer.run?.phase === 'choose',
      ready: '.so-offers',
      steps: [
        { title: 'Three startups want you', text: 'Each pie is a company. The gold slice is what they offer you, drawn bigger than it is. The notes beside it are your pay.', entry: 'Each pie is a company. The gold slice would be yours! The green notes beside it are your pay.' },
        { at: '.so-offer', title: 'Read an offer', text: 'Options mean nothing until you know how many shares there are. Ask, but you only have a few questions. Then weigh it: pay, plus the chance times the slice.', entry: 'The pay is yours for sure. The slice is only worth something if the company works out, and most do not. A 10% chance means 1 time in 10.' },
        { at: '.so-offers', title: 'Pick one', text: 'The highest pay and the most options are both easy traps.', entry: 'Compare all three, then join one. The highest pay is not always the best offer!', do: () => offer.run?.phase !== 'choose' },
      ],
    },
    {
      id: 'years',
      when: () => offer.run?.phase === 'years' && offer.run.month > 1.5,
      ready: '.so-job',
      steps: [
        { title: 'Four years go by', text: 'The ring is 48 months. Nothing is yours until the first year is up. Then a quarter turns gold at once, and the rest follows month by month.', entry: 'The ring shows four years. After one full year, the first part of your slice turns gold, and then it is yours!' },
        { at: '.so-job', title: 'Watch the company', text: 'The notes in front of the pie are its cash. News will change the odds. If it runs low with no new investors, get out with what has vested.', entry: 'Watch the chance and the cash here. If the news is bad, the company may shut and stop paying you.' },
        { at: '.so-quit', title: 'You can always leave', text: 'A safe job pays $120k a year. You keep only what has vested so far.', entry: 'Press this to move to a safe job. You keep the part of your slice that is already gold.' },
      ],
    },
  ],

  'tap-pay': [
    {
      id: 'gates',
      when: () => tap.run?.phase === 'ready',
      ready: '.tp-lanes',
      steps: [
        { title: 'You run the card gates', text: 'Every person who pays earns you a fee. But some cards are fake, and then you lose the whole amount.', entry: 'Everyone here pays with a card, and you earn money each time. But some people have a stolen card!' },
        { at: '.tp-lane[data-gate=phone]', title: 'Every gate is different', text: 'Here a thief takes $4,000, five times what an honest customer earns you. At the trains the loss is small, but the queue is long.', entry: 'This shows what you earn, and what a thief takes. A thief at the Phones gate takes the most.' },
        { at: '.tp-lane[data-gate=phone] .tp-rules', title: 'Set the rule', text: 'Tap is instant, a PIN is slower, and an ID check is slowest but stops every fake. Pick something stricter for this gate.', entry: 'Tap is fast. An ID check is slow, but it catches every thief. Choose ID check here.', do: () => !tap.run || tap.run.phase !== 'ready' || tap.run.gates.some((g) => g.id === 'phone' && g.mode > 0) },
        { at: '.tp-open', title: 'Open up', text: 'You can change every gate while the crowd moves. Watch the dots: each one is somebody waiting, and six is full.', entry: 'You can change the gates at any time. Press here when you are ready!', do: () => tap.run?.phase !== 'ready' },
      ],
    },
    {
      id: 'alarm',
      when: () => tap.run?.phase === 'open' && tap.run.gates.some((g) => g.queue.slice(1).some((p) => p.flag)),
      ready: '.tp-lanes',
      steps: [
        { at: '.tp-lanes', title: 'Someone set off the alarm', text: 'A yellow sign means the card looks odd. Most are honest people, so weigh it: a check is worth it if a thief here would take a lot, and not if the queue is long and the loss is small.', entry: 'See the red sign over somebody\u2019s head? That card is stolen. Switch that gate to ID check to catch them, then switch back so nobody waits too long.' },
      ],
    },
  ],

  'gilt-desk': [
    {
      id: 'beam',
      when: () => gilt.run?.phase === 'desk' && !!document.querySelector('.gd-client'),
      ready: '.gd-client',
      steps: [
        { title: 'Your balance beam', text: 'Bonds you own stand on the right, bonds you owe on the left. The longer a bond lasts, the further out it sits and the harder it pulls.', entry: 'A bond is a loan that pays you back later. Bonds you own go on the right side. Bonds you owe to someone go on the left.' },
        { at: '.gd-client', title: 'Your clients', text: 'You earn a little on every trade, but each one adds weight. The gold ghost on the beam shows where it would land. Take this one, or turn it down if the price is bad.', entry: 'This client wants to trade. You earn a little, and the glowing block shows where the bonds would go. Press Deal!', do: () => !gilt.run || gilt.run.phase !== 'desk' || gilt.run.meetings[gilt.run.i].clients.some((c) => c.state === 'yes' || c.state === 'no' || c.state === 'left') },
        { at: '.gd-lean', title: 'What the lean means', text: 'This is what you win or lose if rates move a quarter point. Level means close to zero both ways, whatever the Bank does.', entry: 'The beam is leaning, so a change in interest rates could cost you money. These numbers show how much.' },
        { at: '.gd-hedge', title: 'Balance it', text: 'Pick a bond, then sell to add weight on the left or buy to add it on the right. Long bonds move the beam most. Each trade costs a little, so see if the next client does it for you.', entry: 'These buttons add weight to one side. You can use them any time to make the beam level.' },
      ],
    },
    {
      id: 'level',
      when: () => gilt.run?.phase === 'desk' && allServed(gilt.run),
      ready: '.gd-ready',
      steps: [
        { at: '.gd-hedge', only: 'entry', title: 'Make it level', text: '', say: () => (gilt.run && Math.abs(lean(gilt.run)) > FLOOR * 0.09 ? `The beam leans ${lean(gilt.run) > 0 ? 'right. Press Sell' : 'left. Press Buy'} until it is level.` : 'The beam is level. Well done!'), do: () => !gilt.run || gilt.run.phase !== 'desk' || Math.abs(lean(gilt.run)) <= FLOOR * 0.09 },
        { at: '.gd-ready', title: 'Now the Bank', text: 'Nobody knows for sure which way rates will go. With a level beam you do not need to.', do: () => gilt.run?.phase !== 'desk' },
      ],
    },
  ],

  'ipo-bell': [
    {
      id: 'wall',
      when: () => ipo.run?.phase === 'book' && landed(ipo.run).length >= 4,
      ready: '.ib-foot',
      steps: [
        { title: 'The wall of prices', text: 'Each block is a buyer. Its row is the most they will pay, and its width is how many shares they ask for. Blocks above the gold bar are in, and they all pay the price on the bar.', entry: 'Each block is a buyer who wants shares. The higher the block, the more they will pay. Everyone above the gold bar gets to buy.' },
        { at: '.ib-meter', only: 'entry', title: 'Green stays, orange goes', text: 'Green buyers keep their shares. Orange buyers sell them on the first day, which pushes the price down. You want green to reach the white line.' },
        { at: '.ib-meter', only: 'advanced', title: 'It looks fuller than it is', text: 'Gray buyers are not checked yet. Some will sell on day one, and some ask for double what they want. The white line is how many shares you have to sell.' },
        { at: '.ib-co', title: 'Who you are selling', text: 'The first guess at the price can be wrong, and the founder always hopes for more. Trust the wall instead.', entry: 'This is the company. The founder always hopes for a high price, but the wall shows what buyers will really pay.' },
      ],
    },
    {
      id: 'check',
      when: () => ipo.run?.phase === 'book' && !ipo.run.entry && landed(ipo.run).length >= 6,
      ready: '.ib-foot',
      steps: [
        { at: '.ib-next-check', title: 'Check a buyer', text: 'Press this, or tap any gray block and check its record. You will see if it keeps its shares and how many it really wants. Checks are limited, so use them on big orders near your price.', keys: 'C checks the biggest gray order.', do: () => !!ipo.run && (ipo.run.phase !== 'book' || deal(ipo.run).orders.some((o) => o.known)) },
        { at: '.ib-first', title: 'First in line', text: 'You can fill three buyers completely before the rest are cut back. Give those places to keepers: more shares with them means a steadier first day.' },
      ],
    },
    {
      id: 'price',
      when: () => ipo.run?.phase === 'book' && allIn(ipo.run),
      ready: '.ib-price',
      steps: [
        { at: '.ib-price', only: 'entry', title: 'Find the best price', text: '', say: () => (ipo.run ? `Move the bar until it says ${`$${priceOf(deal(ipo.run), fairRow(landed(ipo.run), deal(ipo.run).shares))}`}. That is the highest price where green buyers want every share.` : ''), do: () => !!ipo.run && (ipo.run.phase !== 'book' || deal(ipo.run).row === fairRow(landed(ipo.run), deal(ipo.run).shares)) },
        { at: '.ib-foot', only: 'advanced', title: 'Set the price', text: 'Aim for the highest row where keepers take all the shares, and drop it a row if bad news hits. You can ring the bell early once you are sure.' },
        { at: '.ib-ring', only: 'entry', title: 'Ring the bell!', text: 'That closes the orders and opens the shares for everyone to trade.', do: () => ipo.run?.phase !== 'book' },
      ],
    },
    {
      id: 'shoe',
      when: () => ipo.run?.phase === 'shoe',
      ready: '.ib-shoe',
      steps: [{ at: '.ib-shoe', title: 'The extra shares', text: 'The bank sold 15% more shares than there are, and now has to hand them over. Compare the two prices. Buying in the market also holds a falling price up.' }],
    },
  ],

  'corner-cafe-cash': [
    {
      id: 'tank',
      when: () => cafe.run?.phase === 'open' && cafe.run.t < 0.5 && !openOffer(cafe.run),
      ready: '.cf-chart',
      steps: [
        { title: 'This tank is your cash', text: 'Sales from the till drop in all week. Bills roll in along the left pipe and are paid when they reach the tank. Money that clients owe you comes along the right one.', entry: 'This tank is all your money. Customers fill it up. The red capsules on the left are bills, and they empty it.' },
        { at: '.cf-chart', title: 'See trouble coming', text: 'This is your cash for the next six weeks if nothing changes. The red part is below zero: a bill you cannot pay.', entry: 'This line shows your money for the next six weeks. If it drops into the red, you will not be able to pay a bill.' },
      ],
    },
    {
      id: 'offer',
      when: () => !!cafe.run && !!openOffer(cafe.run),
      ready: '.cf-offer',
      steps: [
        { at: '.cf-sums', title: 'Costs first, money later', text: 'You pay for the food and staff next week, and the client pays weeks later. The profit is real, but your tank has to carry the job until then.', entry: 'You pay for the food first. The client pays you later. Your tank has to last until then.' },
        { at: '.cf-client', title: 'Who is asking?', text: 'Some clients always pay on the day, some are often three weeks late, and some may only pay half.', entry: 'Green pays on time. Red might only pay half.' },
        { at: '.cf-chart', only: 'entry', title: 'Check the dashed line', text: 'The dashed line is your money if you say yes. If it stays out of the red, you can afford it.' },
        { at: '.cf-do', do: () => !!cafe.run && answered(cafe.run) > 0, title: 'Give them an answer', text: 'This one pays well and your tank can carry it. Asking for half up front makes a job easier to carry, but the client may say no.', entry: 'This client is green, and the dashed line stays out of the red. Say yes!' },
      ],
    },
    {
      id: 'tools',
      when: () => !!cafe.run && answered(cafe.run) > 0 && !openOffer(cafe.run),
      ready: '.cf-bank',
      steps: [
        { at: '.cf-next', title: 'Deal with a bill', text: 'Tap a bill here or in the pipe. Suppliers wait two more weeks for 5% extra, and good clients pay now for 4% less. Wages, rent and tax never wait.', entry: 'Tap a bill to see it. Some can be paid later for a little extra. Wages, rent and tax cannot wait.' },
        { at: '.cf-bank', title: 'Borrow for a gap', text: 'The credit line fills the tank now and charges interest every week until you pay it back. Use it to get past a dip, not to hold.', entry: 'If the line is heading for the red, borrow from the bank. Pay it back when you can, because it costs a little every week.' },
      ],
    },
  ],

  'trade-docks': [
    {
      id: 'dock',
      when: () => docks.run?.phase === 'open' && docks.pick === null && docks.run.ships.some((s) => s.state === 'docked'),
      ready: '.td-list',
      steps: [
        { title: 'You are the bank at the docks', text: 'A seller has cargo to ship and wants paying today. The buyer pays only when the ship arrives. You pay the seller now, collect later, and keep a fee.', entry: 'Sellers need money today, but buyers only pay when the ship arrives. You lend the money in between and earn a fee.' },
        { at: '.td-list', do: () => docks.pick !== null, title: 'Open the first ship', text: 'Tap the ship at the dock, or its name here, to see the deal.' },
      ],
    },
    {
      id: 'deal',
      when: () => !!picked(),
      ready: '.td-ways',
      steps: [
        { at: '.td-ways', title: 'Who can you trust?', text: "Three different people could owe you this money. Their files show how likely each is to pay: the buyer's bank, the buyer and the seller.", entry: 'Three people could pay you back. A green light means they can be trusted. Red means they may not pay.' },
        { at: '.td-papers', title: 'The papers', text: "A letter of credit only pays if the papers are perfect, and some cargo is made up. You have a few checks for the whole run, so spend them where something looks odd or you need the bank's promise." },
        { at: '.td-ways', do: () => docks.method !== null, title: 'Pick who pays you back', text: 'The weaker the promise, the bigger the fee. Take the biggest fee from someone who can really pay.', entry: 'Pick someone with a green light. If two are green, take the bigger fee.' },
        { at: '.td-fees', title: 'Your fee', text: 'Ask for more and you earn more, if the seller says yes. One in a hurry will pay up. One with another offer will walk.' },
        { at: '.td-lock', title: 'The exchange rate', text: "Buyers pay in their own currency. If it falls while the ship is at sea, you get less back. Locking the rate removes that risk for a small cost, so it is worth it when the currency is swinging.", entry: 'This buyer pays in another currency. If that currency drops, you get less back. Lock the rate if it says swinging.' },
        { at: '.td-do', do: () => !picked(), title: 'Pay the seller', text: 'Press the big button to pay the seller and send the ship. If nobody can be trusted to pay you back, turn it down.' },
      ],
    },
    {
      id: 'sea',
      when: () => !!docks.run?.ships.some((s) => s.state === 'sea') && !picked(),
      ready: '.td-sea',
      steps: [
        { at: '.td-sea', title: 'Your money is at sea', text: 'This list shows who owes you and how far each ship has to go. The money comes back when it arrives, and until then you cannot lend it again.', entry: 'This shows who owes you. When the ship reaches the other side, you get your money back and your fee.' },
        { at: '.td-fx', title: 'Exchange rates', text: 'Watch for a currency that starts swinging. You can still lock the rate for a ship at sea, and sell the debt if its buyer gets into trouble.', entry: 'These are the currencies buyers pay in. Yellow means it is jumping around.' },
      ],
    },
  ],

  'seed-street': [
    {
      id: 'pitch',
      when: () => street.run?.phase === 'pitch',
      ready: '.ss-go',
      steps: [
        { title: 'You run a $20M venture fund', text: 'Startups pitch to you in the first three years and the fund runs for eight. Most startups fail. One or two big winners pay for everything, so you are looking for the rare one that can grow huge.', entry: 'New companies ask you for money. Most of them will fail, but one big winner can pay for all of the others.' },
        { at: '.ss-bottom', title: 'Meet the startups', text: 'Each startup is a building on the street. Pick one here, or tap its building, to read its pitch.' },
        { at: '.ss-card', title: 'The pitch', text: 'The deck shows yearly sales and growth, and the price they are raising at. Founders show their best side.', entry: 'This is what the founder wants you to see: their sales and how fast they grew.' },
        { at: '.ss-asks', do: () => !!street.run?.firms.some((f) => f.asked.length && f.status === 'pitch'), title: 'Ask the founder', entry: 'Press a question to see what the pitch leaves out. Green answers are good signs, red ones are warnings.', text: 'Your meeting hours are limited each year. Each question shows a number the deck leaves out: what a customer costs and is worth, whether customers stay, and how fast cash is burning.' },
        { at: '.ss-cheques', title: 'Write a cheque', text: 'A bigger cheque owns more of the company but uses more of the fund. Keep some cash back: winners raise again later.', entry: 'If the answers are good, choose how much to put in. More money buys a bigger slice of the company.' },
        { at: '.ss-go', title: 'Close the year', text: 'Meet the others first. When you have backed the ones you want (or passed), close the year to see how they grow.' },
      ],
    },
    {
      id: 'decide',
      when: () => street.run?.phase === 'decide' && !!street.run.queue.length,
      ready: '.ss-choice',
      steps: [
        { at: '.ss-choice', title: 'Decisions come to you', text: 'When a startup raises again, put in more to keep your share or sit out and own less (dilution). When a buyer makes an offer, sell now or hold for more.', entry: 'Sometimes a startup asks for more money, or a big company offers to buy it. Fast growers are worth keeping. Slow ones are not.' },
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
        { title: 'You insure ports against typhoons', text: 'Charge each port a yearly price (the premium). If a storm hits a port you cover, you pay its losses. Run four seasons and finish with more capital than you started.', entry: 'Ports pay you to protect them. If a storm hits a port you insured, you pay for the damage. Take in more than you pay out.' },
        { at: '.st-list', do: () => storm.pick !== null, title: 'Pick a port', text: 'Choose a port here or on the map to quote it. Taller stacks on the map mean more property at risk.', entry: 'Tap any port to see what it pays and how risky it is.' },
      ],
    },
    {
      id: 'book',
      when: () => storm.run?.phase === 'price' && storm.run.risks.some((k) => k.quote),
      ready: '.st-sums',
      steps: [
        { at: '.st-sums', title: 'Your book', text: 'This adds up what you would collect and your 1-in-100 year loss. Ports close together get hit by the same storm, so covering neighbours stacks up the risk. The regulator caps it.', entry: 'This is the money you would collect, and what storms cost in a normal year. You want the first number to be much bigger.' },
        { at: '.st-re', title: 'Reinsurance', text: 'Pay another insurer to take the biggest losses. It costs part of your premium, but it can save a season.' },
        { at: '.st-go', title: 'Send your quotes', text: 'When you are happy with your quotes, send them and the season starts.', entry: 'Insure a few more ports if they pay well, then send your quotes and the storms begin.' },
      ],
    },
    {
      id: 'port',
      when: () => storm.run?.phase === 'price' && storm.pick !== null,
      ready: '.st-quotes',
      steps: [
        { at: '.st-card', title: 'Expected loss', text: 'Thousands of modelled storms give this port\'s average yearly loss. Price above it to make money on average.', entry: 'This is what storms cost this port in a normal year. You should charge clearly more than that.' },
        { at: '.st-quotes', do: () => !!storm.run?.risks.some((k) => k.quote), title: 'Choose your quote', entry: 'Green means the price covers the risk. Offer a price, or press the × to look at another port.', text: 'A cheap quote wins the business but may not cover the losses. A dear one is safer, but the port may go to another insurer.' },
      ],
    },
    {
      id: 'sea',
      when: () => storm.run?.phase === 'sea',
      ready: '.st-cover',
      steps: [
        { at: '.st-cover', title: 'Storm at sea', text: 'Typhoons now cross the map. While one is out there you can still buy last-minute cover, at a price that rises as it heads for your ports.', entry: 'Storms now cross the map. If one is heading for your ports, press this to share the damage with someone else.', keys: 'Space buys cover.' },
        { at: '.st-fast', title: 'Speed', text: 'Speed the season up once you are comfortable.' },
      ],
    },
    {
      id: 'report',
      when: () => storm.run?.phase === 'report',
      ready: '.st-report',
      steps: [{ at: '.st-report', title: 'Season report', text: 'Premiums in, claims out. A quiet season is not proof you priced well, and a bad one is not proof you priced badly: check against the expected losses.', entry: 'Money in, money out, and what is left. Then you go again with the next season.' }],
    },
  ],
};

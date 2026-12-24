/**
 * "How to play" guides for every activity kind: the goal in one line, what to do step by step,
 * and what each button (and its keyboard key) does. Shown on the activity intro screen and from
 * the How to play button during a run. Keyed by the activity's `kind` (see src/activities/registry.tsx).
 * A test checks every registered kind has one.
 */
export interface HowToControl {
  /** The button as it reads on screen (or the thing you tap). */
  label: string;
  /** Keyboard shortcut, if any. */
  key?: string;
  does: string;
}

export interface HowTo {
  goal: string;
  steps: string[];
  controls: HowToControl[];
}

export const HOW_TO: Record<string, HowTo> = {
  // ── Park ──
  backpacker: {
    goal: 'Visit five cities in seven days without wasting money on fees or running out of time.',
    steps: [
      'In each city, choose how to get local money: card, cash machine or the airport kiosk.',
      'Sights pop up as you go. Take the ones worth it and skip the rest.',
      'When a shop offers to charge you in your home currency, think twice: that usually costs more.',
      'Pick the next leg (bus, train or flight). Cheaper is slower, and the clock never stops.',
      'Exchange rates move each time you travel. A weaker dollar makes everything abroad dearer.',
    ],
    controls: [
      { label: 'Card / ATM / Kiosk', key: '1 2 3', does: 'Choose how you get local money in this city.' },
      { label: 'Pay', key: 'L', does: 'Take the sight and pay for it (in local money or your home currency).' },
      { label: 'Skip', key: 'S', does: 'Walk past this sight and keep your money.' },
      { label: 'Route buttons', does: 'Travel to the next city. Each shows the hours it takes and the price.' },
    ],
  },
  landlord: {
    goal: 'Own a rental home for three years and come out ahead without running out of cash.',
    steps: [
      'Pick a home: compare the price, the rent it can earn and its condition.',
      'Choose a down payment. A bigger one means a smaller mortgage each month, and 20% avoids mortgage insurance.',
      'Choose a fixed loan, or an adjustable one that starts cheaper and moves to the market rate after a year.',
      'Months tick by on their own. When the home is empty, choose a tenant from the offers.',
      'Repairs come up. Fixing them costs money now; leaving them can cost more later.',
    ],
    controls: [
      { label: 'Home cards', does: 'Select the home you want to buy.' },
      { label: 'Down payment %', does: 'Choose how much you pay up front.' },
      { label: 'Buy it', does: 'Buy the home and start the three years.' },
      { label: 'Tenant offers', does: 'Accept a tenant. Check their credit score and income compared with the rent.' },
      { label: 'Fix it now', key: 'F', does: 'Pay for the repair straight away.' },
    ],
  },
  petHotel: {
    goal: 'Run the pet hotel for a week, keep every guest happy and finish with the most profit.',
    steps: [
      'First pick an insurance plan, or none. A higher premium buys a lower deductible, and a vet emergency is coming.',
      'Set the price for each night, then open up. Pet food gets dearer from night three.',
      'Guests show what they need (food, a walk, play). Tap their kennel to look after them before their patience runs out.',
    ],
    controls: [
      { label: 'Insure / Take the risk', does: 'Pay for a week of cover, or go without it.' },
      { label: 'Open for the night', does: 'Start the night at the price you set.' },
      { label: 'Kennel buttons', key: '1 to 4', does: 'Look after the guest in that kennel.' },
    ],
  },
  flipRoom: {
    goal: 'Furnish rooms for three clients that fit their style and stay inside their budget.',
    steps: [
      'Each client has a room, a style and a budget, and you have 35 seconds.',
      'Furniture offers slide past. Buy the pieces that fit; pass on the rest.',
      'Watch out for fake sales, pay-later prices that add 10%, and a sudden budget cut.',
      'Hand the room over when it is done, or when time runs out.',
    ],
    controls: [
      { label: 'Buy it', key: 'Space or Enter', does: 'Put the offered piece in the room.' },
      { label: 'Pass', key: '→', does: 'Skip this offer and see the next one.' },
      { label: 'Hand the room over now', does: 'Finish this client early.' },
    ],
  },
  clawOfOdds: {
    goal: 'Learn how the odds work: decide when to keep playing and when to walk away.',
    steps: [
      'The machine lists every prize, its chance and what it is worth. Each grab costs a token.',
      'Multiply chance by prize and add them up: that is what a grab is worth on average.',
      'Some grabs win, most do not. Watch what happens to your tokens over time.',
      'Cash out whenever you like.',
    ],
    controls: [
      { label: 'Grab (1 token)', does: 'Spend a token on one go of the claw.' },
      { label: 'Cash out and walk away', does: 'Stop and keep what you have.' },
    ],
  },
  compoundRunner: {
    goal: 'Collect coins and dodge the impulse-buy shops while your pot grows on its own.',
    steps: ['Switch lanes to catch coins and avoid shops.', 'Every few seconds your pot grows by a share of what is already in it: that is compounding.', 'The market drops 30% once, just past halfway. What you had invested, and when, decides how much it hurts.'],
    controls: [
      { label: '← Left', key: '←', does: 'Move one lane left.' },
      { label: 'Right →', key: '→', does: 'Move one lane right.' },
    ],
  },
  scamSmash: {
    goal: 'Smash every scam message in 60 seconds, and leave the real ones alone.',
    steps: ['Messages pop up all over the screen.', 'Read each one quickly. Tap the scams to smash them. Some look professional, and some real ones look odd.', 'Smashing a real message costs you points.'],
    controls: [{ label: 'A message', does: 'Tap it to smash it as a scam.' }],
  },
  mayor: {
    goal: 'Run the city for a year and keep people happy without draining the treasury.',
    steps: [
      'Set the tax rate. Higher taxes fill the treasury but make people less happy.',
      'Choose a service to build, then tap a neighbourhood that needs it. Every service has a monthly upkeep.',
      'Answer petitions and grant offers as they arrive.',
      'When a storm hits, decide how to pay for the repairs.',
      'Owe more than $120k and the city is downgraded: all your borrowing then costs 10% instead of 6%.',
    ],
    controls: [
      { label: 'Tax slider', does: 'Raise or lower the tax rate.' },
      { label: 'Build buttons', does: 'Pick which service (school, clinic, bus line, fire station, park) to build next.' },
      { label: 'Neighbourhood tiles', does: 'Build the chosen service there. The colour shows how happy people are.' },
      { label: 'Storm choices', does: 'Pay from the treasury, issue a bond (borrow), raise taxes or close a service.' },
      { label: 'Grant / Decline', does: 'Accept money that must be spent on a certain service, or turn it down.' },
    ],
  },
  mysteryRooms: {
    goal: 'Escape five rooms by spotting the real mistakes in each money document.',
    steps: [
      'Each room is a document: a bill, a receipt, a payslip and so on.',
      'Tap the lines that are really wrong to unlock the door. You are not told how many there are.',
      'One line per room is a red herring. A wrong tap costs 12 seconds on the shared clock.',
    ],
    controls: [{ label: 'Document lines', does: 'Tap a line you think is wrong.' }],
  },
  dropDay: {
    goal: 'Run three limited clothing drops and make a profit without being stuck with leftovers.',
    steps: [
      'Plan each drop: choose the fabric, how many to make and the price.',
      'Launch it. For 35 seconds, hype rises and falls.',
      'Reprice, restock or mark down as you go. Anything left over sells below cost.',
      'About one buyer in eight sends theirs back for a full refund, so plan for returns.',
    ],
    controls: [
      { label: 'Plan options', does: 'Set fabric, quantity and price before the drop.' },
      { label: 'Launch the drop', does: 'Start selling.' },
      { label: 'Restock', does: 'Rush order more (it takes a few seconds to arrive).' },
      { label: 'Mark down 20%', does: 'Cut the price to sell faster.' },
    ],
  },
  scoreClimber: {
    goal: 'Climb as high as you can: your height is your credit score after two years.',
    steps: [
      'Purchases come up. Put each one on the credit card, pay by debit or skip it.',
      'Each month a statement arrives. Paying in full builds a solid platform.',
      'Paying only the minimum cracks it and interest piles up. Skipping leaves a gap.',
      'Miss one payment and the card moves to a 29.99% penalty rate for good.',
    ],
    controls: [
      { label: '← Card', key: '← or C', does: 'Put this purchase on the credit card.' },
      { label: 'Debit →', key: '→ or D', does: 'Pay now with money you already have.' },
      { label: '↓ Skip', key: '↓ or S', does: 'Do not buy it.' },
      { label: 'Pay in full', key: '1', does: 'Clear the whole statement. No interest.' },
      { label: 'Pay minimum', key: '2', does: 'Pay a little. The rest grows with interest.' },
      { label: 'Skip it', key: '3', does: 'Pay nothing this month. Your score drops.' },
    ],
  },
  runTheBank: {
    goal: 'Run a bank for one year: earn more on loans than you pay on savings, and never run out of cash.',
    steps: [
      'You take over a bank with some loans already made. Set the savings rate you pay and the loan rate you charge.',
      'Two big loan applications come in each month. Approve the safe ones and decline the risky ones.',
      'Four times a year the clock stops for a bigger call: a costly deposit, a borrower falling behind, the bank examiner and an offer for your loans.',
      'Halfway through the year the central bank raises rates. Savers want more at once, but loans you already made keep their old rate.',
      'Keep enough cash in the vault for people taking their savings out.',
    ],
    controls: [
      { label: 'Rate sliders', does: 'Set the savings rate you pay and the loan rate you charge. Compare them with the rival bank.' },
      { label: 'Approve →', key: '→ or Y', does: 'Lend to this applicant.' },
      { label: '← Decline', key: '← or N', does: 'Turn this application down.' },
      { label: 'Emergency borrow', does: 'Borrow from the central bank if the vault runs low (it costs interest).' },
    ],
  },
  seedStreet: {
    goal: 'Turn a $20M fund into as much as you can in eight years. Returning 3x is excellent.',
    steps: [
      'New startups pitch in the first three years. Tap one to open its file.',
      'The growth in the deck can be bought with adverts. Spend your hours on the numbers underneath it.',
      'Write cheques to several. Most will not make it, and you need a few tries to own a winner.',
      'When a company raises again, putting in your part keeps your share. Follow the strong ones and let the weak ones go.',
      'Buyout offers are safe money now against a chance of much more later.',
    ],
    controls: [
      { label: 'Turn the model', does: 'Drag left or right.' },
      { label: 'Open a file', does: 'Tap a building, or a name along the bottom.' },
      { label: 'Underlined words', does: 'Point at or tap one for a plain definition.' },
    ],
  },
  stormDesk: {
    goal: 'Grow your capital over four typhoon seasons without letting one storm wipe you out.',
    steps: [
      'Tap a port. Compare what others charge with its expected loss, and only quote where the price is well above the risk.',
      'Asking more earns more, but fewer ports say yes.',
      'Watch the 1-in-100 year bar. Ports close together are hit by the same storm, so it jumps when you bunch up.',
      'Reinsurance pays the part of a bad year above $10M. Buy it when that bar gets long.',
      'Send your quotes. While a storm is at sea, last-minute cover gets dearer as it heads for your ports.',
    ],
    controls: [
      { label: 'Open a port', does: 'Tap its stack on the map, or its name in the list.' },
      { label: 'Last-minute cover', key: 'Space', does: 'Pass 70% of this storm to someone else.' },
      { label: 'Underlined words', does: 'Point at or tap one for a plain definition.' },
    ],
  },
  loanDesk: {
    goal: 'Make loans that earn the bank money on average, and turn down the ones that cannot.',
    steps: [
      'Read the application, then compare it with the pay record and credit report. They do not always agree.',
      'Tap a real figure to put it on your worksheet in place of what the form says.',
      'Ask a question or two. The answer changes the risk.',
      'Set a rate. It has to cover the 3% paid to savers and the chance of not being repaid, but a high one sends good borrowers elsewhere.',
      'After the last person, five years pass and you see who paid. You are marked on sound decisions, not luck.',
    ],
    controls: [
      { label: 'Figures on the papers', does: 'Tap to copy one to your worksheet.' },
      { label: 'Rate slider', does: 'Set the interest rate you will offer.' },
      { label: 'Underlined words', does: 'Point at or tap one for a plain definition.' },
    ],
  },
  auctionRoom: {
    goal: 'Buy good companies at auction for less than they are worth, and let the rest go.',
    steps: [
      'Read the catalogue. Yearly profit (EBITDA) times a fair multiple, less what the company owes, is what the shares are worth.',
      'Pay advisers to check the profit, the customers and the debts. Each check can turn up a problem the seller left out.',
      'Set the sliders to what you believe now. They give your walk-away price and the return you can expect.',
      'Bid while the price is under your number, and let it go when it is not. Rivals who run out of room sit back.',
      'Each deal then plays forward five years and shows where the return came from.',
    ],
    controls: [
      { label: 'Bid', key: 'Space', does: 'Raise your paddle at the next price.' },
      { label: 'Let it go', does: 'Stop bidding on this lot.' },
      { label: 'Underlined words', does: 'Point at or tap one for a plain definition.' },
    ],
  },
  earningsDesk: {
    goal: 'Make money for the fund without taking a loss that closes your book.',
    steps: [
      'Read the accounts. Slower-paying customers, unsold goods or profits without cash are warnings. The reverse is a good sign.',
      'Open Valuation to see how much growth the price already assumes. The higher that is above last year, the better the report has to be.',
      'Go long if you expect a surprise for the better, short if worse. Keep it small enough that one expected move costs 1% to 2% of the book.',
      'When the report lands, check guidance and the notes, then open the market. Prices tend to drift the way guidance points and give back one-time gains.',
      'Down 5% and your limits are halved. Down 10% and your book is closed.',
    ],
    controls: [
      { label: 'Sliders', does: 'Set your position, options and your own growth estimate.' },
      { label: 'Buy and Sell', does: 'Trade $1M at a time while the market is open.' },
      { label: 'Underlined words', does: 'Point at or tap one for a plain definition.' },
    ],
  },
  policyBand: {
    goal: 'Keep your dollar in its band and inflation near 2% for three years, without emptying the reserves.',
    steps: [
      'Your dollar is the balloon. The two strings of lanterns are the policy band. Arrows show which way the market is pushing.',
      'Buying your dollar lifts it and uses up foreign reserves. Selling it pushes it down and refills them, but puts more money about, which warms prices.',
      'The path is for prices. A steeper band means a stronger dollar and cheaper imports, so inflation cools. A flat one helps exporters, and prices pick up.',
      'Read every headline. If the push will pass, lean against it with reserves. If it is here to stay, change the path. You can change it only every few seconds.',
      'At the edge, speculators win money from you each time the band breaks. With low reserves they pile on. Hold them off and they pay you instead.',
      'Once a year you can move the whole band to where the dollar is. It saves you now, but traders trust the band less afterwards.',
    ],
    controls: [
      { label: 'Buy or sell your dollar', key: 'W and S, or the up and down arrows', does: 'Hold to push. Let go to stop.' },
      { label: 'Path of the band', key: '1, 2, 3', does: 'Flat, gentle or steep.' },
      { label: 'Move the band', key: 'C', does: 'Once a year.' },
    ],
  },
  startupOffer: {
    goal: 'Make the right call at three startups: which offer to take, when to trade, and when to go.',
    steps: [
      'An offer is worth its pay plus the chance it works times your slice. Pay is certain. The slice usually ends at nothing.',
      'Options alone tell you nothing. Ask how many shares there are: 100,000 options can be a smaller slice than 5,000.',
      'You earn your slice over four years. Nothing is yours until the first year is up, then a quarter arrives at once and the rest month by month.',
      'New rounds cut your slice but grow the pie. That is a good sign, not a loss.',
      'Watch the runway. When news turns bad, the company will probably shut when its cash is gone, and you lose months of pay as well. If the first year is nearly up, wait for it.',
      'When you leave you have 90 days to buy your vested shares. Pay only if the chance times the payout beats the price. In a small sale, investors are paid back first.',
    ],
    controls: [
      { label: 'Join', key: '1, 2, 3', does: 'Takes that offer. Ask uncovers a hidden fact, but you only get a few questions.' },
      { label: 'Leave for a safe job', key: 'L', does: 'Quits at any moment. You keep only what has vested.' },
      { label: 'Answer a question', key: 'Y or N', does: 'Time stops while you decide.' },
    ],
  },
  tapPay: {
    goal: 'Make the most profit each shift by checking only the payments that are worth checking.',
    steps: [
      'You earn a fee each time someone pays. If the card is fake, you lose the whole amount, which is many times the fee.',
      'Each gate has three settings. Tap is fast and checks nothing. PIN takes twice as long and stops 6 in 10 fakes. ID check stops them all, but takes five times as long as a tap.',
      'A queue holds six people. After that new customers give up, and their fees go with them. So a check costs you most where the crowd is thickest.',
      'Compare the likely loss with the cost of waiting. A thief takes $250 at the trains but $4,000 at the phones, so the same alarm calls for a different answer.',
      'An alarm is only a hint. Most of them are honest people, and when the ferry docks even more are. Do not stop a whole queue for one alarm at a cheap gate.',
      'The card gang always goes for the gate where it can take the most. Close one door and it tries the next.',
    ],
    controls: [
      { label: 'Tap, PIN or ID check', key: '1 to 4', does: 'Sets how strict a gate is. You can tap the gate itself too.' },
      { label: 'Open the gates', key: 'Space', does: 'Starts the shift.' },
    ],
  },
  giltDesk: {
    goal: 'Earn from your clients, and have the beam level each time the Bank changes interest rates.',
    steps: [
      'Clients sell you bonds or buy them from you, and you earn a little on each trade. Bonds you own go on the right of the beam. Bonds you owe go on the left.',
      'When rates rise, bonds lose value: you lose on what you own and gain on what you owe. When rates fall, it is the other way round. On a level beam the two cancel out.',
      'A bond sits as far out as its duration, 2, 8 or 16 years. So £5M of 30-year bonds pulls as hard as £40M of 2-year bonds.',
      'Trading with other dealers costs a little each time, so let one client balance another when you can. Some clients offer you a bad price. Turn them down.',
      'The headline hints which way rates will go, and it is right about three times in four. A small lean that way is fine. A big one is a gamble.',
      'If the beam stays on the floor for more than three seconds, the risk desk sells everything at a poor price. At higher ranks long and short rates move apart, so balance long bonds with long bonds.',
    ],
    controls: [
      { label: 'Deal or No thanks', key: 'Y and N', does: 'Answer the client at your counter before they walk out.' },
      { label: 'Buy and Sell', key: 'Left and Right', does: 'Add weight to a side with the bond you picked (1, 2 or 3). You can tap the beam too.' },
      { label: 'Ready for the Bank', key: 'Space', does: 'Once everyone is served, hear the decision early.' },
    ],
  },
  ipoBell: {
    goal: 'Open each company at a price buyers will still be happy with at the end of the day.',
    steps: [
      'Orders land on the wall as blocks. A block is as wide as the shares it asks for, and sits on the row of the most it will pay. Everyone at or above the gold bar is in, and they all pay the same price.',
      'The wall looks fuller than it is. Fast traders sell on day one, and some buyers ask for double what they want. Check a record to see who keeps their shares and what they really want.',
      'The best price is usually the highest row where keepers alone take every share. Leave them a little to gain: 5 to 18% on day one is fair.',
      'Put up to three keepers first in line. They get all the shares they want before anyone else is cut back.',
      'Bad news can hit while the book is open. Every buyer drops a row, so look at your price again.',
      'You sell 15% more shares than there are. Halfway through day one, buy them in the market if the price has dropped, or take them from the company if it has gone up.',
    ],
    controls: [
      { label: 'Move the price', key: 'Up and Down', does: 'Drag the gold bar, tap a row, or use + and −.' },
      { label: 'Tap a block', key: 'C to check', does: 'See who it is, check their record, or put them first in line.' },
      { label: 'Ring the bell', key: 'Space', does: 'Closes the book and opens the shares at your price.' },
    ],
  },
  cafeCash: {
    goal: 'Grow the café over twelve weeks without the cash tank running dry.',
    steps: [
      'The tank is all the cash you have. Sales drop in all week. Bills roll in from the left, and money clients owe you from the right. The closer a capsule is, the sooner it is due.',
      'The chart shows your cash for the next six weeks if nothing changes. Below zero means a bill you cannot pay.',
      'Offers come to the counter. Ask two things: does it make money, and can the tank carry the costs until the client pays? Check who the client is too. Some pay late, and some pay half.',
      'Ask for half up front when a job is worth doing but too big to carry. Clients who can choose may walk away.',
      'Tap a capsule to deal with it. A supplier waits two more weeks for 5% extra, and a good client pays now for 4% less. Wages, rent and tax never wait.',
      'The credit line covers a gap and charges interest every week. Miss two bills and the café closes, however much profit it makes.',
    ],
    controls: [
      { label: 'Answer an offer', key: '1 to 3', does: 'Take it, ask for half up front, or say no.' },
      { label: 'Tap a capsule', does: 'Pay a bill later, or get paid sooner.' },
      { label: 'Borrow and pay back', key: 'B and R', does: 'Draw on the credit line $1,000 at a time.' },
    ],
  },
  tradeDocks: {
    goal: 'Pay sellers for cargo on its way abroad, and get paid back with a profit.',
    steps: [
      'Tap a ship and read the file. The seller wants paying now; the buyer pays when the ship arrives.',
      "Pick who should pay you back. A letter of credit is the buyer's bank, buying the invoice is the buyer, and an unsecured loan is the seller. The weaker the promise, the bigger the fee.",
      'Check the papers when something looks odd, and before any letter of credit. One mistake lets the bank refuse, and some cargo does not exist.',
      'Set your fee. A seller in a hurry will pay more, and one with another offer will not.',
      'Buyers pay in their own currency. Lock the rate when it is swinging, and save the cost when it is steady.',
      'Watch the ships. If a buyer gets into trouble, sell the debt or trust whoever owes you. Fall below $15M and head office closes your desk.',
    ],
    controls: [
      { label: 'Open a ship', does: 'Tap it at the dock, or its name in the list.' },
      { label: 'Who pays you back', key: '1 to 3', does: "Buyer's bank, buyer or seller." },
      { label: 'Lock the rate', key: 'L', does: "Fix today's exchange rate for a small cost." },
      { label: 'Check papers', key: 'C', does: 'Find mistakes and fakes.' },
      { label: 'Pay or turn down', key: 'Space and X', does: 'Send the ship, or leave it to another bank.' },
    ],
  },
  roadTrip: {
    goal: 'Find out what a car really costs over a year, beyond its price tag.',
    steps: [
      'Pick a car and a way to pay for it.',
      'Hit the road and drive a year of it around the park. Fuel, insurance and repairs come up as you go, and petrol jumps 45% halfway through the year.',
      'Come back to see the real total.',
    ],
    controls: [
      { label: 'Car cards', does: 'Choose a car.' },
      { label: 'Payment cards', does: 'Choose cash, a loan or a lease.' },
      { label: 'Hit the road', does: 'Start driving.' },
      { label: 'Try a different car', does: 'Go back and compare another choice.' },
    ],
  },
  lifeIn60: {
    goal: 'Live a year as a 16-year-old in about a minute and see where your choices lead.',
    steps: [
      'A card shows a choice. Swipe it left or right.',
      'Watch your cash, savings, happiness and stress change.',
      'In August a $400 emergency always lands. Your savings decide whether it hurts.',
      'Different choices lead to different endings. Try to collect them all.',
    ],
    controls: [
      { label: '←', key: '←', does: 'Choose the left option.' },
      { label: '→', key: '→', does: 'Choose the right option.' },
    ],
  },
  job: {
    goal: 'Work a shift and earn a paycheck.',
    steps: [
      'Pick a job from the board. Better jobs unlock as you level up.',
      'Play the job\'s quick skill game: making change, remembering orders, sorting shelves, adding receipts, typing or fixing bugs.',
      'Your pay stub shows what you earned, what came out in tax and your take-home pay.',
    ],
    controls: [
      { label: 'Work a shift', does: 'Start the job you picked.' },
      { label: 'Skill game buttons', does: 'Each job explains its game on screen. Faster and more accurate means better pay.' },
      { label: 'Finish shift', does: 'Take your pay stub and finish.' },
    ],
  },

  // ── New York ──
  investorChair: {
    goal: 'Back the startups that will succeed, at a fair price.',
    steps: [
      'Eight founders pitch. Each asks for money.',
      'Choose how much of the company (equity) you want in return, then make your offer.',
      'They may counter. Accept, haggle or pass. A rival might snap the deal up.',
      'Then five years fly by and you see how each company did. Winners sell new shares to grow, which dilutes your slice by 10 to 25%.',
    ],
    controls: [
      { label: 'Equity slider', key: '↑ ↓', does: 'Ask for more or less of the company.' },
      { label: 'Make the offer', key: 'Enter', does: 'Send your offer to the founder.' },
      { label: 'Accept', key: 'A', does: 'Take the founder\'s counter-offer.' },
      { label: 'Pass', key: '← or P', does: 'Do not invest in this one.' },
    ],
  },
  feedCheck: {
    goal: 'Decide which money posts to trust. Following bad advice costs you.',
    steps: [
      'Posts appear in a phone feed every few seconds.',
      'Follow a post and your portfolio acts on it. Skip it and nothing happens.',
      'Results land a couple of posts later. At the end you see who was worth trusting.',
      'Some traps look respectable: near-identical names, one good year picked out, backtests and very high yields. Some good advice comes from nobodies.',
    ],
    controls: [
      { label: 'Follow (act on it) →', key: '→ or F', does: 'Act on this post\'s advice.' },
      { label: '← Skip', key: '← or S', does: 'Ignore this post.' },
    ],
  },
  timeMachine: {
    goal: 'Invest from 1928 to 2024 and stay calm through every real market crash.',
    steps: [
      'Set your mix of stocks, bonds and cash, then press Go.',
      'A year passes every second or so.',
      'At each real panic, the front page asks: hold on, or sell everything?',
      'Selling at a profit costs 15% capital gains tax, so every sale has to be worth the bill.',
      'If you sold, you can get back in later.',
    ],
    controls: [
      { label: 'Go!', does: 'Start the ride through history.' },
      { label: 'Hold on', key: '← or H', does: 'Stay invested through the crash.' },
      { label: 'Sell everything', key: '→ or S', does: 'Move it all to cash.' },
      { label: 'Get back in', key: 'B', does: 'Reinvest your cash in the market.' },
    ],
  },
  fantasyLeague: {
    goal: 'Draft a team of companies and finish the season ahead of the other two managers.',
    steps: [
      'Take turns picking companies with two computer managers.',
      'Before the season, you can name a captain: it holds 40% of your money, for better or worse.',
      'A twelve-week season plays out with slumps, scandals and booms.',
      'Swap a player for a free agent if you want (it costs a fee).',
      'At the trade deadline, hold or swap your worst performer.',
    ],
    controls: [
      { label: 'Company cards', does: 'Draft that company onto your team.' },
      { label: 'Swap', does: 'Trade a player for a free agent.' },
      { label: 'Hold', key: '← or H', does: 'Keep your worst performer at the deadline.' },
      { label: 'Swap for...', key: '→ or S', does: 'Trade your worst performer at the deadline.' },
    ],
  },
  fundManager: {
    goal: 'Manage money for four clients for ten years and keep them on track to their goals.',
    steps: [
      'Set each client\'s mix: how much goes into stocks. The Arts Trust pays out 4% every year and still has to keep up with inflation.',
      'Choose your fund family: low-cost index funds or star-manager active funds.',
      'Ten years run by, a quarter every few seconds.',
      'When a client phones in a panic, calm them or sell for them. Rebalance whenever you like.',
    ],
    controls: [
      { label: '− / +', does: 'Lower or raise a client\'s share in stocks.' },
      { label: 'Index / Active funds', does: 'Choose the funds you use. Note the yearly fee on each.' },
      { label: 'Start the ten years', does: 'Begin.' },
      { label: 'Calm them', key: '← or C', does: 'Stick to the plan.' },
      { label: 'Sell everything', key: '→ or S', does: 'Move the client to cash.' },
    ],
  },
  tradingFloor: {
    goal: 'Beat the index-fund investor on the scoreboard by trading stocks.',
    steps: [
      'Hold a stock\'s button down to own it. Let go to sell.',
      'News flashes on the big board and moves the prices.',
      'Or park everything in the index fund and ride the whole market.',
      'You can borrow to double a trade. Losses double too, and if your own share drops below 40% the broker sells you out.',
    ],
    controls: [
      { label: 'Stock buttons (hold)', key: '1 2 3 (hold)', does: 'Own that stock while held. Release to sell.' },
      { label: 'Index fund', key: 'I', does: 'Put everything in the index fund.' },
      { label: 'Borrow to double up', does: 'Buy your next stock with as much again on loan.' },
    ],
  },
  startups: {
    goal: 'Back the startups you believe in with your budget.',
    steps: ['Read each pitch.', 'Use − and + to decide how much to put into each one.', 'Confirm to see how your picks did.'],
    controls: [
      { label: '− / +', does: 'Take money out of or put money into a pitch.' },
      { label: 'Invest! / Skip all pitches', does: 'Lock in your choices (or back none of them).' },
      { label: 'See my stars', does: 'Finish and see your result.' },
    ],
  },

  // ── London ──
  budgetSurvival: {
    goal: 'Get through a whole month on your pay without your Needs jar running dry.',
    steps: [
      'You work shifts, so every payday is different. Split each one into three jars: Needs, Wants and Savings. Rent comes out of Needs straight away.',
      'A £90 insurance bill lands in week 3. Put a little aside for it early.',
      'Then each day brings a card: a bill, a treat or a free trial. Decide yes or no.',
      'At the end of each week, pick a perk.',
      'When Needs and Savings are both empty, you go overdrawn and pay a £25 fee.',
    ],
    controls: [
      { label: '+£10 / −£10', key: '1 2 3', does: 'Move £10 into or out of a jar. The keys add to Needs, Wants and Savings.' },
      { label: 'Split the rest 50/30/20', does: 'Share out what is left: half to Needs, 30% to Wants, 20% to Savings.' },
      { label: 'Start the week', key: 'Enter', does: 'Lock in the jars and start the days.' },
      { label: 'Pay it / Keep it', key: 'Y', does: 'Say yes to today\'s card.' },
      { label: 'Skip / Cancel', key: 'N', does: 'Say no to today\'s card.' },
    ],
  },
  twinLives: {
    goal: 'Follow two twins for fifteen years: one rents, one buys. See who ends up better off.',
    steps: [
      'The years tick by on their own.',
      'When life throws a choice at one twin, their side lights up and waits for you.',
      'Watch for the slow ones: a managed fund\'s yearly fee, a floating mortgage rate, interest-only payments.',
      'At the end you see what each choice was worth by year 15.',
    ],
    controls: [
      { label: 'Left choice', key: '1 or ←', does: 'Pick the first option for that twin.' },
      { label: 'Right choice', key: '2 or →', does: 'Pick the second option for that twin.' },
    ],
  },
  exchangeRush: {
    goal: 'Run a currency booth: earn from each exchange without scaring customers away.',
    steps: [
      'Travellers step up one at a time to buy or sell euros.',
      'Choose a margin. A bigger margin earns more, but they may walk to the "0% commission" booth.',
      'Keep enough euros in the drawer.',
      'Halfway through, the Bank of England makes an announcement. The euros you hold could gain or lose 5% or so. Sell some, pay £12 to hedge, or take the risk.',
    ],
    controls: [
      { label: 'Margin buttons', does: 'Quote this traveller a rate. Each shows what they get and what you earn.' },
      { label: 'Buy from the bank', key: 'B', does: 'Restock your drawer with euros.' },
      { label: 'Sell to the bank', key: 'S', does: 'Turn spare euros back into pounds.' },
      { label: 'Hedge the drawer', key: 'H', does: 'Lock today\'s rate before the news. You neither gain nor lose.' },
    ],
  },
  shopkeeper: {
    goal: 'Run a corner shop for six days and make a profit.',
    steps: [
      'Each morning, check the forecast, order stock and set your prices. The forecast is right about three days in four.',
      'Open up. Customers buy what is on the shelf.',
      'Some pay with a note: pick the right change before they get fed up.',
      'On day 4 a supermarket opens nearby and shoppers expect lower prices.',
    ],
    controls: [
      { label: '−5 / −1 / +1 / +5', does: 'Change how many of an item you order.' },
      { label: '−10p / +10p', does: 'Lower or raise an item\'s price.' },
      { label: 'Pay for stock and open', key: 'Enter', does: 'Buy the stock and start the day.' },
      { label: 'Change buttons', does: 'Hand the customer that amount of change.' },
    ],
  },
  saleDay: {
    goal: 'Get everything on your wish list at a good price, without overspending.',
    steps: [
      'Deal cards fly past every few seconds.',
      'Buy now, pay later or skip each one. If you cannot cover the later payments, you pay late fees.',
      'Read the small print. A 20% code or a delivery charge changes the real price.',
      'At the till, say yes or no to the add-ons.',
    ],
    controls: [
      { label: 'Buy now', key: 'B', does: 'Buy it with your money today.' },
      { label: 'Pay later', key: 'L', does: 'Take it now and pay in instalments.' },
      { label: 'Skip', key: 'S', does: 'Let this deal go.' },
      { label: 'Yes please / No thanks', key: 'Y / N', does: 'Accept or turn down the add-on at the till.' },
    ],
  },
  marketSweep: {
    goal: 'Buy everything on your shopping list for the least money.',
    steps: [
      'Three timed shopping trips. Each stall sells different sizes and deals.',
      'Tap an offer at another stall to walk there (walking takes time), then tap it again to buy.',
      'Some tags leave out the unit price, so work it out. Compare it to spot shrunken packs, "3 for" deals and creeping prices.',
      'Grab coupons as they fly past.',
    ],
    controls: [
      { label: 'An offer', key: '1 to 6', does: 'First tap walks to that stall (or press its number), the next tap buys.' },
      { label: 'Coupon!', key: 'C', does: 'Grab the coupon before it flies away.' },
    ],
  },

  // ── Hong Kong ──
  lemonadeEmpire: {
    goal: 'Grow one lemonade stand into an empire over ten days.',
    steps: [
      'Each morning set your recipe, how many cups to make and the price.',
      'Choose how to grow: open more stands, franchise or buy the rival chain. A lower royalty brings franchisees in faster.',
      'A frost makes lemons cost 50% more for three days. Decide whether to raise your price or take a smaller margin.',
      'Open up and adjust the price as the queue reacts.',
    ],
    controls: [
      { label: 'Recipe buttons', does: 'Pick a recipe. Better ones cost more per cup.' },
      { label: 'Cups − / +', key: '↓ ↑', does: 'Make fewer or more cups.' },
      { label: 'Price − / +', key: '← →', does: 'Lower or raise the price, even while open.' },
      { label: 'Grow buttons', does: 'Open a stand, franchise or buy the rival.' },
      { label: 'Open the stand', key: 'Enter', does: 'Start selling for the day.' },
      { label: 'Pour away / Sell anyway', key: '1 / 2', does: 'What to do with a batch that went sour.' },
    ],
  },
  dimSumDash: {
    goal: 'Earn the most in a delivery shift, after your costs.',
    steps: [
      'Order offers pop up. Each shows the pay and how far it goes.',
      'Accept the ones worth it and skip the rest. The scooter leaves with whatever is in the bag.',
      'Take five offers in a row without a skip and the app pays a HK$30 bonus. Ask whether the bad ones cost you more.',
      'Be careful with huge tips. Some customers take them back after the food arrives.',
    ],
    controls: [
      { label: 'Accept', key: 'A or 1 / 2', does: 'Add this order to the bag.' },
      { label: 'Skip', key: 'S', does: 'Turn this order down.' },
    ],
  },
  ledgerDetective: {
    goal: 'Solve three cases: match the receipts, find the fakes and name who is behind them.',
    steps: [
      'Each receipt should match a payment in the bank statement. Tap the line it explains.',
      'Flag fakes: no tax number, or an invoice number that is used twice.',
      'From case 2, not every odd payment is theft. A supplier may be paid twice, and a gap that divides by 9 means two digits were swapped.',
      'When the receipts are done, accuse the person behind the unexplained payments.',
    ],
    controls: [
      { label: 'Bank statement lines', does: 'Match the current receipt to this payment.' },
      { label: 'Flag as fake', key: 'F', does: 'Mark this receipt as made up.' },
      { label: 'Suspect cards', key: '1 to 4', does: 'Accuse that person.' },
    ],
  },
  garageGlobal: {
    goal: 'Grow a garage startup into a global company over twelve quarters.',
    steps: [
      'First agree how to split the company with your co-founder.',
      'Each quarter ticks by on its own. Hire, open branches, set marketing and choose the company structure.',
      'Events pause the game until you decide.',
      'New people work at half speed for one quarter, so hire before you need them. Profits are taxed.',
      'Need cash? A bank loan costs 2% a quarter. An investor costs a share of the company forever.',
    ],
    controls: [
      { label: 'Fifty-fifty today / with vesting', key: '1 / 2', does: 'Choose how the co-founder earns their share.' },
      { label: 'Hire', key: 'H', does: 'Add a worker.' },
      { label: 'Let one go', key: 'F', does: 'Remove a worker to save costs.' },
      { label: 'Open a branch', key: 'B', does: 'Expand to a new place.' },
      { label: 'Marketing', key: 'M', does: 'Cycle the marketing level.' },
      { label: 'Borrow / Repay', key: 'L / R', does: 'Take a HK$30,000 bank loan, or pay one back.' },
      { label: 'Register as an LLC', does: 'Change the company structure to protect your own money.' },
      { label: 'Yes / No', key: 'Y / N', does: 'Answer an event.' },
    ],
  },
  cargoCaptain: {
    goal: 'Trade goods between ports and finish with the most money.',
    steps: [
      'At each port, sell what you carry and buy goods that are cheap here.',
      'Decide whether to insure your cargo, then pick where to sail. Longer trips burn more fuel, and its price changes.',
      'Sometimes a buyer offers a contract: a fixed price for crates delivered by a set voyage. Miss it and pay a penalty.',
      'At sea, storms and tariffs happen. On the quay, beware offers that are too good to be true.',
    ],
    controls: [
      { label: 'Buy 10 / Sell 10 / Sell all', does: 'Trade that good at this port\'s price.' },
      { label: 'Insure', key: 'I', does: 'Pay to protect the cargo on this voyage.' },
      { label: 'Sail to...', key: '1 to 4', does: 'Leave for that port.' },
      { label: 'Deal / No thanks', does: 'Answer a buyer\'s offer on the quay.' },
      { label: 'Sign / Deliver', key: 'C / D', does: 'Sign a delivery contract, or hand over the crates.' },
    ],
  },
  nightRush: {
    goal: 'Run a night market stall and make the most profit.',
    steps: [
      'In the afternoon, check the forecast and the wholesale price, order fish balls and set your price.',
      'You can only serve so many alone. On a busy night a helper costs HK$70 and doubles your speed.',
      'Open the stall and serve the queue as fast as you can.',
      'Nudge the chalkboard price as the night goes on.',
    ],
    controls: [
      { label: 'Order − / +', key: '← →', does: 'Order fewer or more batches.' },
      { label: 'Price −1 / +1', key: '↓ ↑', does: 'Change the price.' },
      { label: 'Hire a helper', key: 'H', does: 'Pay for a faster stall tonight.' },
      { label: 'Open the stall', key: 'Enter', does: 'Start the night.' },
      { label: 'Serve', key: 'Space', does: 'Serve the next customer.' },
    ],
  },

  // ── San Francisco ──
  shiftGames: {
    goal: 'Work a week of shifts, earn a promotion and see what tax takes from your paycheck.',
    steps: [
      'On your first day, choose how much goes into your 401(k). Your employer matches up to 5% of your pay, but bills are due on Friday.',
      'Pick a job each day from the board.',
      'Play its quick game to do the shift well.',
      'Pass the promotion test, and decide whether to take a double shift.',
      'On Friday, knock the taxes off your gross pay to see your take-home.',
    ],
    controls: [
      { label: '401(k) choices', key: '1 to 4', does: 'Pick the share of your pay to save.' },
      { label: 'Job cards', key: '1 2 3', does: 'Choose today\'s job.' },
      { label: 'Answer buttons', key: '1 2 3', does: 'Your move in the shift game.' },
      { label: 'Take the double shift / Go home', key: '1 / 2', does: 'Work extra hours, or rest.' },
      { label: 'Paycheck pinata', key: 'Space', does: 'Knock off each tax to reveal your take-home pay.' },
    ],
  },
  shipIt: {
    goal: 'Run a tech startup for twelve months and ship features people pay for.',
    steps: [
      'Pick what to build next and size your team.',
      'Squash bugs as they appear.',
      'Decide whether to launch with bugs, and which investors to take money from. A buggy launch keeps breeding bugs.',
      'Adverts buy users, and each campaign costs more per user than the last. Without group chat most of them leave.',
    ],
    controls: [
      { label: 'Feature buttons', key: '1 to 6', does: 'Set what the team works on.' },
      { label: 'Hire', key: 'H', does: 'Recruit another developer.' },
      { label: 'Adverts', key: 'M', does: 'Spend $20,000 on winning users.' },
      { label: 'Let one go', key: 'L', does: 'Reduce the team to save money.' },
      { label: 'Bug', key: 'Space', does: 'Squash a bug.' },
      { label: 'Investor choices', key: '1 2 3', does: 'Take an offer, or say no.' },
    ],
  },
  freelancePuzzles: {
    goal: 'Freelance for a few weeks: price your work, save for tax and deliver every job.',
    steps: [
      'Each Monday set your hourly rate and how much to put in the tax pot.',
      'During the week, accept or decline client offers.',
      'Solve each job\'s tile puzzle to deliver it and get paid.',
      'Some clients pay late and some never pay. Half up front limits the damage, but puts a few clients off.',
      'A retainer books 15 hours a week at a lower rate, which lets you charge more for the rest.',
    ],
    controls: [
      { label: 'Rate − / +', key: '← →', does: 'Lower or raise your rate.' },
      { label: 'Tax pot %', does: 'Choose how much of each payment to set aside for tax.' },
      { label: 'Start the week', key: 'Enter', does: 'Begin taking jobs.' },
      { label: 'Accept / Decline', key: 'A / D', does: 'Take or turn down a client offer.' },
      { label: 'Puzzle tiles', key: '1 to 6', does: 'Place the next tile in the puzzle.' },
    ],
  },
  conveyorChaos: {
    goal: 'Sort what rolls down the belt into Need, Want or Save for each shopper.',
    steps: [
      'Read the shopper\'s card: what they need and what they can afford.',
      'Items roll down the belt. Sort the front one (or tap another to pick it).',
      'Watch the price tags. Four small payments still add up to the full price.',
    ],
    controls: [
      { label: 'Belt items', does: 'Pick an item to sort.' },
      { label: 'Need', key: '1', does: 'Buy it: they really need it.' },
      { label: 'Want', key: '2', does: 'Buy it from the fun budget.' },
      { label: 'Save', key: '3', does: 'Skip it and save the money.' },
    ],
  },
  taxDayRush: {
    goal: 'File every customer\'s tax papers correctly before closing time.',
    steps: [
      'Each customer brings a pile of papers.',
      'Put each paper in the right box on their tax return.',
      'Some papers look taxable but are not: gifts, commuting miles and loan repayments all go in Not needed.',
      'Some papers go missing, and some customers are offered an instant loan. Decide what to do.',
    ],
    controls: [
      { label: 'Return boxes', key: '1 to 6', does: 'Wages, side-hustle income, bank interest, side-hustle expense, student loan interest, or not needed.' },
      { label: 'Go and get it / File without it', key: '1 / 2', does: 'When a paper is missing.' },
      { label: 'Instant loan / Wait', key: '1 / 2', does: 'Take a paid loan now, or wait for the free refund.' },
    ],
  },
  scamDefender: {
    goal: 'Stop scams before they reach your savings.',
    steps: [
      'Scams fall down three lanes toward your money.',
      'Set the right defence on each lane before a scam reaches the line.',
      'Tap a scam to see its red flag. Scams change, so switch defences to match.',
      'If one gets through, report it fast. Card payments can be won back. Wires and gift cards cannot.',
    ],
    controls: [
      { label: 'Two-factor lock', does: 'Stops fake login links.' },
      { label: 'Check the sender', does: 'Stops lookalike senders and fake prizes.' },
      { label: 'Never pay first', does: 'Stops pay-up-front tricks.' },
      { label: 'Hang up, call back', does: 'Stops impostor calls.' },
      { label: 'Report', key: 'Space', does: 'Tell the bank about the last loss.' },
      { label: 'Lane keys', key: '1-4 / Q-R / A-F', does: 'Set the four defences on lane one, two or three.' },
    ],
  },

  // ── Singapore ──
  impactMission: {
    goal: 'Give a $6,000 fund to the charities that do the most good, and catch the fakes.',
    steps: [
      'Charities cross your desk one at a time, and you can only afford half of them.',
      'Read the claim closely. People reached, views and leaflets are not people helped.',
      'You have four checks. Use them on claims you doubt: a check shows the register, red flags and real results.',
      'Fund, pass or report each one. A matching donor doubles one cause for a while.',
    ],
    controls: [
      { label: 'Fund', key: '1', does: 'Give this charity money.' },
      { label: 'Pass', key: '2', does: 'Do not give this time.' },
      { label: 'Report as fake', key: '3', does: 'Flag it as a scam charity.' },
      { label: 'Look into it', key: '4', does: 'Use a check to see what is behind the claim.' },
    ],
  },
  debtKnockdown: {
    goal: 'Knock down a tower of debts before interest makes it grow too big.',
    steps: [
      'Each month you have extra money to pay on top of the minimums.',
      'Aim it at one debt. Interest makes the blocks grow, so the highest rate usually comes first.',
      'The store card is 0% until month 9. If anything is left then, all the interest it hid is added at once.',
      'A balance transfer can stop interest for ten months, for a fee. Pay it down before the rate jumps.',
      'Temptations and emergencies come up. Decide how to handle them.',
    ],
    controls: [
      { label: 'Debt blocks', key: '1 to 6', does: 'Send this month\'s extra payment to that debt.' },
      { label: 'Pay only the minimums', key: 'M', does: 'Tick it to spend the extra instead of paying debt, and watch what happens.' },
      { label: 'Choice buttons', key: '1 / 2', does: 'Answer an emergency or temptation.' },
    ],
  },
  rainyDayRun: {
    goal: 'Build an emergency fund that can cover what life throws at you.',
    steps: [
      'Run along three lanes. Catch paychecks to fill your umbrella fund.',
      'Dodge temptations that drain it.',
      'Some emergencies cannot be dodged. Your fund pays for them, if it is big enough.',
      'Once the fund covers the biggest bill, invest the spare cash. The index fund grows, but it falls when the layoffs come.',
    ],
    controls: [
      { label: 'Up', key: '↑ or W', does: 'Move up a lane.' },
      { label: 'Down', key: '↓ or S', does: 'Move down a lane.' },
      { label: 'Invest', key: 'Space', does: 'Move $300 of cash into the index fund.' },
      { label: 'Cash it in', key: 'X', does: 'Bring the index fund back to cash, paying off any loan first.' },
    ],
  },
  disasterYear: {
    goal: 'Get through six seasons of everyday risks without being wiped out.',
    steps: [
      'Before each season, choose your insurance cards. Each has a cost (premium) and maybe a deductible.',
      'After the health deductible you still pay a share (coinsurance), up to a yearly most.',
      'Health plans only change in seasons 1 and 5. Flood cover starts one season after you buy it.',
      'Start the season and roll across a board of risks.',
      'Insurance pays for what it covers. Anything else comes from your pocket.',
    ],
    controls: [
      { label: 'Coverage cards', key: '1 to 5', does: 'Change the level of cover for that risk.' },
      { label: 'Start the season', key: 'Enter', does: 'Pay the premiums and begin.' },
      { label: 'Roll now', key: 'Space', does: 'Roll to move across the board.' },
    ],
  },
  futureYou: {
    goal: 'Ride the elevator from 16 to 65 and arrive with enough saved for retirement.',
    steps: [
      'Set your saving dial. Save at least up to the match: your employer adds money to what you save.',
      'Life choices come up on the way. Each one changes what you can save.',
      'The match vests over time. If you leave a job early, part of it stays behind.',
      'At 65, choose how much to spend a year. Spend too fast and the money runs out before you do.',
      'Your twin starts saving at 32. See how far ahead starting early gets you.',
    ],
    controls: [
      { label: 'Saving dial', key: '← → or A / D', does: 'Save less or more of your pay.' },
      { label: 'Choice buttons', key: '1 / 2', does: 'Answer a life choice.' },
    ],
  },
  moneyGarden: {
    goal: 'Grow your money over 22 years, and have a $9,000 house deposit ready in year 14.',
    steps: [
      'Plant seed money in savings, CDs (locked for five years) or the index-fund grove.',
      'Interest rates change. A CD keeps the rate it was planted at, even after a rate cut.',
      'Storms knock the grove down for a while. Hold on, or dig it up and sell.',
      'Emergencies need paying. Choose which bed to take the money from.',
    ],
    controls: [
      { label: 'Garden beds', does: 'Plant your next seed money there.' },
      { label: 'Hold on / Dig them up', key: '1 / 2', does: 'Ride out a storm, or sell.' },
      { label: 'Pay from...', key: '1 2 3', does: 'Choose where an emergency is paid from.' },
    ],
  },
};

/** Entry: the big sims in three plain steps with a picture each, shown in place of the full guide. */
export const EASY_HOW_TO: Record<string, { goal: string; steps: { icon: string; text: string }[] }> = {
  // ── Park buildings ──
  backpacker: {
    goal: 'Visit three cities in five days before your money or your time runs out.',
    steps: [
      { icon: '💵', text: 'Get local money when you arrive. The green light shows the best deal.' },
      { icon: '🎟', text: 'Do fun things that are cheap. Always pay in local money, not in dollars.' },
      { icon: '🚌', text: 'Pick a bus, train or plane to the next city. Cheap ones are slow.' },
    ],
  },
  landlord: {
    goal: 'Buy a home, rent it out for two years, and end up with more money.',
    steps: [
      { icon: '🏠', text: 'Pick a home that leaves you money each month. The light on each one shows you.' },
      { icon: '🔑', text: 'Choose a tenant with a green light. They are likely to pay the rent on time.' },
      { icon: '🔧', text: 'Fix broken things quickly. They cost more every month you wait.' },
    ],
  },
  petHotel: {
    goal: 'Look after every pet before its bar runs out, and make a profit in three nights.',
    steps: [
      { icon: '🛡️', text: 'Choose insurance or not. One pet will get sick, and vets are expensive.' },
      { icon: '💰', text: 'Pick a price. Cheap brings more pets, high brings fewer.' },
      { icon: '🐾', text: 'Tap a kennel to feed, walk or play. Help the shortest bar first.' },
    ],
  },
  flipRoom: {
    goal: 'Fill two rooms with furniture the client likes, without going over budget.',
    steps: [
      { icon: '🎨', text: 'Look at the lights on each piece. Green means it fits their style, or it is cheap.' },
      { icon: '💵', text: 'Buy it or pass. Save enough for all five pieces.' },
      { icon: '🏷️', text: 'Do not trust every SALE sign. Some of them are the normal price.' },
    ],
  },
  clawOfOdds: {
    goal: 'Keep as many of your 20 tokens as you can.',
    steps: [
      { icon: '🕹️', text: 'Each grab costs 1 token. Press Grab when the claw is over the prize.' },
      { icon: '🧸', text: 'About 1 grab in 10 wins 4 tokens. The other 9 win nothing.' },
      { icon: '🪙', text: 'Walk away whenever you like. That is how you keep your tokens.' },
    ],
  },
  compoundRunner: {
    goal: 'Grab coins early and watch your pile grow by itself.',
    steps: [
      { icon: '🪙', text: 'Move left and right to run into coins.' },
      { icon: '🛍️', text: 'Stay away from shopping bags. They take a bite out of your pile.' },
      { icon: '📈', text: 'Every few seconds your pile grows. The bigger it is, the more it grows.' },
    ],
  },
  scamSmash: {
    goal: 'Tap the scam messages and leave the real ones alone.',
    steps: [
      { icon: '🔨', text: 'Tap a message if it asks for gift cards, a password or a payment first.' },
      { icon: '📱', text: 'Leave messages from people who are just telling you something.' },
      { icon: '🛡️', text: 'After each tap you see what gave it away.' },
    ],
  },
  mayor: {
    goal: 'Be mayor for eight months. Keep people happy without running out of money.',
    steps: [
      { icon: '🌳', text: 'Pick something to build, then tap a square. Build where many people live.' },
      { icon: '🏛️', text: 'Taxes pay for it all. High tax brings in more, but people like it less.' },
      { icon: '🌪️', text: 'When a storm hits, pay for the repairs or borrow the money.' },
    ],
  },
  mysteryRooms: {
    goal: 'Find what is wrong on each page to open three doors.',
    steps: [
      { icon: '🔍', text: 'Read the page. Look for charges twice, things you cancelled, or the wrong amount.' },
      { icon: '🔐', text: 'Tap the lines that should not be there. Find them all to open the door.' },
      { icon: '⏳', text: 'A wrong tap costs 4 seconds. Some lines only look strange.' },
    ],
  },
  dropDay: {
    goal: 'Make T-shirts, sell them, and end with more money than you started with.',
    steps: [
      { icon: '👕', text: 'Choose how many to make and the price. The light says how many should sell.' },
      { icon: '🔥', text: 'Sales come in live. If they sell fast, raise the price. If they are slow, lower it.' },
      { icon: '📦', text: 'Leftover shirts sell for less than they cost, so do not make too many.' },
    ],
  },
  scoreClimber: {
    goal: 'Use a credit card for a year and get your credit score as high as you can.',
    steps: [
      { icon: '💳', text: 'Buy things with the card or with your own cash. Keep the card less than a third full.' },
      { icon: '📄', text: 'When the bill comes, pay it all. Then there is no interest.' },
      { icon: '📈', text: 'Never skip a bill. One missed payment drops your score a lot.' },
    ],
  },
  runTheBank: {
    goal: 'Lend to people who will pay you back, and keep cash in the vault.',
    steps: [
      { icon: '🏦', text: 'People ask to borrow. Look at the light: green is safe, red will probably cost you.' },
      { icon: '🤝', text: 'Approve or decline. Good loans earn interest all year.' },
      { icon: '🔐', text: 'Keep some cash in the vault. Savers can ask for their money any time.' },
    ],
  },
  roadTrip: {
    goal: 'Pick a car, drive it for a year, and see what it really costs.',
    steps: [
      { icon: '🚗', text: 'Choose a car and how to pay for it.' },
      { icon: '🚗', text: 'Drive the loop. When fuel is low, follow the marker to the cheap station.' },
      { icon: '🔧', text: 'If the car breaks down, drive slowly to the repair shop.' },
    ],
  },
  lifeIn60: {
    goal: 'Live one year as a 16-year-old. Keep some money and stay happy.',
    steps: [
      { icon: '📱', text: 'Read the card. Under each choice you can see what it will do.' },
      { icon: '🤝', text: 'Pick left or right. Take your time, the clock waits for you.' },
      { icon: '🏆', text: 'Every year ends in a different way. Try to find them all.' },
    ],
  },
  // ── New York buildings ──
  investorChair: {
    goal: 'Back startups that look strong, and end with more money than you started with.',
    steps: [
      { icon: '🎯', text: 'A founder asks for money and offers you a slice of the company. The light shows how strong it looks.' },
      { icon: '🤝', text: 'Choose how big a slice to ask for, or pass. Ask for too much and they walk away.' },
      { icon: '🚀', text: 'Back several, not just one. Most fail, but one big winner can pay for them all.' },
    ],
  },
  feedCheck: {
    goal: 'Follow the good money advice and skip the traps.',
    steps: [
      { icon: '📱', text: 'Read each post. Following it means your money does what it says.' },
      { icon: '🛡️', text: 'Skip posts that rush you, promise a lot, or want your money.' },
      { icon: '🌱', text: 'Good advice is often boring. Follow the calm ones.' },
    ],
  },
  timeMachine: {
    goal: 'Grow $1,000 from 1970 to today by staying calm in every crash.',
    steps: [
      { icon: '📈', text: 'Pick a mix. More stocks means more growth and bigger drops.' },
      { icon: '🗼', text: 'Years fly by. When the tower shakes, choose to hold on or sell.' },
      { icon: '🐢', text: 'If you sell, get back in quickly. Recoveries come when the news is still bad.' },
    ],
  },
  fantasyLeague: {
    goal: 'Pick five companies and beat the team that owns them all.',
    steps: [
      { icon: '🏅', text: 'Take turns picking. Choose different types, so one bad week cannot hurt them all.' },
      { icon: '📅', text: 'Eight weeks go by. Some companies have good news, some have scandals.' },
      { icon: '🔁', text: 'You can swap a company, but each swap costs $25. Often it is better to wait.' },
    ],
  },
  fundManager: {
    goal: 'Help three people reach their money goals in ten years.',
    steps: [
      { icon: '🎯', text: 'Read what each person needs. Choose Safe, Middle or Bold until the light turns green.' },
      { icon: '📱', text: 'When prices fall, they will phone you. Help them stay calm.' },
      { icon: '🌱', text: 'If their money is sitting in cash, pick a mix to invest it again.' },
    ],
  },
  tradingFloor: {
    goal: 'Finish with more money than the ghost, who buys once and waits.',
    steps: [
      { icon: '📈', text: 'Tap a stock to buy it. Tap it again to sell.' },
      { icon: '🧾', text: 'Every trade costs a fee, so trading a lot eats your money.' },
      { icon: '🐢', text: 'Or buy the index fund. It owns all three stocks, and you can just wait.' },
    ],
  },
  // ── London buildings ──
  budgetSurvival: {
    goal: 'Make your pay last two weeks, and save some of it.',
    steps: [
      { icon: '💵', text: 'Payday! Put your pay into three jars. Fill Needs until its light turns green.' },
      { icon: '🎟', text: 'Each day brings a card. Buy fun things only if your Wants jar can pay.' },
      { icon: '🐷', text: 'Keep some in Savings. It pays for surprises, like a broken phone.' },
    ],
  },
  twinLives: {
    goal: 'Help two twins make good choices for fifteen years. One rents, one buys a home.',
    steps: [
      { icon: '🏠', text: 'Both twins start with the same money. The years go by on their own.' },
      { icon: '🤔', text: 'Sometimes a twin has a choice to make. Pick what helps them most later on.' },
      { icon: '🐢', text: 'Do not sell when prices fall, and do not borrow on a credit card.' },
    ],
  },
  exchangeRush: {
    goal: 'Swap money for travellers and make a profit.',
    steps: [
      { icon: '🔍', text: 'Read what each traveller is like. Some compare prices, some are in a hurry.' },
      { icon: '💱', text: 'Pick Cheap, Fair or Dear. If you ask too much, they walk to the other booth.' },
      { icon: '💶', text: 'If your euros run low, buy more from the bank.' },
    ],
  },
  shopkeeper: {
    goal: 'Run a corner shop for four days and make a profit.',
    steps: [
      { icon: '🛒', text: 'Order stock for the day until each light is green. Too much milk or bread goes off.' },
      { icon: '🏪', text: 'Open the shop. Customers buy what is on the shelf.' },
      { icon: '💷', text: 'If someone pays with a note, give them the right change.' },
    ],
  },
  saleDay: {
    goal: 'Buy the four things on your list for less than they usually cost.',
    steps: [
      { icon: '🏷', text: 'Look at the price now and the usual price. Buy it only if now is a lot less.' },
      { icon: '🛍', text: 'Skip things that are not on your list, even if they look cheap.' },
      { icon: '🧾', text: 'At the till, you can say no to the extras.' },
    ],
  },
  marketSweep: {
    goal: 'Buy everything on your list for the least money.',
    steps: [
      { icon: '🛒', text: 'Tap something at a stall to walk there. Tap it again to buy it.' },
      { icon: '🔍', text: 'Compare the yellow price on each tag. The lowest one is the best value.' },
      { icon: '🏪', text: 'Be quick. Anything you miss costs more at the express shop.' },
    ],
  },
  // ── Pitch Night and the job boards ──
  startups: {
    goal: 'Put your play money behind the business ideas most likely to work.',
    steps: [
      { icon: '🔍', text: 'Read the facts. Real customers are a good sign. Big promises with no customers are not.' },
      { icon: '🪙', text: 'Tap + to put coins behind an idea, and - to take them back.' },
      { icon: '⚖', text: 'Share your coins between two or more. Even good ideas can fail.' },
    ],
  },
  job: {
    goal: 'Do a good job and get paid.',
    steps: [
      { icon: '📋', text: 'Pick a job from the board. Better jobs open up as you play.' },
      { icon: '⭐', text: 'Play its quick game. The better you do, the more you earn.' },
      { icon: '💵', text: 'Collect your pay at the end.' },
    ],
  },
  // ── Singapore buildings ──
  impactMission: {
    goal: 'Give your money to the charities that help the most people.',
    steps: [
      { icon: '🔍', text: 'Read what $1,000 does. How many people does it help?' },
      { icon: '💝', text: 'Fund the ones that help many. Pass on the ones that help a few.' },
      { icon: '🚩', text: 'Report it as fake if you see warning signs, like asking for gift cards.' },
    ],
  },
  debtKnockdown: {
    goal: 'Pay off your debts before they cost you too much.',
    steps: [
      { icon: '🎯', text: 'Tap the debt marked Costs most. Your extra money goes there.' },
      { icon: '💥', text: 'When a debt is gone, you have more money for the next one.' },
      { icon: '⚠', text: 'Skip things you do not need, and say no to the payday loan.' },
    ],
  },
  rainyDayRun: {
    goal: 'Save enough to pay for surprises on a rainy day.',
    steps: [
      { icon: '🪙', text: 'Move up and down to catch coins.' },
      { icon: '🛍', text: 'Dodge the things you do not need. They cost money.' },
      { icon: '☂', text: 'Big bills cannot be dodged. When the light is green, you are ready for them.' },
    ],
  },
  disasterYear: {
    goal: 'Get through a year of surprises without running out of money.',
    steps: [
      { icon: '🛡', text: 'Pick what to protect. Cover the things marked Too big to pay.' },
      { icon: '🎲', text: 'Start the season and roll across the board.' },
      { icon: '💰', text: 'If something goes wrong, insurance pays most of it for what you covered.' },
    ],
  },
  futureYou: {
    goal: 'Save for when you are old, from 16 all the way to 65.',
    steps: [
      { icon: '🪙', text: 'Pick how much of your pay to save. At 6% or more your boss adds free money.' },
      { icon: '🧑', text: 'Watch the Life bar. If it gets low, save a little less.' },
      { icon: '📈', text: 'Leave the money alone, even when prices crash. Time makes it grow.' },
    ],
  },
  moneyGarden: {
    goal: 'Plant your money and grow it for fifteen years.',
    steps: [
      { icon: '🌱', text: 'Tap a bed to plant each seed before it lands in the jar.' },
      { icon: '🐷', text: 'Fill savings first, so you can pay for an emergency.' },
      { icon: '🌳', text: 'Then plant index trees. If a storm hits, hold on. They grow back.' },
    ],
  },
  // ── San Francisco buildings ──
  shiftGames: {
    goal: 'Work four days and see how much of your pay you keep.',
    steps: [
      { icon: '💼', text: 'Pick a job each day. The amount you earn per hour is on the card.' },
      { icon: '⭐', text: 'Do the quick tasks. Get most of them right on day three and you get a raise.' },
      { icon: '🎉', text: 'On payday, tap the pinata. Each tap takes off a tax. What is left is yours.' },
    ],
  },
  shipIt: {
    goal: 'Build an app, get users and do not run out of money.',
    steps: [
      { icon: '📱', text: 'Finish the core app first. Then add Group chat and Payments.' },
      { icon: '💵', text: 'Your team is paid every month. Keep the money light green.' },
      { icon: '🐞', text: 'Tap bugs quickly, or users will leave.' },
    ],
  },
  freelancePuzzles: {
    goal: 'Work for yourself for four weeks and keep as much as you can.',
    steps: [
      { icon: '💵', text: 'Set your price until the light is green.' },
      { icon: '🐷', text: 'Save 25% of your pay for tax. Nobody takes it out for you.' },
      { icon: '💻', text: 'Accept jobs, then tap the tiles in order to finish each one and get paid.' },
    ],
  },
  conveyorChaos: {
    goal: 'Help three people buy what they need and save the rest.',
    steps: [
      { icon: '👋', text: 'Read who is shopping. What do they really need this month?' },
      { icon: '🏠', text: 'Tap Need for things they must have. Tap Want for treats, while the fun money lasts.' },
      { icon: '🐷', text: 'Tap Save to skip it. Anything that falls off the belt is bought by accident.' },
    ],
  },
  taxDayRush: {
    goal: 'Help four people with their taxes before the office closes.',
    steps: [
      { icon: '📄', text: 'Read the paper. Is it pay from a job, side-job money or bank interest?' },
      { icon: '🗑', text: 'Shopping receipts and adverts go in Not needed.' },
      { icon: '💰', text: 'If too much tax was taken from their pay, they get money back.' },
    ],
  },
  scamDefender: {
    goal: 'Stop the scams before they reach your savings.',
    steps: [
      { icon: '💬', text: 'Read each message. The red words show you the trick.' },
      { icon: '🛡', text: 'Tap the defence under it that beats that trick, before it reaches the line.' },
      { icon: '💰', text: 'Watch all three lanes. The light turns red when a defence is wrong.' },
    ],
  },
  // ── Hong Kong buildings ──
  lemonadeEmpire: {
    goal: 'Turn one lemonade stand into a bigger business in six days.',
    steps: [
      { icon: '☀', text: 'Look at the weather. Make enough cups for the people who will come.' },
      { icon: '🍋', text: 'Set a fair price, then open. Leftover lemonade is poured away.' },
      { icon: '🏪', text: 'When you have enough cash, open another stand to sell more.' },
    ],
  },
  dimSumDash: {
    goal: 'Deliver food for three hours and keep as much money as you can.',
    steps: [
      { icon: '🥟', text: 'Orders pop up. Take the ones with a green light, and skip the red ones.' },
      { icon: '🛵', text: 'Your scooter delivers what is in the bag. Food that waits gets a smaller tip.' },
      { icon: '💰', text: 'You pay for fuel and the scooter. What is left is your real pay.' },
    ],
  },
  ledgerDetective: {
    goal: 'Find out who took the missing money. There are two cases.',
    steps: [
      { icon: '🧾', text: 'Look at the receipt. Tap the payment with the same name and amount.' },
      { icon: '🔍', text: 'If a receipt has no tax number, or a number you have seen before, flag it as fake.' },
      { icon: '⭐', text: 'The red payments left over are stolen. Tap the person whose initials are on them.' },
    ],
  },
  garageGlobal: {
    goal: 'Grow a bike repair shop for two years, and keep your savings safe.',
    steps: [
      { icon: '🤝', text: 'Decide how to share the company with your friend, in case they leave.' },
      { icon: '🔧', text: 'Hire people until the light is green, so no customer is turned away.' },
      { icon: '🏢', text: 'Register as an LLC early. It keeps your own savings safe if things go wrong.' },
    ],
  },
  cargoCaptain: {
    goal: 'Buy goods where they are cheap and sell them where they cost more.',
    steps: [
      { icon: '📦', text: 'Buy something with a green price at another port. Green means you would make money there.' },
      { icon: '🚢', text: 'Insure your cargo in case of storms, then sail to that port.' },
      { icon: '💰', text: 'Sell it when you dock. Then look for the next thing to buy.' },
    ],
  },
  nightRush: {
    goal: 'Run a snack stall for three nights and make a profit.',
    steps: [
      { icon: '🍜', text: 'Buy fish balls until the light is green. Any you do not sell go in the bin.' },
      { icon: '💵', text: 'Set your price. A high price means fewer customers.' },
      { icon: '🏮', text: 'Open the stall and press Serve quickly, before people give up and leave.' },
    ],
  },
  // ── City sims ──
  loanDesk: {
    goal: 'Lend to people who will pay the bank back, and say no to the risky ones.',
    steps: [
      { icon: '📄', text: 'Check the papers. Press the real pay and the real debts, because people sometimes write better numbers.' },
      { icon: '🛡️', text: 'Look at the light. Green is safe enough, red would probably lose money, yellow could go either way.' },
      { icon: '🤝', text: 'Lend the money or say no. At the end five years go by and you see who paid.' },
    ],
  },
  earningsDesk: {
    goal: 'Guess whether a stock will jump or drop, and grow your $10M fund.',
    steps: [
      { icon: '🔍', text: 'Read the clues about the company. An arrow up is a good sign and an arrow down is a warning.' },
      { icon: '⚖️', text: 'Bet that the stock rises, bet that it falls, or sit out. A bigger bet wins or loses more.' },
      { icon: '📈', text: 'See the news, watch the market, and find out which clues were right.' },
    ],
  },
  auctionRoom: {
    goal: 'Buy companies for less than they are worth.',
    steps: [
      { icon: '🔍', text: 'Pay for checks. They find problems the seller did not tell you about.' },
      { icon: '🏷️', text: 'See the most you should pay. It drops when a problem is found.' },
      { icon: '🔨', text: 'Bid while the price is under your number. When it goes past, let it go.' },
    ],
  },
  seedStreet: {
    goal: 'Back good startups early and turn $20M into much more.',
    steps: [
      { icon: '💬', text: 'Ask founders questions. Green answers are good signs and red answers are warnings.' },
      { icon: '💵', text: 'Put money into several good ones. Most startups fail, so do not bet on just one.' },
      { icon: '🚀', text: 'Put in more when a fast grower needs it, and sell slow ones when a buyer turns up.' },
    ],
  },
  policyBand: {
    goal: 'Keep your dollar between the lanterns and prices near 2%.',
    steps: [
      { icon: '🎈', text: 'The balloon is your dollar. Hold a button to push it up or down so it stays between the lanterns.' },
      { icon: '💵', text: 'Pushing up spends your reserves. Use them for gusts that will soon pass.' },
      { icon: '📈', text: 'If news is here to stay, change the path. Steep cools prices down, and flat warms them up.' },
    ],
  },
  startupOffer: {
    goal: 'Choose good startup jobs and leave before the money runs out.',
    steps: [
      { icon: '💼', text: 'Pick a job. Pay is certain, but your slice of the company only counts if the company works out.' },
      { icon: '🍕', text: 'Work to earn your slice. The first part is yours after one full year.' },
      { icon: '💰', text: 'Watch the company\u2019s cash. If the news is bad, leave before it runs out.' },
    ],
  },
  tapPay: {
    goal: 'Stop the thieves without making everyone wait.',
    steps: [
      { icon: '💳', text: 'You earn money each time somebody pays at a gate.' },
      { icon: '🪪', text: 'A red card is stolen. Switch that gate to ID check to catch the thief.' },
      { icon: '⏳', text: 'ID checks are slow. Switch back to Tap, or people get tired of waiting and leave.' },
    ],
  },
  giltDesk: {
    goal: 'Trade with your clients, then level the beam before the Bank speaks.',
    steps: [
      { icon: '🤝', text: 'Clients sell you bonds or buy them from you. You earn a little each time.' },
      { icon: '⚖️', text: 'Every trade tips the beam. Buy or sell 10-year bonds to make it level again.' },
      { icon: '🏛️', text: 'Then the Bank changes interest rates. A level beam keeps your money safe either way.' },
    ],
  },
  ipoBell: {
    goal: 'Pick a fair price for each new company, then ring the bell.',
    steps: [
      { icon: '🟩', text: 'Green buyers keep their shares. Orange buyers sell them on the first day.' },
      { icon: '⬆️', text: 'Move the gold bar up. Stop at the highest price where green buyers still want all the shares.' },
      { icon: '📣', text: 'Ring the bell and watch. If the price goes up a little, everyone is happy!' },
    ],
  },
  cafeCash: {
    goal: 'Run a café and always have enough money to pay the bills.',
    steps: [
      { icon: '☕', text: 'The tank is your money. Customers fill it up. Bills from the left empty it.' },
      { icon: '📉', text: 'Look at the chart before you say yes. If the line drops into the red, you will run out of money.' },
      { icon: '🏦', text: 'Need help for a week or two? Borrow from the bank, or ask a supplier to wait.' },
    ],
  },
  tradeDocks: {
    goal: 'Lend money for ships full of cargo, and make sure you get paid back.',
    steps: [
      { icon: '🚢', text: 'Tap a ship. The seller needs money today, before the buyer pays.' },
      { icon: '🤝', text: 'Pick who pays you back. Choose someone with a green light. Bigger fees are riskier.' },
      { icon: '🔒', text: 'If the currency is swinging, lock the rate. Then watch the ship bring your money home.' },
    ],
  },
  stormDesk: {
    goal: 'Collect more money from ports than storms cost you.',
    steps: [
      { icon: '🗺️', text: 'Tap a port and see what it pays. Green means the price covers the risk.' },
      { icon: '✉️', text: 'Send your quotes. Ports that say yes pay you to protect them.' },
      { icon: '🌀', text: 'Watch the storms. If one heads for your ports, buy last-minute cover.' },
    ],
  },
};

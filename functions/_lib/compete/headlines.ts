/**
 * Headline templates for the trading competition. Each one says something good or bad about one
 * asset, or about the world, and lists more possible knock-on effects than any one run uses: the
 * market engine picks which happen. Every effect carries a reason a middle schooler can follow,
 * kept on the server and shown only on the results screen. The companies are real and the news is
 * not, so the page labels all of it as made up, and headlines stick to everyday business (sales,
 * launches, delays, outages): never crimes, fraud, accidents, health or a named person. Ten words
 * or fewer once filled (tests/compete/market.test.ts checks), no em dashes. Blank: {n}.
 */

/** dir: +1 moves the same way as the named asset (or up, for world news); -1 the other way. */
export type Link = [asset: string, dir: 1 | -1, why: string];

export interface AssetTemplate {
  id: string;
  asset: string;
  good: boolean;
  text: string;
  links: Link[];
}

export interface WorldTemplate {
  id: string;
  good: boolean;
  text: string;
  effects: Link[];
}

/* Reasons read the same whether the move was up or down. */
const CHIPS = (id: string, name: string): Link => [id, 1, `${name} fills its AI data centers with Nvidia chips.`];
const CHIP_MSFT = CHIPS('MSFT', 'Microsoft');
const CHIP_AMZN = CHIPS('AMZN', 'Amazon');
const CHIP_META = CHIPS('META', 'Meta');
const CHIP_GOOGL: Link = ['GOOGL', -1, 'Google designs its own AI chips that compete with Nvidia.'];
const CHIP_TSLA: Link = ['TSLA', 1, 'Tesla trains its self-driving software on Nvidia chips.'];
const NVDA_AI: Link = ['NVDA', 1, 'Big AI data centers run on Nvidia chips.'];
const PHONE_GOOGL: Link = ['GOOGL', 1, 'Google pays to be the search engine on iPhones.'];
const PHONE_RIVAL: Link = ['GOOGL', -1, 'Google Android phones compete with iPhones.'];
const PHONE_META: Link = ['META', 1, 'People open Instagram and WhatsApp mostly on phones.'];
const PHONE_NFLX: Link = ['NFLX', 1, 'Lots of people watch Netflix on Apple devices.'];
const PHONE_AMZN: Link = ['AMZN', 1, 'Amazon sells a lot of Apple products.'];
const SEARCH_AAPL: Link = ['AAPL', 1, 'Google shares search money with Apple.'];
const CAR_RIVAL_F: Link = ['F', -1, 'Ford and Tesla compete for the same car buyers.'];
const CAR_RIVAL_TSLA: Link = ['TSLA', -1, 'Ford and Tesla compete for the same car buyers.'];
const CARS_F: Link = ['F', 1, 'News about car demand moves every car maker.'];
const CARS_TSLA: Link = ['TSLA', 1, 'News about car demand moves every car maker.'];
const MUSK_SPCX: Link = ['SPCX', 1, 'Tesla and SpaceX share a leader, so traders link them.'];
const MUSK_TSLA: Link = ['TSLA', 1, 'Tesla and SpaceX share a leader, so traders link them.'];
const CAR_CHIPS: Link = ['NVDA', 1, 'Modern cars use a lot of computer chips.'];
const CAR_DASH: Link = ['GOOGL', 1, 'Ford builds Google software into its dashboards.'];
const CAR_PLAY: Link = ['AAPL', 1, 'Ford drivers plug in with Apple CarPlay.'];
const SPACE_AMZN: Link = ['AMZN', -1, 'Amazon is building a satellite internet service to rival Starlink.'];
const SPACE_CHIPS: Link = ['NVDA', 1, 'Satellites and rockets need more and more computing.'];
const CLOUD_RIVAL_MSFT: Link = ['MSFT', -1, 'Microsoft and Amazon compete for cloud customers.'];
const CLOUD_RIVAL_AMZN: Link = ['AMZN', -1, 'Microsoft and Amazon compete for cloud customers.'];
const CLOUD_RIVAL_GOOGL: Link = ['GOOGL', -1, 'Google sells cloud computing too.'];
const CLOUD_ALL_MSFT: Link = ['MSFT', 1, 'When companies buy more cloud, every cloud seller gains.'];
const CLOUD_ALL_AMZN: Link = ['AMZN', 1, 'When companies buy more cloud, every cloud seller gains.'];
const CLOUD_ALL_GOOGL: Link = ['GOOGL', 1, 'When companies buy more cloud, every cloud seller gains.'];
const CLOUD_NFLX: Link = ['NFLX', 1, "Netflix streams from Amazon's cloud."];
const SHOP_AAPL: Link = ['AAPL', 1, 'When people shop more, they buy gadgets too.'];
const SHOP_ADS_META: Link = ['META', 1, 'Online stores buy a lot of ads on Instagram.'];
const ADS_GOOGL: Link = ['GOOGL', 1, 'Google and Meta both live on ad spending.'];
const ADS_META: Link = ['META', 1, 'Google and Meta both live on ad spending.'];
const ADS_NFLX: Link = ['NFLX', 1, 'Netflix sells ads on its cheaper plan.'];
const ADS_AMZN: Link = ['AMZN', 1, 'Amazon runs a big ad business too.'];
const WATCH_GOOGL: Link = ['GOOGL', -1, 'YouTube and Netflix fight for the same evenings.'];
const WATCH_NFLX: Link = ['NFLX', -1, 'YouTube and Netflix fight for the same evenings.'];
const WATCH_AMZN: Link = ['AMZN', -1, 'Prime Video competes with Netflix.'];
const WATCH_META: Link = ['META', -1, 'Time spent on shows is time away from Instagram.'];
const WATCH_AAPL: Link = ['AAPL', -1, 'Apple makes shows that compete with Netflix.'];
const TIME_NFLX: Link = ['NFLX', -1, 'Time spent on Instagram is time away from shows.'];
const COIN_ETH: Link = ['ETH', 1, 'Ethereum usually follows Bitcoin.'];
const COIN_XRP: Link = ['XRP', 1, 'Smaller coins usually follow the big ones.'];
const COIN_BTC: Link = ['BTC', 1, 'Good or bad news for one coin spreads to Bitcoin.'];
const COIN_TSLA: Link = ['TSLA', 1, 'Tesla has kept some of its money in Bitcoin.'];
const COIN_FANS: Link = ['TSLA', 1, 'Many coin traders own Tesla too, and sell both together.'];
const COIN_NVDA: Link = ['NVDA', 1, 'Traders who like risk often own coins and Nvidia.'];

const A = (id: string, asset: string, good: boolean, text: string, ...links: Link[]): AssetTemplate => ({ id, asset, good, text, links });

export const ASSET_TEMPLATES: AssetTemplate[] = [
  A('nvda1', 'NVDA', true, 'Nvidia says its newest AI chip is sold out', CHIP_MSFT, CHIP_AMZN, CHIP_META, CHIP_GOOGL),
  A('nvda2', 'NVDA', true, 'Nvidia sales beat forecasts by {n}%', CHIP_MSFT, CHIP_AMZN, CHIP_META, CHIP_TSLA),
  A('nvda3', 'NVDA', true, 'Nvidia signs a giant data center order', CHIP_MSFT, CHIP_META, CHIP_GOOGL, CHIP_AMZN),
  A('nvda4', 'NVDA', false, 'Nvidia delays its next AI chip', CHIP_MSFT, CHIP_GOOGL, CHIP_META, CHIP_TSLA),
  A('nvda5', 'NVDA', false, 'Nvidia warns that chip orders are slowing', CHIP_MSFT, CHIP_AMZN, CHIP_META),
  A('nvda6', 'NVDA', false, 'A big customer cuts its Nvidia order', CHIP_GOOGL, CHIP_AMZN, CHIP_MSFT),

  A('aapl1', 'AAPL', true, 'Apple says the new iPhone is selling fast', PHONE_GOOGL, PHONE_META, PHONE_AMZN, PHONE_RIVAL),
  A('aapl2', 'AAPL', true, 'Apple app sales jump {n}% this quarter', PHONE_NFLX, PHONE_META, PHONE_GOOGL),
  A('aapl3', 'AAPL', true, 'Apple shows off a surprise new gadget', PHONE_AMZN, PHONE_RIVAL, PHONE_NFLX),
  A('aapl4', 'AAPL', false, 'Apple cuts its iPhone forecast', PHONE_AMZN, PHONE_RIVAL, PHONE_META, PHONE_GOOGL),
  A('aapl5', 'AAPL', false, 'Apple pushes back its next big launch', PHONE_RIVAL, PHONE_AMZN, PHONE_NFLX),
  A('aapl6', 'AAPL', false, 'Parts shortage slows Apple factories', PHONE_AMZN, PHONE_RIVAL, PHONE_META),

  A('tsla1', 'TSLA', true, 'Tesla deliveries beat forecasts by {n}%', CAR_RIVAL_F, MUSK_SPCX, CAR_CHIPS),
  A('tsla2', 'TSLA', true, 'Tesla unveils a cheaper electric car', CAR_RIVAL_F, MUSK_SPCX, CAR_CHIPS),
  A('tsla3', 'TSLA', true, 'Tesla battery sales hit a record', MUSK_SPCX, CAR_CHIPS, CAR_RIVAL_F),
  A('tsla4', 'TSLA', false, 'Tesla deliveries miss forecasts', CAR_RIVAL_F, CARS_F, MUSK_SPCX),
  A('tsla5', 'TSLA', false, 'Tesla cuts prices as orders slow', CARS_F, MUSK_SPCX, CAR_CHIPS),
  A('tsla6', 'TSLA', false, 'Tesla delays its next car by months', CAR_RIVAL_F, MUSK_SPCX, CAR_CHIPS),

  A('amzn1', 'AMZN', true, 'Amazon reports record holiday orders', SHOP_AAPL, SHOP_ADS_META, CLOUD_NFLX),
  A('amzn2', 'AMZN', true, 'Amazon cloud wins a huge new customer', CLOUD_RIVAL_MSFT, CLOUD_RIVAL_GOOGL, NVDA_AI),
  A('amzn3', 'AMZN', true, 'Amazon cuts delivery costs with new robots', NVDA_AI, SHOP_ADS_META, SHOP_AAPL),
  A('amzn4', 'AMZN', false, 'Amazon cloud outage knocks apps offline', CLOUD_NFLX, CLOUD_RIVAL_MSFT, CLOUD_RIVAL_GOOGL),
  A('amzn5', 'AMZN', false, 'Amazon warns shoppers are spending less', SHOP_AAPL, SHOP_ADS_META, ADS_GOOGL),
  A('amzn6', 'AMZN', false, 'Amazon delivery costs climb {n}%', SHOP_ADS_META, SHOP_AAPL, CLOUD_RIVAL_MSFT),

  A('msft1', 'MSFT', true, 'Microsoft cloud sales jump {n}%', NVDA_AI, CLOUD_ALL_AMZN, CLOUD_ALL_GOOGL),
  A('msft2', 'MSFT', true, 'Microsoft wins a giant government contract', CLOUD_RIVAL_AMZN, CLOUD_RIVAL_GOOGL, NVDA_AI),
  A('msft3', 'MSFT', true, 'Microsoft raises prices and customers stay', CLOUD_ALL_GOOGL, CLOUD_ALL_AMZN, NVDA_AI),
  A('msft4', 'MSFT', false, 'Microsoft outage locks out office workers', CLOUD_RIVAL_AMZN, CLOUD_RIVAL_GOOGL, NVDA_AI),
  A('msft5', 'MSFT', false, 'Microsoft slows its data center building', NVDA_AI, CLOUD_RIVAL_AMZN, CLOUD_RIVAL_GOOGL),
  A('msft6', 'MSFT', false, 'Microsoft says businesses are buying less software', CLOUD_ALL_AMZN, CLOUD_ALL_GOOGL, NVDA_AI),

  A('spcx1', 'SPCX', true, 'SpaceX sticks its biggest rocket landing yet', MUSK_TSLA, SPACE_AMZN, SPACE_CHIPS),
  A('spcx2', 'SPCX', true, 'Starlink from SpaceX adds millions of customers', SPACE_AMZN, MUSK_TSLA, SPACE_CHIPS),
  A('spcx3', 'SPCX', true, 'SpaceX wins a moon cargo contract', MUSK_TSLA, SPACE_CHIPS, SPACE_AMZN),
  A('spcx4', 'SPCX', false, 'SpaceX delays its next big launch', MUSK_TSLA, SPACE_AMZN, SPACE_CHIPS),
  A('spcx5', 'SPCX', false, 'SpaceX loses a satellite contract to a rival', SPACE_AMZN, MUSK_TSLA, SPACE_CHIPS),
  A('spcx6', 'SPCX', false, 'SpaceX says Starlink growth is slowing', SPACE_AMZN, MUSK_TSLA, SPACE_CHIPS),

  A('meta1', 'META', true, 'Meta ad sales jump {n}%', ADS_GOOGL, NVDA_AI, ADS_NFLX, ADS_AMZN),
  A('meta2', 'META', true, 'Instagram hits a new record, Meta says', TIME_NFLX, ADS_GOOGL, NVDA_AI),
  A('meta3', 'META', true, 'Meta smart glasses sell out in days', PHONE_AMZN, NVDA_AI, ['AAPL', -1, 'Smart glasses compete with Apple gadgets.']),
  A('meta4', 'META', false, 'Meta apps go down for hours', ADS_GOOGL, ['NFLX', -1, 'When Instagram is down, people watch shows instead.'], ['GOOGL', -1, 'When Instagram is down, people head to YouTube.']),
  A('meta5', 'META', false, 'Meta says AI costs will climb {n}%', NVDA_AI, ADS_GOOGL, ['MSFT', 1, 'Investors worry about AI costs at every tech giant.']),
  A('meta6', 'META', false, 'Advertisers cut back on Meta apps', ADS_GOOGL, ADS_NFLX, ADS_AMZN),

  A('googl1', 'GOOGL', true, 'Google search ads beat forecasts', ADS_META, SEARCH_AAPL, ADS_AMZN),
  A('googl2', 'GOOGL', true, 'Google wins a big AI cloud deal', NVDA_AI, CLOUD_RIVAL_MSFT, CLOUD_RIVAL_AMZN),
  A('googl3', 'GOOGL', true, 'Google says YouTube viewing hit a record', WATCH_NFLX, ADS_META, ADS_AMZN),
  A('googl4', 'GOOGL', false, 'Google search traffic dips {n}%', SEARCH_AAPL, ['MSFT', -1, 'Microsoft Bing picks up people who leave Google.'], ADS_META),
  A('googl5', 'GOOGL', false, 'Google delays its newest AI model', ['MSFT', -1, 'Microsoft sells AI tools that compete with Google.'], NVDA_AI, ['META', -1, 'Meta builds AI models that compete with Google.']),
  A('googl6', 'GOOGL', false, 'YouTube ad sales disappoint Google', ADS_META, WATCH_NFLX, ADS_AMZN),

  A('nflx1', 'NFLX', true, 'Netflix adds {n} million members', WATCH_GOOGL, CLOUD_ALL_AMZN, WATCH_AAPL),
  A('nflx2', 'NFLX', true, 'New Netflix show breaks viewing records', WATCH_GOOGL, WATCH_META, WATCH_AMZN),
  A('nflx3', 'NFLX', true, 'Netflix raises prices and few people leave', WATCH_AAPL, WATCH_AMZN, WATCH_GOOGL),
  A('nflx4', 'NFLX', false, 'Netflix loses members for the first time', WATCH_GOOGL, WATCH_AMZN, WATCH_AAPL),
  A('nflx5', 'NFLX', false, 'Netflix delays its biggest show', WATCH_GOOGL, WATCH_AMZN, WATCH_META),
  A('nflx6', 'NFLX', false, 'Netflix loses live sports rights to a rival', WATCH_AMZN, WATCH_GOOGL, WATCH_AAPL),

  A('f1', 'F', true, 'Ford truck sales climb {n}%', CAR_RIVAL_TSLA, CAR_DASH, CARS_TSLA),
  A('f2', 'F', true, 'Ford raises its profit forecast', CARS_TSLA, CAR_DASH, CAR_PLAY),
  A('f3', 'F', true, 'Ford hybrid sales hit a record', CAR_RIVAL_TSLA, CAR_CHIPS, CAR_PLAY),
  A('f4', 'F', false, 'Ford recalls trucks for a software fix', CAR_RIVAL_TSLA, CAR_DASH, CAR_CHIPS),
  A('f5', 'F', false, 'Ford pauses a factory as parts run short', CAR_RIVAL_TSLA, CAR_CHIPS, CAR_DASH),
  A('f6', 'F', false, 'Ford says its electric cars still lose money', CARS_TSLA, CAR_CHIPS, CAR_DASH),

  A('btc1', 'BTC', true, 'Big investment funds buy more Bitcoin', COIN_ETH, COIN_XRP, COIN_TSLA),
  A('btc2', 'BTC', true, 'A large retailer starts taking Bitcoin', COIN_ETH, COIN_XRP, COIN_TSLA),
  A('btc3', 'BTC', true, 'Bitcoin fund inflows hit a record', COIN_ETH, COIN_XRP, COIN_NVDA),
  A('btc4', 'BTC', false, 'Large holder moves Bitcoin to sell', COIN_ETH, COIN_XRP, COIN_TSLA),
  A('btc5', 'BTC', false, 'Investors pull money out of Bitcoin funds', COIN_ETH, COIN_XRP, COIN_NVDA),
  A('btc6', 'BTC', false, 'Bitcoin network fees spike as traffic jams', COIN_XRP, COIN_ETH, COIN_TSLA),

  A('eth1', 'ETH', true, 'Ethereum upgrade makes it {n}% cheaper to use', COIN_BTC, COIN_XRP, COIN_FANS),
  A('eth2', 'ETH', true, 'A major bank builds on Ethereum', COIN_BTC, COIN_XRP, COIN_FANS),
  A('eth3', 'ETH', true, 'Ethereum app use hits a record', COIN_BTC, COIN_XRP, COIN_NVDA),
  A('eth4', 'ETH', false, 'Ethereum upgrade delayed again', COIN_BTC, COIN_XRP, COIN_FANS),
  A('eth5', 'ETH', false, 'Popular apps leave Ethereum for a rival', COIN_BTC, COIN_XRP, COIN_FANS),
  A('eth6', 'ETH', false, 'Ethereum slows down under heavy traffic', COIN_BTC, COIN_XRP, COIN_NVDA),

  A('xrp1', 'XRP', true, 'Payment company picks XRP to send money', COIN_BTC, COIN_ETH, COIN_FANS),
  A('xrp2', 'XRP', true, 'XRP added to a big trading app', COIN_BTC, COIN_ETH, COIN_FANS),
  A('xrp3', 'XRP', true, 'Bank test of XRP transfers goes well', COIN_ETH, COIN_BTC, COIN_FANS),
  A('xrp4', 'XRP', false, 'A bank ends its XRP test early', COIN_ETH, COIN_BTC, COIN_FANS),
  A('xrp5', 'XRP', false, 'Big trading app drops XRP rewards', COIN_BTC, COIN_ETH, COIN_FANS),
  A('xrp6', 'XRP', false, 'XRP transfers fall {n}% this month', COIN_BTC, COIN_ETH, COIN_FANS),
];

const W = (id: string, good: boolean, text: string, ...effects: Link[]): WorldTemplate => ({ id, good, text, effects });

const RATE = (d: 1 | -1) => ({
  tsla: ['TSLA', d, 'Most people borrow to buy a car, so loan rates matter.'] as Link,
  f: ['F', d, 'Most people borrow to buy a car, so loan rates matter.'] as Link,
  btc: ['BTC', d, 'When savings accounts pay less, risky assets look better.'] as Link,
  nvda: ['NVDA', d, 'Fast-growing companies swing most when rates change.'] as Link,
});
const DOWN = RATE(1);
const UP = RATE(-1);

export const WORLD_TEMPLATES: WorldTemplate[] = [
  W('w1', true, 'Central bank cuts interest rates', DOWN.tsla, DOWN.f, DOWN.btc, DOWN.nvda),
  W('w2', true, 'Prices are rising more slowly than expected', DOWN.btc, ['AMZN', 1, 'Shoppers have more money left to spend.'], ['NFLX', 1, 'Families keep subscriptions when bills are lower.'], DOWN.nvda),
  W('w3', true, 'Shoppers spend more than expected this month', ['AMZN', 1, 'More shopping means more Amazon orders.'], ['AAPL', 1, 'Gadgets sell better when people feel rich.'], ['F', 1, 'Confident families buy new cars.'], ['META', 1, 'Stores buy more ads when shoppers are spending.']),
  W('w4', true, 'Businesses plan to spend more on AI', ['NVDA', 1, 'AI runs on Nvidia chips.'], ['MSFT', 1, 'Companies buy AI tools from Microsoft.'], ['AMZN', 1, 'Companies rent AI computers from Amazon.'], ['GOOGL', 1, 'Companies rent AI computers from Google.']),
  W('w5', true, 'Fuel prices fall to a two-year low', ['F', 1, 'Cheap fuel helps sell big trucks.'], ['TSLA', -1, 'Cheap fuel makes electric cars less tempting.'], ['AMZN', 1, 'Deliveries cost less.']),
  W('w6', true, 'New tax credit for electric car buyers', ['TSLA', 1, 'The credit makes a Tesla cheaper.'], ['F', 1, 'Ford sells electric cars too.'], ['NVDA', 1, 'Electric cars use a lot of chips.']),
  W('w7', true, 'Lawmakers agree on clear crypto rules', ['BTC', 1, 'Clear rules bring in careful investors.'], ['ETH', 1, 'Clear rules help apps built on Ethereum.'], ['XRP', 1, 'Banks can use coins once the rules are clear.']),
  W('w8', true, 'Countries sign a trade deal on electronics', ['AAPL', 1, 'Apple builds and sells around the world.'], ['NVDA', 1, 'Chips cross many borders before they are sold.'], ['AMZN', 1, 'Imported goods get cheaper to sell.']),
  W('w9', true, 'Government doubles its space budget', ['SPCX', 1, 'SpaceX launches a lot of government missions.'], ['TSLA', 1, 'Traders link Tesla and SpaceX.'], ['NVDA', 1, 'Space programs need a lot of computing.']),
  W('w10', true, 'Advertisers raise budgets for the season', ['META', 1, 'Meta earns nearly all its money from ads.'], ['GOOGL', 1, 'Google earns most of its money from ads.'], ['NFLX', 1, 'Netflix sells ads on its cheaper plan.']),
  W('w11', true, 'Jobs report shows strong hiring', ['AMZN', 1, 'People with jobs shop more.'], ['F', 1, 'People with jobs buy cars.'], ['MSFT', 1, 'More office workers means more software.'], ['BTC', -1, 'Strong hiring can keep interest rates high.']),
  W('w12', true, 'Chip factories report the shortage is over', ['NVDA', 1, 'Nvidia can finally fill its orders.'], ['AAPL', 1, 'Apple can build more iPhones.'], ['F', 1, 'Ford can finish cars waiting on chips.'], ['TSLA', 1, 'Tesla can build more cars.']),
  W('w13', true, 'Phone upgrades surge around the world', ['AAPL', 1, 'Many of those new phones are iPhones.'], ['GOOGL', 1, 'Many new phones run Android from Google.'], ['META', 1, 'Better phones mean more time on apps.']),
  W('w14', true, 'Travelers and gamers push data use up', ['SPCX', 1, 'Starlink sells internet where cables do not reach.'], ['AMZN', 1, 'Busy apps rent more Amazon computers.'], ['MSFT', 1, 'Xbox and cloud games run on Microsoft servers.']),
  W('w15', true, 'Pension funds may add crypto', ['BTC', 1, 'Funds would start with the biggest coin.'], ['ETH', 1, 'Funds would likely add the second biggest coin.'], ['XRP', 1, 'Smaller coins follow the big ones.']),
  W('w16', true, 'Cold snap keeps families at home', ['NFLX', 1, 'People stream more when stuck inside.'], ['AMZN', 1, 'People order online when stuck inside.'], ['F', -1, 'Fewer people visit car dealers.'], ['SPCX', -1, 'Bad weather delays rocket launches.']),
  W('w17', true, 'Metal prices tumble', ['F', 1, 'Steel and aluminum are a big part of a truck.'], ['TSLA', 1, 'Batteries and car bodies get cheaper.'], ['AAPL', 1, 'Phone cases and parts get cheaper.']),
  W('w18', true, 'Stock buying jumps as confidence returns', ['NVDA', 1, 'New money goes to popular stocks first.'], ['TSLA', 1, 'New money goes to popular stocks first.'], ['BTC', 1, 'Confident traders buy riskier things.']),
  W('w19', true, 'New rules speed up data center building', ['NVDA', 1, 'New data centers get filled with Nvidia chips.'], ['MSFT', 1, 'Microsoft can add computers faster.'], ['GOOGL', 1, 'Google can add computers faster.']),
  W('w20', true, 'Sending money abroad surges this quarter', ['XRP', 1, 'XRP is made for sending money abroad.'], ['BTC', 1, 'Some people send money home with Bitcoin.'], ['ETH', 1, 'Digital dollars often move on Ethereum.']),

  W('w21', false, 'Central bank raises interest rates', UP.tsla, UP.f, UP.btc, UP.nvda),
  W('w22', false, 'Prices are rising faster than expected', ['AMZN', -1, 'Shoppers cut back when bills climb.'], ['NFLX', -1, 'Subscriptions get cancelled when money is tight.'], ['BTC', 1, 'Some people buy Bitcoin when money loses value.'], UP.nvda),
  W('w23', false, 'Shoppers cut back as bills climb', ['AMZN', -1, 'Less shopping means fewer Amazon orders.'], ['AAPL', -1, 'People keep their old phones longer.'], ['NFLX', 1, 'A night of streaming is cheaper than going out.'], ['F', -1, 'Families put off buying a car.']),
  W('w24', false, 'Businesses freeze AI spending plans', ['NVDA', -1, 'Fewer AI projects means fewer chip orders.'], ['MSFT', -1, 'Companies buy fewer AI tools.'], ['AMZN', -1, 'Companies rent fewer AI computers.'], ['GOOGL', -1, 'Companies rent fewer AI computers.']),
  W('w25', false, 'Fuel prices jump {n}% in a week', ['F', -1, 'Big trucks cost more to drive.'], ['TSLA', 1, 'Electric cars look better when fuel is expensive.'], ['AMZN', -1, 'Deliveries cost more.']),
  W('w26', false, 'Electric car tax credit ends early', ['TSLA', -1, 'Teslas cost buyers more without it.'], ['F', 1, 'Ford sells mostly gas trucks and hybrids.'], ['NVDA', -1, 'Electric cars use a lot of chips.']),
  W('w27', false, 'Lawmakers propose tough crypto limits', ['BTC', -1, 'Careful investors back away.'], ['ETH', -1, 'Apps on Ethereum face new rules.'], ['XRP', -1, 'Banks wait when the rules get tougher.']),
  W('w28', false, 'New taxes on imported electronics', ['AAPL', -1, 'Many Apple products are built overseas.'], ['NVDA', -1, 'Nvidia chips are made overseas.'], ['AMZN', -1, 'Imported goods cost more to sell.']),
  W('w29', false, 'Government trims its space budget', ['SPCX', -1, 'SpaceX launches a lot of government missions.'], ['TSLA', -1, 'Traders link Tesla and SpaceX.'], ['AMZN', -1, 'Amazon launches satellites too.']),
  W('w30', false, 'Advertisers slash budgets', ['META', -1, 'Meta earns nearly all its money from ads.'], ['GOOGL', -1, 'Google earns most of its money from ads.'], ['NFLX', -1, 'Netflix sells ads on its cheaper plan.']),
  W('w31', false, 'Hiring slows sharply', ['AMZN', -1, 'Worried families shop less.'], ['F', -1, 'Worried families put off buying a car.'], ['MSFT', -1, 'Fewer office workers means less software.'], ['BTC', 1, 'Slow hiring can bring lower interest rates.']),
  W('w32', false, 'Earthquake halts a major chip factory', ['NVDA', -1, 'Nvidia chips are made in outside factories.'], ['AAPL', -1, 'iPhones need the newest chips.'], ['F', -1, 'Cars sit unfinished without chips.'], ['TSLA', -1, 'Cars sit unfinished without chips.']),
  W('w33', false, 'Storm closes the busiest shipping port', ['AMZN', -1, 'Orders get stuck at sea.'], ['AAPL', -1, 'New gadgets arrive late.'], ['F', -1, 'Car parts arrive late.'], ['NFLX', 1, 'Streaming needs no ships.']),
  W('w34', false, 'New privacy rules limit ad tracking', ['META', -1, 'Ads earn less when they cannot be targeted.'], ['GOOGL', -1, 'Ads earn less when they cannot be targeted.'], ['AAPL', 1, 'Apple sells itself on privacy.']),
  W('w35', false, 'Crypto exchange freezes withdrawals', ['BTC', -1, 'Scared owners sell their coins.'], ['ETH', -1, 'Scared owners sell their coins.'], ['XRP', -1, 'Smaller coins fall hardest in a scare.']),
  W('w36', false, 'Power prices surge {n}%', ['NVDA', -1, 'AI data centers use huge amounts of power.'], ['BTC', -1, 'Making new Bitcoin takes a lot of power.'], ['TSLA', 1, 'Tesla sells home batteries that save on power.'], ['GOOGL', -1, 'Data centers cost more to run.']),
  W('w37', false, 'Metal prices surge {n}%', ['F', -1, 'Steel and aluminum are a big part of a truck.'], ['TSLA', -1, 'Batteries get more expensive.'], ['AAPL', -1, 'Phone parts cost more.']),
  W('w38', false, 'Investors rush out of risky stocks', ['NVDA', -1, 'The most popular stocks fall hardest in a rush.'], ['TSLA', -1, 'The most popular stocks fall hardest in a rush.'], ['BTC', -1, 'Nervous traders sell coins first.'], ['F', 1, 'Older, cheaper stocks can feel safer.']),
  W('w39', false, 'Storms ground rocket launches for weeks', ['SPCX', -1, 'No launches means no launch income.'], ['AMZN', -1, 'Amazon satellites wait for a ride too.'], ['TSLA', -1, 'Traders link Tesla and SpaceX.']),
  W('w40', false, 'Regulators look closely at big tech mergers', ['MSFT', -1, 'Microsoft grows partly by buying companies.'], ['META', -1, 'Meta grew by buying Instagram and WhatsApp.'], ['GOOGL', -1, 'Google grew by buying YouTube and others.'], ['NFLX', 1, 'Rules aimed at giants help their rivals.']),
];

export function fill(text: string, blanks: { n: number }) {
  return text.replace('{n}', String(blanks.n));
}

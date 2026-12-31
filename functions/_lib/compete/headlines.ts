/**
 * Headline templates for the trading competition. Each one says something good or bad about
 * one asset, or about the world, and lists more possible knock-on effects than any one run
 * uses: the market engine picks which happen. Every effect carries a reason a middle schooler
 * can follow, kept on the server and shown only on the results screen. Blanks: {product} (one
 * of the asset's products), {city} and {n}. Ten words or fewer once filled
 * (tests/compete/headlines.test.ts checks), fictional companies only, no em dashes.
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

const SODA_MEAL: Link = ['FIZZ', 1, 'Byte Burger sells a Sparkle Soda with most meals.'];
const HOME_COOK: Link = ['LEAF', -1, 'When people eat out less, they buy more groceries.'];
const ROBO_FARM: Link = ['ROBO', 1, 'Farms buy RoboRanch robots to grow the extra food.'];
const LEAF_ROBO: Link = ['ROBO', 1, 'Greenleaf buys from farms that use RoboRanch robots.'];
const BURGER_SODA: Link = ['BYTE', 1, 'Byte Burger meals come with Sparkle Soda.'];
const STORE_SODA: Link = ['LEAF', 1, 'Greenleaf stores sell a lot of Sparkle Soda.'];
const SODA_SHIP: Link = ['WAVE', 1, 'Bluewave ships Sparkle Soda around the world.'];
const SUN_CLOUD: Link = ['KITE', 1, "Solaris power runs CloudKite's data centers."];
const SUN_MINT: Link = ['GRID', 1, 'Gridmint computers run on Solaris power.'];
const SUN_TRAIN: Link = ['ZOOM', 1, 'ZoomRail electric trains run on Solaris power.'];
const RAIL_SHIP: Link = ['WAVE', -1, 'Cargo that skips the trains goes by ship instead.'];
const RAIL_SHOES: Link = ['ORBT', 1, 'ZoomRail carries Orbit sneakers from the port to stores.'];
const RAIL_FOOD: Link = ['LEAF', 1, 'Fresh food reaches Greenleaf stores by train.'];
const SHIP_SHOES: Link = ['ORBT', 1, 'Orbit sneakers come to stores on Bluewave ships.'];
const SHIP_FOOD: Link = ['LEAF', 1, 'Imported food reaches Greenleaf on Bluewave ships.'];
const SHIP_RAIL: Link = ['ZOOM', -1, 'Cargo moves between ships and trains.'];
const BANK_LOAN: Link = ['FCBK', 1, 'Fin City Bank lent this company a lot of money.'];
const CLOUD_GAME: Link = ['PXLP', 1, 'PixelPlay games run on CloudKite servers.'];
const CLOUD_QUILL: Link = ['QUIL', 1, 'Quillcoin games run on CloudKite servers.'];
const CLOUD_MINT: Link = ['GRID', 1, 'Many Gridmint miners rent CloudKite computers.'];
const GAME_CLOUD: Link = ['KITE', 1, 'CloudKite runs the servers for PixelPlay games.'];
const GAME_QUILL: Link = ['QUIL', 1, 'Players spend Quillcoin inside PixelPlay games.'];
const GAMER_SODA: Link = ['FIZZ', 1, 'Gamers drink a lot of Sparkle Soda.'];
const GAME_SHOES: Link = ['ORBT', 1, 'Orbit sells hoodies and sneakers from PixelPlay games.'];
const FARM_FOOD: Link = ['LEAF', 1, 'Robot farms make groceries cheaper to stock.'];
const FARM_BURGER: Link = ['BYTE', 1, 'Food gets cheaper for Byte Burger to make.'];
const CLOUD_ROBO: Link = ['ROBO', 1, 'RoboRanch robots run on CloudKite software.'];
const ROBO_CLOUD: Link = ['KITE', 1, 'RoboRanch robots run on CloudKite software.'];
const CLINIC_CLOUD: Link = ['KITE', 1, 'Healio keeps its health records on CloudKite.'];
const CLINIC_STORE: Link = ['LEAF', 1, 'Healio runs pharmacies inside Greenleaf stores.'];
const CARD_SHOP: Link = ['FCBK', 1, 'Shoppers pay with Fin City Bank cards, and the bank earns fees.'];
const BANK_CLOUD: Link = ['KITE', 1, 'The Fin City Bank app runs on CloudKite.'];
const COIN_VS_BANK: Link = ['LANT', -1, 'Savers pick between the bank and Lanterno.'];
const LANT_QUIL: Link = ['QUIL', 1, 'Quillcoin often follows Lanterno.'];
const LANT_GRID: Link = ['GRID', 1, 'Gridmint often follows Lanterno.'];
const LANT_BANK: Link = ['FCBK', -1, 'People move money between coins and the bank.'];
const QUIL_GAME: Link = ['PXLP', 1, 'Quillcoin is the money inside PixelPlay games.'];
const QUIL_GRID: Link = ['GRID', 1, 'Traders who buy one small coin often buy others.'];
const QUIL_CLOUD: Link = ['KITE', 1, 'Coin games run on CloudKite servers.'];
const MINT_SUN: Link = ['SOLR', 1, 'Gridmint mines buy a lot of Solaris power.'];
const MINT_CLOUD: Link = ['KITE', 1, 'Gridmint miners rent CloudKite computers.'];
const MINT_QUIL: Link = ['QUIL', 1, 'Traders who buy one small coin often buy others.'];
const MINT_LANT: Link = ['LANT', 1, 'News about one coin moves the others.'];

const A = (id: string, asset: string, good: boolean, text: string, links: Link[]): AssetTemplate => ({ id, asset, good, text, links });

export const ASSET_TEMPLATES: AssetTemplate[] = [
  // Byte Burger
  A('byte-1', 'BYTE', true, 'Byte Burger sales jump {n}% on the new {product}', [SODA_MEAL, HOME_COOK, ROBO_FARM]),
  A('byte-2', 'BYTE', true, 'Byte Burger opens {n} new restaurants in {city}', [SODA_MEAL, ROBO_FARM, HOME_COOK]),
  A('byte-3', 'BYTE', true, 'Byte Burger cuts prices and lines go out the door', [SODA_MEAL, ['LEAF', -1, 'Cheap burgers pull shoppers away from grocery stores.'], ROBO_FARM]),
  A('byte-4', 'BYTE', false, 'Food scare closes Byte Burger kitchens in {city}', [SODA_MEAL, ['LEAF', -1, 'People cook at home and buy more groceries.'], ROBO_FARM]),
  A('byte-5', 'BYTE', false, 'Byte Burger sales slump as diners stay home', [SODA_MEAL, HOME_COOK, ['ORBT', 1, 'People who skip eating out often skip shopping too.']]),
  A('byte-6', 'BYTE', false, 'Byte Burger recalls its {product} after complaints', [SODA_MEAL, HOME_COOK, ROBO_FARM]),
  // Greenleaf Grocers
  A('leaf-1', 'LEAF', true, 'Greenleaf Grocers sales rise {n}% as families cook more', [['BYTE', -1, 'Families who cook at home eat out less.'], LEAF_ROBO, ['WAVE', 1, 'More groceries means more food shipped in.']]),
  A('leaf-2', 'LEAF', true, 'Greenleaf Grocers signs a deal for cheaper farm food', [LEAF_ROBO, ['ZOOM', 1, 'The fresh food will travel by ZoomRail.'], ['WAVE', 1, 'Some of the food comes by ship.']]),
  A('leaf-3', 'LEAF', true, 'Greenleaf {product} delivery wins {n} thousand new members', [['BYTE', -1, 'Delivered groceries mean fewer fast food meals.'], ['KITE', 1, 'The delivery app runs on CloudKite servers.'], ['ZOOM', 1, 'Greenleaf moves its food by train.']]),
  A('leaf-4', 'LEAF', false, 'Greenleaf Grocers shelves empty after shipping delays', [['WAVE', 1, 'The same delays are slowing Bluewave ships.'], ['BYTE', -1, 'Shoppers with empty shelves grab fast food instead.'], ['ZOOM', -1, 'Stores switch to trains to get food in.']]),
  A('leaf-5', 'LEAF', false, 'Greenleaf Grocers warns farm costs are rising fast', [['ROBO', -1, 'High farm costs push farms to buy robots.'], ['BYTE', 1, 'Byte Burger pays the same higher food prices.'], ['FIZZ', 1, 'Sparkle Soda buys sugar from the same farms.']]),
  A('leaf-6', 'LEAF', false, 'Greenleaf Grocers loses shoppers to a new rival', [LEAF_ROBO, ['WAVE', 1, 'Greenleaf orders less food from overseas.'], ['KITE', 1, 'Greenleaf cuts back on its CloudKite app.']]),
  // Sparkle Soda
  A('fizz-1', 'FIZZ', true, "Sparkle Soda {product} becomes the summer's top drink", [BURGER_SODA, STORE_SODA, SODA_SHIP]),
  A('fizz-2', 'FIZZ', true, 'Sparkle Soda becomes official drink of Fin City Football', [BURGER_SODA, STORE_SODA, ['ORBT', 1, 'Football fans buy team sneakers too.']]),
  A('fizz-3', 'FIZZ', true, 'Sparkle Soda profits beat forecasts by {n}%', [BURGER_SODA, STORE_SODA, SODA_SHIP]),
  A('fizz-4', 'FIZZ', false, 'Sparkle Soda recalls {product} cans over a bad taste', [BURGER_SODA, STORE_SODA, SODA_SHIP]),
  A('fizz-5', 'FIZZ', false, 'New sugar tax plan hits Sparkle Soda sales', [BURGER_SODA, STORE_SODA, SODA_SHIP]),
  A('fizz-6', 'FIZZ', false, 'Broken machines shut the main Sparkle Soda factory', [['BYTE', 1, 'Byte Burger runs short of soda for its meals.'], STORE_SODA, SODA_SHIP]),
  // Solaris Power
  A('solr-1', 'SOLR', true, 'Solaris Power wins a contract to power {city}', [SUN_CLOUD, SUN_MINT, SUN_TRAIN]),
  A('solr-2', 'SOLR', true, 'Solaris Power {product} sets a record for power made', [SUN_CLOUD, SUN_MINT, SUN_TRAIN]),
  A('solr-3', 'SOLR', true, 'Solaris Power cuts its prices for big customers', [SUN_CLOUD, SUN_MINT, SUN_TRAIN]),
  A('solr-4', 'SOLR', false, 'Cloudy week cuts Solaris Power output by {n}%', [SUN_CLOUD, SUN_MINT, SUN_TRAIN]),
  A('solr-5', 'SOLR', false, 'Solaris Power {product} shut down after a fire', [SUN_CLOUD, SUN_MINT, SUN_TRAIN]),
  A('solr-6', 'SOLR', false, 'Solaris Power misses its profit target by {n}%', [BANK_LOAN, SUN_MINT, SUN_CLOUD]),
  // ZoomRail Transit
  A('zoom-1', 'ZOOM', true, 'ZoomRail Transit opens the new {product} to {city}', [RAIL_SHIP, RAIL_SHOES, RAIL_FOOD, ['SOLR', 1, 'New trains buy more Solaris power.']]),
  A('zoom-2', 'ZOOM', true, 'ZoomRail ticket sales hit a record {n} million', [['SOLR', 1, 'Busier trains buy more Solaris power.'], ['BYTE', 1, 'Busy stations sell more Byte Burger meals.'], ['FCBK', 1, 'Fin City Bank lent ZoomRail money for its trains.']]),
  A('zoom-3', 'ZOOM', true, 'ZoomRail Transit wins a cargo deal with big stores', [RAIL_SHIP, RAIL_SHOES, RAIL_FOOD]),
  A('zoom-4', 'ZOOM', false, 'ZoomRail Transit trains stopped by a track failure', [['WAVE', -1, 'Shippers send cargo by sea instead.'], ['ORBT', 1, 'Sneaker deliveries are stuck on the trains.'], ['LEAF', 1, 'Fresh food cannot reach Greenleaf stores.']]),
  A('zoom-5', 'ZOOM', false, 'ZoomRail workers strike and {city} trains stand still', [RAIL_SHIP, ['BYTE', 1, 'Fewer travelers buy meals at stations.'], RAIL_FOOD]),
  A('zoom-6', 'ZOOM', false, 'ZoomRail Transit riders fall {n}% this month', [['SOLR', 1, 'ZoomRail buys less power from Solaris.'], ['BYTE', 1, 'Quieter stations sell fewer Byte Burger meals.'], ['FCBK', 1, 'Fin City Bank lent ZoomRail money for its trains.']]),
  // Bluewave Shipping
  A('wave-1', 'WAVE', true, 'Bluewave Shipping adds {n} new cargo ships', [SHIP_SHOES, SHIP_FOOD, SHIP_RAIL, BANK_LOAN]),
  A('wave-2', 'WAVE', true, 'Bluewave {product} sets a record for fastest crossing', [SHIP_SHOES, SHIP_FOOD, SHIP_RAIL]),
  A('wave-3', 'WAVE', true, 'Bluewave Shipping wins a huge new trade contract', [SHIP_SHOES, SHIP_FOOD, SHIP_RAIL, BANK_LOAN]),
  A('wave-4', 'WAVE', false, 'Storm closes the biggest port, Bluewave ships stuck', [['ORBT', 1, "Orbit's shoes are stuck on the ships."], ['ZOOM', -1, 'Cargo moves to trains instead.'], SHIP_FOOD]),
  A('wave-5', 'WAVE', false, 'Bluewave Shipping cargo ship runs aground near {city}', [SHIP_SHOES, SHIP_FOOD, ['ZOOM', -1, 'Cargo moves to trains instead.']]),
  A('wave-6', 'WAVE', false, 'Bluewave Shipping crews go on strike at every port', [SHIP_SHOES, SHIP_FOOD, ['ZOOM', -1, 'Cargo moves to trains instead.']]),
  // CloudKite Tech
  A('kite-1', 'KITE', true, 'CloudKite Tech launches {product} and orders pour in', [CLOUD_GAME, ['SOLR', 1, "CloudKite's data centers buy Solaris power."], CLOUD_QUILL]),
  A('kite-2', 'KITE', true, 'CloudKite Tech profits up {n}% on cloud demand', [['SOLR', 1, 'A busier cloud buys more Solaris power.'], CLOUD_MINT, CLOUD_ROBO]),
  A('kite-3', 'KITE', true, 'CloudKite Tech builds a giant data center in {city}', [['SOLR', 1, 'The data center will buy lots of Solaris power.'], CLOUD_GAME, ['GRID', -1, 'Power gets scarcer for Gridmint miners.']]),
  A('kite-4', 'KITE', false, 'CloudKite outage knocks games offline for hours', [CLOUD_GAME, ['QUIL', 1, 'Players cannot spend Quillcoin in games that are down.'], CLOUD_MINT]),
  A('kite-5', 'KITE', false, 'CloudKite Tech hacked, customer data at risk', [CLOUD_GAME, ['FCBK', 1, 'Fin City Bank keeps its data on CloudKite.'], CLOUD_QUILL]),
  A('kite-6', 'KITE', false, 'CloudKite Tech warns sales will slow this year', [['SOLR', 1, 'CloudKite will buy less Solaris power.'], CLOUD_MINT, CLOUD_ROBO]),
  // RoboRanch Robotics
  A('robo-1', 'ROBO', true, 'RoboRanch robots cut farm costs by {n}%', [FARM_FOOD, FARM_BURGER, ['FIZZ', 1, 'Sugar farms spend less too.'], ROBO_CLOUD]),
  A('robo-2', 'ROBO', true, 'RoboRanch {product} sells out in {n} days', [FARM_FOOD, FARM_BURGER, ['FCBK', 1, 'Farms borrow from Fin City Bank to buy robots.']]),
  A('robo-3', 'ROBO', true, "RoboRanch wins a deal with the country's biggest farm", [FARM_FOOD, FARM_BURGER, ROBO_CLOUD]),
  A('robo-4', 'ROBO', false, 'Chip shortage stalls the RoboRanch robot factory', [['KITE', 1, 'CloudKite needs the same chips.'], ['LEAF', 1, 'Farms without new robots pay more to grow food.'], ['BYTE', 1, 'Food stays costly for Byte Burger.']]),
  A('robo-5', 'ROBO', false, 'RoboRanch recalls {product} after field accidents', [FARM_FOOD, FARM_BURGER, ['FCBK', 1, 'Fin City Bank lent farms money for these robots.']]),
  A('robo-6', 'ROBO', false, 'RoboRanch orders fall as farms cut spending', [['KITE', 1, 'Fewer robots means less CloudKite software sold.'], ['FCBK', 1, 'Fin City Bank makes fewer farm loans.'], FARM_FOOD]),
  // PixelPlay Games
  A('pxlp-1', 'PXLP', true, "PixelPlay's new game {product} breaks sales records", [GAME_CLOUD, GAME_QUILL, GAMER_SODA]),
  A('pxlp-2', 'PXLP', true, 'PixelPlay {product} wins Game of the Year', [GAME_CLOUD, GAME_QUILL, GAME_SHOES]),
  A('pxlp-3', 'PXLP', true, 'PixelPlay Games players hit {n} million a day', [GAME_CLOUD, GAME_QUILL, GAMER_SODA]),
  A('pxlp-4', 'PXLP', false, 'PixelPlay delays {product} by a whole year', [GAME_CLOUD, GAME_QUILL, GAME_SHOES]),
  A('pxlp-5', 'PXLP', false, "PixelPlay Games bug wipes players' saved progress", [GAME_QUILL, ['KITE', 1, 'Fewer players means less server time from CloudKite.'], GAME_SHOES]),
  A('pxlp-6', 'PXLP', false, 'PixelPlay Games sales fall {n}% as players lose interest', [GAME_CLOUD, GAME_QUILL, GAMER_SODA]),
  // Healio Health
  A('heal-1', 'HEAL', true, "Healio Health's new {product} passes its final tests", [CLINIC_CLOUD, BANK_LOAN, CLINIC_STORE]),
  A('heal-2', 'HEAL', true, 'Flu season packs Healio Health clinics', [['BYTE', -1, 'Sick people skip eating out.'], ['ZOOM', -1, 'Fewer people ride trains when they are sick.'], ['LEAF', 1, 'Greenleaf sells soup and cold medicine.']]),
  A('heal-3', 'HEAL', true, 'Healio Health opens {n} new clinics in {city}', [CLINIC_CLOUD, BANK_LOAN, CLINIC_STORE]),
  A('heal-4', 'HEAL', false, "Healio Health's {product} fails its final test", [CLINIC_CLOUD, BANK_LOAN, CLINIC_STORE]),
  A('heal-5', 'HEAL', false, 'Rivals copy the Healio Health {product} for less', [CLINIC_CLOUD, BANK_LOAN, CLINIC_STORE]),
  A('heal-6', 'HEAL', false, 'Mild flu season leaves Healio Health clinics quiet', [['BYTE', -1, 'Healthy people eat out more.'], ['ZOOM', -1, 'More healthy people ride the trains.'], ['LEAF', 1, 'Greenleaf sells less cold medicine.']]),
  // Orbit Outfitters
  A('orbt-1', 'ORBT', true, 'Orbit Outfitters {product} sells out in {n} hours', [['WAVE', 1, 'Bluewave ships the sneakers to stores.'], ['ZOOM', 1, 'ZoomRail carries the boxes from the port.'], CARD_SHOP]),
  A('orbt-2', 'ORBT', true, 'Orbit Outfitters back to school sales up {n}%', [['WAVE', 1, 'Bluewave ships the clothes to stores.'], ['ZOOM', 1, 'ZoomRail carries the boxes from the port.'], CARD_SHOP]),
  A('orbt-3', 'ORBT', true, 'Pop star wears Orbit Outfitters on her world tour', [['WAVE', 1, 'Bluewave ships the sneakers to stores.'], ['ZOOM', 1, 'ZoomRail carries the boxes from the port.'], ['PXLP', 1, 'PixelPlay sells Orbit outfits inside its games.']]),
  A('orbt-4', 'ORBT', false, 'Orbit Outfitters sneakers stuck at a blocked port', [['WAVE', 1, 'The blocked port also stops Bluewave ships.'], ['ZOOM', -1, 'Orbit sends its next boxes by train.'], ['LEAF', 1, 'Other imported goods are stuck too.']]),
  A('orbt-5', 'ORBT', false, 'Orbit Outfitters {product} soles fall apart, refunds soar', [['WAVE', 1, 'Fewer new orders for Bluewave to ship.'], ['ZOOM', 1, 'Fewer boxes for ZoomRail to carry.'], CARD_SHOP]),
  A('orbt-6', 'ORBT', false, 'Orbit Outfitters sales drop as shoppers save money', [['WAVE', 1, 'Fewer clothes for Bluewave to ship.'], ['ZOOM', 1, 'Fewer boxes for ZoomRail to carry.'], ['BYTE', 1, 'Shoppers who save also eat out less.']]),
  // Fin City Bank Corp
  A('fcbk-1', 'FCBK', true, 'Fin City Bank Corp profits jump {n}% on loans', [['ROBO', 1, 'The bank lends to farms buying robots.'], ['ZOOM', 1, 'The bank lends ZoomRail money for trains.'], ['WAVE', 1, 'The bank lends to shipping companies too.']]),
  A('fcbk-2', 'FCBK', true, 'Fin City Bank {product} wins {n} thousand customers', [BANK_CLOUD, COIN_VS_BANK, ['ORBT', 1, 'New card holders go shopping.']]),
  A('fcbk-3', 'FCBK', true, 'Fin City Bank Corp gets a top safety grade', [COIN_VS_BANK, ['QUIL', -1, 'Savers feel safer at the bank than in coins.'], ['GRID', -1, 'Savers feel safer at the bank than in coins.']]),
  A('fcbk-4', 'FCBK', false, 'Fin City Bank Corp hit by many bad loans', [['ROBO', 1, 'The bank will lend less to farms for robots.'], ['ZOOM', 1, 'ZoomRail needs bank loans for new trains.'], ['LANT', -1, 'Worried savers move money into Lanterno.']]),
  A('fcbk-5', 'FCBK', false, 'Fin City Bank Corp app down for a whole day', [BANK_CLOUD, ['LANT', -1, 'Customers try paying with Lanterno instead.'], ['ORBT', 1, 'Shoppers cannot pay for sneakers.']]),
  A('fcbk-6', 'FCBK', false, 'Fin City Bank Corp loses big on a crypto bet', [['LANT', 1, 'The bank is selling its Lanterno to cover the loss.'], ['GRID', 1, 'The bank is selling its coins.'], ['QUIL', 1, 'The bank is selling its coins.']]),
  // Lanterno
  A('lant-1', 'LANT', true, 'Lanterno now accepted at {n} thousand more shops', [LANT_QUIL, LANT_GRID, LANT_BANK]),
  A('lant-2', 'LANT', true, '{product} app hits {n} million users', [LANT_QUIL, LANT_GRID, LANT_BANK]),
  A('lant-3', 'LANT', true, 'Big fund buys {n} million dollars of Lanterno', [LANT_QUIL, LANT_GRID, ['FCBK', 1, 'The fund bought its coins through Fin City Bank.']]),
  A('lant-4', 'LANT', false, 'Hackers steal {n} million from a Lanterno exchange', [LANT_QUIL, LANT_GRID, ['FCBK', -1, 'Scared coin owners move cash back to the bank.']]),
  A('lant-5', 'LANT', false, 'Lanterno network freezes for {n} hours', [LANT_QUIL, LANT_GRID, LANT_BANK]),
  A('lant-6', 'LANT', false, "Lanterno's biggest owner sells all their coins", [LANT_QUIL, LANT_GRID, LANT_BANK]),
  // Quillcoin
  A('quil-1', 'QUIL', true, 'Quillcoin added as payment in {n} new games', [QUIL_GAME, QUIL_CLOUD, QUIL_GRID]),
  A('quil-2', 'QUIL', true, '{product} passes {n} million players', [QUIL_GAME, QUIL_GRID, QUIL_CLOUD]),
  A('quil-3', 'QUIL', true, 'Quillcoin wins a deal with a giant toy store', [QUIL_GAME, QUIL_GRID, QUIL_CLOUD]),
  A('quil-4', 'QUIL', false, 'Quillcoin game shop hacked and coins stolen', [['PXLP', 1, 'Players worry about spending in games.'], QUIL_GRID, QUIL_CLOUD]),
  A('quil-5', 'QUIL', false, 'Game makers stop taking Quillcoin in their shops', [QUIL_GAME, QUIL_GRID, QUIL_CLOUD]),
  A('quil-6', 'QUIL', false, 'Quillcoin creators sell {n}% of their coins', [QUIL_GRID, ['LANT', 1, 'Coin traders get nervous about all coins.'], ['FCBK', -1, 'Worried coin owners move cash to the bank.']]),
  // Gridmint
  A('grid-1', 'GRID', true, 'Gridmint mining gets {n}% cheaper with new chips', [MINT_SUN, MINT_CLOUD, MINT_QUIL]),
  A('grid-2', 'GRID', true, '{product} opens as the biggest Gridmint mine yet', [MINT_SUN, MINT_CLOUD, MINT_QUIL]),
  A('grid-3', 'GRID', true, 'Gridmint switches to {n}% solar power', [['SOLR', 1, 'Gridmint will buy its power from Solaris.'], MINT_QUIL, MINT_LANT]),
  A('grid-4', 'GRID', false, 'Power cut shuts down Gridmint mines in {city}', [['SOLR', 1, 'Solaris sells less power to the mines.'], MINT_CLOUD, MINT_QUIL]),
  A('grid-5', 'GRID', false, 'Gridmint bug lets {n} coins be spent twice', [MINT_QUIL, MINT_LANT, ['FCBK', -1, 'Coin owners move money back to the bank.']]),
  A('grid-6', 'GRID', false, '{city} bans Gridmint mines for using too much power', [MINT_SUN, MINT_CLOUD, MINT_QUIL]),
];

const W = (id: string, good: boolean, text: string, effects: Link[]): WorldTemplate => ({ id, good, text, effects });

export const WORLD_TEMPLATES: WorldTemplate[] = [
  W('fuel-up', false, 'Fuel prices jump {n}% overnight', [['WAVE', -1, 'Ships burn a lot of fuel.'], ['ZOOM', -1, 'Diesel trains cost more to run.'], ['SOLR', 1, 'Pricey fuel makes solar power look cheap.'], ['ORBT', -1, 'Shipping sneakers costs more.']]),
  W('fuel-down', true, 'Fuel prices fall to a {n} year low', [['WAVE', 1, 'Ships burn a lot of fuel.'], ['ZOOM', 1, 'Trains cost less to run.'], ['SOLR', -1, 'Cheap fuel makes solar power less needed.'], ['ORBT', 1, 'Shipping sneakers costs less.']]),
  W('rates-up', false, 'Interest rates go up', [['FCBK', 1, 'Banks earn more on their loans.'], ['ROBO', -1, 'Farms borrow money to buy robots.'], ['LANT', -1, 'Savers move money from coins to the bank.'], ['KITE', -1, 'Tech companies borrow to grow.']]),
  W('rates-down', true, 'Interest rates go down', [['FCBK', -1, 'Banks earn less on their loans.'], ['ROBO', 1, 'Farms can borrow cheaply to buy robots.'], ['LANT', 1, 'Bank savings pay less, so coins look better.'], ['KITE', 1, 'Tech companies borrow cheaply to grow.']]),
  W('heat', false, 'Heat wave hits Fin City', [['FIZZ', 1, 'People buy cold drinks.'], ['LEAF', -1, 'Crops suffer in the heat.'], ['GRID', -1, 'Power gets expensive for coin mines.'], ['KITE', -1, 'Cooling servers costs more.']]),
  W('cold', false, 'Cold snap freezes Fin City for a week', [['FIZZ', -1, 'Nobody wants cold soda.'], ['HEAL', 1, 'Clinics fill with colds and flu.'], ['ZOOM', -1, 'Frozen tracks slow the trains.'], ['SOLR', -1, 'Short gray days mean less solar power.']]),
  W('spend-up', true, 'Shoppers spend more than ever this holiday', [['ORBT', 1, 'Sneakers are a popular gift.'], ['BYTE', 1, 'Busy shoppers grab fast food.'], ['PXLP', 1, 'Games are a popular gift.'], ['FCBK', 1, 'Card payments earn the bank fees.']]),
  W('spend-down', false, 'Shoppers cut spending as prices rise', [['ORBT', -1, 'People put off buying new clothes.'], ['BYTE', -1, 'People eat out less to save money.'], ['PXLP', -1, 'New games can wait.'], ['LEAF', 1, 'People cook at home to save money.']]),
  W('crypto-rules', true, 'New crypto rules make coins safer to own', [['LANT', 1, 'Safer coins draw new buyers.'], ['QUIL', 1, 'Safer coins draw new buyers.'], ['GRID', 1, 'Safer coins draw new buyers.'], ['FCBK', -1, 'Coins compete with bank savings.']]),
  W('crypto-ban', false, 'Government plans a strict crackdown on crypto', [['LANT', -1, 'Coin owners rush to sell.'], ['QUIL', -1, 'Coin owners rush to sell.'], ['GRID', -1, 'Coin owners rush to sell.'], ['FCBK', 1, 'Money moves back into the bank.']]),
  W('storm-lanes', false, 'Big storm heads for the shipping lanes', [['WAVE', -1, 'Ships wait out the storm.'], ['ORBT', -1, 'Sneakers on the ships arrive late.'], ['ZOOM', 1, 'Cargo moves to trains.'], ['LEAF', -1, 'Imported food gets delayed.']]),
  W('calm-seas', true, 'Calm seas and clear ports all month', [['WAVE', 1, 'Ships run on time.'], ['ORBT', 1, 'Sneakers reach stores on time.'], ['ZOOM', -1, 'Cargo goes back to ships.'], ['LEAF', 1, 'Imported food arrives fresh.']]),
  W('chips-short', false, 'Computer chip shortage gets worse', [['ROBO', -1, 'Robots need chips.'], ['KITE', -1, 'New servers need chips.'], ['PXLP', -1, 'Game consoles need chips.'], ['GRID', -1, 'Mining computers need chips.']]),
  W('chips-cheap', true, 'Chip factories catch up and prices fall', [['ROBO', 1, 'Robots get cheaper to build.'], ['KITE', 1, 'New servers get cheaper.'], ['PXLP', 1, 'Game consoles get cheaper.'], ['GRID', 1, 'Mining computers get cheaper.']]),
  W('power-high', false, 'Power prices hit a record high', [['GRID', -1, 'Coin mines use huge amounts of power.'], ['KITE', -1, 'Data centers use huge amounts of power.'], ['SOLR', 1, 'Solaris sells power at the higher price.'], ['ZOOM', -1, 'Electric trains pay more for power.']]),
  W('power-low', true, 'Power prices fall as new plants open', [['GRID', 1, 'Coin mines pay less for power.'], ['KITE', 1, 'Data centers pay less for power.'], ['SOLR', -1, 'Solaris earns less for its power.'], ['ZOOM', 1, 'Electric trains pay less for power.']]),
  W('tourists', true, 'Tourists flood Fin City for the summer festival', [['ZOOM', 1, 'Visitors ride the trains.'], ['BYTE', 1, 'Visitors eat out.'], ['FIZZ', 1, 'Festival crowds buy drinks.'], ['ORBT', 1, 'Visitors go shopping.']]),
  W('tourists-gone', false, 'Travel slows as the tourist season ends', [['ZOOM', -1, 'Fewer visitors ride the trains.'], ['BYTE', -1, 'Fewer visitors eat out.'], ['FIZZ', -1, 'Fewer crowds buy drinks.'], ['ORBT', -1, 'Fewer visitors go shopping.']]),
  W('flu-bad', false, 'Doctors expect a bad flu season this winter', [['HEAL', 1, 'Clinics will be busy.'], ['BYTE', -1, 'Sick people skip eating out.'], ['ZOOM', -1, 'Sick people stay off trains.'], ['LEAF', 1, 'People stock up on soup and medicine.']]),
  W('flu-mild', true, "Doctors say this year's flu season will be mild", [['HEAL', -1, 'Clinics will be quiet.'], ['BYTE', 1, 'Healthy people eat out more.'], ['ZOOM', 1, 'Healthy people ride trains.'], ['LEAF', -1, 'Fewer people stock up on medicine.']]),
  W('drought', false, 'Drought hurts farms across the country', [['LEAF', -1, 'Groceries cost more to stock.'], ['BYTE', -1, 'Beef and potatoes cost more.'], ['ROBO', 1, 'Farms buy robots that save water.'], ['FIZZ', -1, 'Sugar costs more.']]),
  W('harvest', true, 'Record harvest fills farm stores', [['LEAF', 1, 'Groceries get cheaper to stock.'], ['BYTE', 1, 'Food gets cheaper to make.'], ['FIZZ', 1, 'Sugar gets cheaper.'], ['ROBO', -1, 'Farms feel less need for new robots.']]),
  W('trade-deal', true, 'Trade deal cuts taxes on imported goods', [['WAVE', 1, 'More goods are shipped.'], ['ORBT', 1, 'Imported sneakers get cheaper.'], ['LEAF', 1, 'Imported food gets cheaper.'], ['ZOOM', 1, 'More goods to carry from the port.']]),
  W('tariffs', false, 'New tariffs slow trade between countries', [['WAVE', -1, 'Fewer goods are shipped.'], ['ORBT', -1, 'Imported sneakers cost more.'], ['LEAF', -1, 'Imported food costs more.'], ['ZOOM', -1, 'Fewer goods to carry from the port.']]),
  W('games-boom', true, 'Video game spending hits a record', [['PXLP', 1, 'Players buy more games.'], ['KITE', 1, 'Games need more cloud servers.'], ['QUIL', 1, 'Players spend Quillcoin in games.'], ['FIZZ', 1, 'Gamers drink a lot of soda.']]),
  W('screen-limits', false, 'Schools limit screen time for students', [['PXLP', -1, 'Kids play fewer games.'], ['QUIL', -1, 'Less Quillcoin is spent in games.'], ['KITE', -1, 'Games need fewer servers.'], ['ORBT', 1, 'Kids play outside in new sneakers.']]),
  W('cloud-move', true, 'Big companies move their computers to the cloud', [['KITE', 1, 'CloudKite gets new customers.'], ['SOLR', 1, 'Data centers buy lots of power.'], ['GRID', -1, 'There is less spare power for mining.']]),
  W('internet-out', false, 'Internet outage hits half of Fin City', [['KITE', -1, 'Cloud customers cannot reach their data.'], ['PXLP', -1, 'Nobody can play online.'], ['QUIL', -1, 'Coins cannot move while the internet is down.'], ['FCBK', -1, 'People cannot use the bank app.']]),
  W('jobs-strong', true, 'Jobs report shows hiring is strong', [['FCBK', 1, 'Workers with jobs pay back their loans.'], ['ORBT', 1, 'Workers with paychecks go shopping.'], ['BYTE', 1, 'Workers grab lunch out.'], ['ZOOM', 1, 'More people ride trains to work.']]),
  W('jobs-weak', false, 'Jobs report shows companies cutting workers', [['FCBK', -1, 'Some loans will not be paid back.'], ['ORBT', -1, 'People without paychecks shop less.'], ['BYTE', -1, 'People pack lunch to save money.'], ['ZOOM', -1, 'Fewer people ride trains to work.']]),
  W('smoke', false, 'Wildfire smoke keeps people indoors', [['PXLP', 1, 'People stuck inside play more games.'], ['ZOOM', -1, 'Fewer people travel.'], ['SOLR', -1, 'Smoke blocks the sun.'], ['HEAL', 1, 'Clinics treat sore throats.']]),
  W('sunny', true, 'Sunny weekend brings big crowds to the parks', [['FIZZ', 1, 'Park crowds buy cold drinks.'], ['BYTE', 1, 'Park crowds grab burgers.'], ['SOLR', 1, 'Sunny days make more solar power.'], ['PXLP', -1, 'People play outside, not on screens.']]),
  W('ev-boom', true, 'Electric car sales soar across the country', [['SOLR', 1, 'Electric cars charge on solar power.'], ['ZOOM', -1, 'Some riders drive instead of taking trains.'], ['GRID', -1, 'Car charging makes power pricier for mines.']]),
  W('factories-shut', false, 'Factories close early for a long holiday', [['WAVE', -1, 'Fewer goods are ready to ship.'], ['ZOOM', -1, 'Fewer goods to carry.'], ['SOLR', -1, 'Factories buy less power.'], ['ORBT', -1, 'New sneakers arrive late.']]),
  W('rail-budget', true, 'City budget pays for faster trains', [['ZOOM', 1, 'ZoomRail gets new tracks.'], ['SOLR', 1, 'The new trains run on solar power.'], ['FCBK', 1, 'The bank lends for the project.']]),
  W('rail-cut', false, 'City budget cut stops new train lines', [['ZOOM', -1, 'ZoomRail loses new tracks.'], ['SOLR', -1, 'Fewer trains need power.'], ['FCBK', -1, 'The bank loses a big loan.']]),
  W('coin-fan', true, 'Famous investor says coins are the future', [['LANT', 1, 'Fans rush to buy coins.'], ['QUIL', 1, 'Fans rush to buy coins.'], ['GRID', 1, 'Fans rush to buy coins.'], ['FCBK', -1, 'Savers move cash from the bank into coins.']]),
  W('coin-bubble', false, 'Famous investor calls coins a bubble', [['LANT', -1, 'Coin owners get nervous and sell.'], ['QUIL', -1, 'Coin owners get nervous and sell.'], ['GRID', -1, 'Coin owners get nervous and sell.'], ['FCBK', 1, 'Money moves back into the bank.']]),
  W('sports-final', true, 'Sports final draws a record crowd', [['FIZZ', 1, 'Fans buy drinks.'], ['BYTE', 1, 'Fans buy burgers.'], ['ORBT', 1, 'Fans buy team sneakers.'], ['ZOOM', 1, 'Fans ride trains to the stadium.']]),
  W('rainy', false, 'Rainy week keeps shoppers at home', [['ORBT', -1, 'Fewer people go shopping.'], ['BYTE', -1, 'Fewer people eat out.'], ['PXLP', 1, 'Kids stuck inside play more games.'], ['SOLR', -1, 'Clouds mean less solar power.']]),
  W('startups', true, 'Startup boom hits Fin City', [['KITE', 1, 'Startups rent cloud servers.'], ['FCBK', 1, 'Startups open bank accounts and borrow.'], ['ROBO', 1, 'Investors back robot startups.']]),
  W('layoffs', false, 'Big tech layoffs shake Fin City', [['KITE', -1, 'Tech companies spend less on cloud servers.'], ['FCBK', -1, 'Some loans will not be paid back.'], ['ORBT', -1, 'Laid-off workers shop less.'], ['PXLP', -1, 'Games can wait when money is tight.']]),
  W('space-weather', false, 'Space weather warning for power grids', [['SOLR', -1, 'Solar storms can damage power lines.'], ['GRID', -1, 'Mines may lose power.'], ['KITE', -1, 'Data centers may lose power.']]),
  W('battery', true, 'Scientists find a cheaper way to store power', [['SOLR', 1, 'Solar power can be saved for the night.'], ['GRID', 1, 'Mines can run on stored power.'], ['KITE', 1, 'Data centers can run on stored power.'], ['ZOOM', 1, 'Electric trains get cheaper to run.']]),
  W('virus', false, 'New virus spreads in big cities', [['HEAL', 1, 'Clinics are busy.'], ['ZOOM', -1, 'People avoid crowded trains.'], ['BYTE', -1, 'People avoid crowded restaurants.'], ['ORBT', -1, 'People avoid crowded stores.']]),
  W('virus-over', true, 'Health officials end the virus warning', [['HEAL', -1, 'Clinics get quieter.'], ['ZOOM', 1, 'People ride trains again.'], ['BYTE', 1, 'People eat out again.'], ['ORBT', 1, 'People shop again.']]),
  W('inflation-high', false, 'Prices rise faster than expected this month', [['FCBK', 1, 'Rates may go up, which helps banks.'], ['LANT', 1, 'Some people buy coins to beat rising prices.'], ['BYTE', -1, 'Food costs more to make.'], ['ORBT', -1, 'Shoppers have less to spend.']]),
  W('inflation-low', true, 'Prices rise slower than expected this month', [['FCBK', -1, 'Rates may come down, which hurts banks.'], ['ROBO', 1, 'Farms may borrow cheaply for robots.'], ['KITE', 1, 'Tech companies may borrow cheaply.'], ['BYTE', 1, 'Food costs stay low.']]),
  W('canal-open', true, 'Canal reopens after months of repairs', [['WAVE', 1, 'Ships take the short route again.'], ['ORBT', 1, 'Sneakers arrive sooner.'], ['ZOOM', -1, 'Cargo goes back to ships.'], ['LEAF', 1, 'Imported food arrives sooner.']]),
  W('canal-blocked', false, 'Canal blocked by a stuck cargo ship', [['WAVE', -1, 'Ships take the long way around.'], ['ORBT', -1, 'Sneakers arrive late.'], ['ZOOM', 1, 'Cargo moves to trains.'], ['LEAF', -1, 'Imported food arrives late.']]),
  W('savings-safe', true, 'Regulators raise protection for bank savings', [['FCBK', 1, 'Savers trust banks more.'], ['LANT', -1, 'Savers pick the bank over coins.'], ['QUIL', -1, 'Savers pick the bank over coins.']]),
  W('exchange-fall', false, 'Coin exchange collapses overnight', [['LANT', -1, 'Coin owners panic and sell.'], ['QUIL', -1, 'Coin owners panic and sell.'], ['GRID', -1, 'Coin owners panic and sell.'], ['FCBK', -1, 'The bank lent money to the exchange.']]),
  W('console', true, 'New game console launches worldwide', [['PXLP', 1, 'New consoles need new games.'], ['KITE', 1, 'Online games need more servers.'], ['QUIL', 1, 'Players spend Quillcoin in new games.'], ['FIZZ', 1, 'Gamers drink a lot of soda.']]),
  W('console-price', false, 'Game console makers raise their prices', [['PXLP', -1, 'Fewer people buy consoles and games.'], ['QUIL', -1, 'Fewer players spend Quillcoin.'], ['KITE', -1, 'Games need fewer servers.']]),
  W('farm-workers', false, 'Farm worker shortage leaves crops unpicked', [['LEAF', -1, 'Groceries cost more to stock.'], ['BYTE', -1, 'Food costs more to make.'], ['ROBO', 1, 'Farms need robots to pick crops.']]),
  W('school-start', true, 'School year starts with record enrollment', [['ORBT', 1, 'Back to school sneakers sell fast.'], ['ZOOM', 1, 'Students ride trains to school.'], ['BYTE', 1, 'Students grab lunch out.'], ['PXLP', -1, 'Homework leaves less time for games.']]),
  W('port-deal', true, 'Port workers agree to a new deal', [['WAVE', 1, 'Ships unload on time.'], ['ORBT', 1, 'Sneakers reach stores on time.'], ['LEAF', 1, 'Imported food arrives fresh.'], ['ZOOM', -1, 'Cargo goes back to ships.']]),
  W('port-strike', false, 'Port workers walk out on strike', [['WAVE', -1, 'Ships cannot unload.'], ['ORBT', -1, 'Sneakers are stuck at the port.'], ['LEAF', -1, 'Imported food is stuck at the port.'], ['ZOOM', 1, 'Cargo moves to trains.']]),
  W('world-games', true, 'Fin City wins the bid to host the world games', [['ZOOM', 1, 'Visitors will ride the trains.'], ['BYTE', 1, 'Visitors will eat out.'], ['FIZZ', 1, 'Crowds will buy drinks.'], ['ORBT', 1, 'Fans will buy team gear.']]),
  W('growth', true, 'Fin City economy grows faster than expected', [['FCBK', 1, 'Businesses borrow more to grow.'], ['ORBT', 1, 'Shoppers spend more.'], ['BYTE', 1, 'People eat out more.'], ['KITE', 1, 'Businesses buy more cloud servers.']]),
  W('shrink', false, 'Fin City economy shrinks for the first time in years', [['FCBK', -1, 'Some loans will not be paid back.'], ['ORBT', -1, 'Shoppers spend less.'], ['BYTE', -1, 'People eat out less.'], ['KITE', -1, 'Businesses cut cloud spending.']]),
  W('quake', false, 'Earthquake shakes data centers on the coast', [['KITE', -1, 'Some CloudKite servers go offline.'], ['PXLP', -1, 'Online games slow down.'], ['GRID', -1, 'Some mines go offline.']]),
];

export const ALL_TEMPLATE_IDS = [...ASSET_TEMPLATES.map((t) => t.id), ...WORLD_TEMPLATES.map((t) => t.id)];

/** Fill a template's blanks. */
export function fill(text: string, blanks: { product?: string; city?: string; n?: number | string }): string {
  return text
    .replace('{product}', blanks.product ?? '')
    .replace('{city}', blanks.city ?? '')
    .replace('{n}', String(blanks.n ?? ''))
    .replace(/\s+/g, ' ')
    .trim();
}

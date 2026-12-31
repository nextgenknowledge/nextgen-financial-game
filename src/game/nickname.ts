/**
 * The nickname rules shared by the game's leaderboard and the trading competition's server
 * (functions/_lib/compete), so this file imports nothing.
 */

/*
 * Words a nickname may not contain. Checked after folding look-alike characters (0→o, 1→i,
 * 3→e, 4→a, 5→s, 7→t, @→a, $→s) and dropping spaces, dots and underscores, so "b a d" and
 * "b4d" are caught too. The Google Sheet script runs the same check.
 */
const BLOCKED = [
  'fuck', 'shit', 'bitch', 'cunt', 'dick', 'cock', 'pussy', 'asshole', 'bastard', 'slut', 'whore', 'piss',
  'penis', 'vagina', 'boob', 'tits', 'porn', 'sex', 'nude', 'naked', 'rape', 'nazi', 'hitler', 'kkk',
  'nigg', 'fag', 'retard', 'kys', 'killyourself', 'wank', 'twat', 'prick', 'dildo',
];

/** Everyday words that happen to contain a blocked one (peacock, grape, Sussex, LuckyStar...). */
const ALLOWED = [
  'lucky', 'jacky', 'ricky', 'rocky', 'nicky', 'micky', 'mickey', 'vicky', 'becky', 'sky', 'kyson',
  'peacock', 'hancock', 'cockatoo', 'cockpit', 'shuttlecock', 'woodcock', 'babcock',
  'grape', 'drape', 'scrape', 'skyscraper', 'trapeze', 'parapet',
  'sussex', 'essex', 'sextant', 'sextet', 'dickens', 'scunthorpe', 'shitake', 'shiitake', 'prickly',
].sort((a, b) => b.length - a.length); // longest first, so sky can't split skyscraper

function fold(s: string) {
  return s
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/1|!|\|/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4|@/g, 'a')
    .replace(/5|\$/g, 's')
    .replace(/7/g, 't')
    .replace(/[^a-z]/g, '');
}

/** Why a nickname can't go on the leaderboard, or null if it's fine. */
export function nicknameProblem(nickname: string): string | null {
  const n = nickname.trim();
  if (n.length < 2) return 'Nicknames need at least 2 characters.';
  if (n.length > 16) return 'Nicknames can be at most 16 characters.';
  if (!/^[A-Za-z0-9 _.-]+$/.test(n)) return 'Use letters, numbers, spaces, dots, dashes or underscores.';
  // Allowed words become a gap, so nothing on either side can join across them into a blocked word
  const f = ALLOWED.reduce((x, a) => x.split(a).join('_'), fold(n));
  if (BLOCKED.some((w) => f.includes(w))) return 'Please pick a kinder nickname.';
  return null;
}

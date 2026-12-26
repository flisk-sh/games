// What the ad exchange (flisk-sh/ads) wants shown in the list of games, asked for all visitors together. Each Cloudflare location
// keeps the answer for an hour, so a visit costs the exchange nothing. Partners appear by themselves within that hour or two.
const PLACE = 'https://ads.flisk.si/api/place/games-list';
const KEY = 'https://games.flisk.si/_cache/ad';
const WAIT = 1000;
// Ads does not list these kinds, so asking for them only splits the cache.
const SKIPPED = new Set(['kind:shooter', 'kind:survivor', 'kind:fighting', 'kind:brawler', 'kind:destruction']);
const KEEP = 3600, KEEP_NOTHING = 600; // a broken answer is kept too, so that visitors do not wait again and again

const PLAY = new Set(['play:friends', 'play:daily', 'play:body']);

/** The topic of the page, only from a short fixed list: `kind:<a kind in kinds.json>` or a play word. '' for anything else,
 * so a made-up value never becomes a new address that no cache holds. Never anything about the visitor. */
export function topicOf(value, kinds = new Set()) {
  const topic = String(value ?? '');
  if (SKIPPED.has(topic)) return '';
  return PLAY.has(topic) || (topic.startsWith('kind:') && kinds.has(topic.slice(5))) ? topic : '';
}

/** { cards, own } as the exchange sent it, or null. The page checks each card before it shows one (public/ad.js). */
export async function placeAnswer({ about = '', kinds, fetch = globalThis.fetch, cache = globalThis.caches?.default } = {}) {
  const topic = topicOf(about, kinds);
  const key = topic ? `${KEY}?about=${encodeURIComponent(topic)}` : KEY; // one cached answer per topic, the same for everyone
  try {
    const hit = await cache?.match(key);
    if (hit) return await hit.json();
  } catch { /* ask again */ }
  let answer = null;
  try {
    const res = await fetch(topic ? `${PLACE}?about=${encodeURIComponent(topic)}` : PLACE, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(WAIT) });
    if (res.ok) { const { cards, own } = await res.json(); answer = { cards, own }; }
  } catch { /* no card */ }
  try {
    await cache?.put(key, Response.json(answer, { headers: { 'cache-control': `public, max-age=${answer ? KEEP : KEEP_NOTHING}` } }));
  } catch { /* the next visitor asks */ }
  return answer;
}

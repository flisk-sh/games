// What the ad exchange (flisk-sh/ads) wants shown in the list of games, asked for all visitors together. Each Cloudflare location
// keeps the answer for an hour, so a visit costs the exchange nothing. Partners appear by themselves within that hour or two.
const PLACE = 'https://ads.flisk.si/api/place/games-list';
const KEY = 'https://games.flisk.si/_cache/ad';
const WAIT = 1000;
const KEEP = 3600, KEEP_NOTHING = 600; // a broken answer is kept too, so that visitors do not wait again and again

/** { cards, own } as the exchange sent it, or null. The page checks each card before it shows one (public/ad.js). */
export async function placeAnswer({ fetch = globalThis.fetch, cache = globalThis.caches?.default } = {}) {
  try {
    const hit = await cache?.match(KEY);
    if (hit) return await hit.json();
  } catch { /* ask again */ }
  let answer = null;
  try {
    const res = await fetch(PLACE, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(WAIT) });
    if (res.ok) { const { cards, own } = await res.json(); answer = { cards, own }; }
  } catch { /* no card */ }
  try {
    await cache?.put(KEY, Response.json(answer, { headers: { 'cache-control': `public, max-age=${answer ? KEEP : KEEP_NOTHING}` } }));
  } catch { /* the next visitor asks */ }
  return answer;
}

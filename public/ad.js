// One card from the ad exchange (flisk-sh/ads) in the list of games. The answer is the same for every visitor and comes with /api/me,
// so it costs no request of its own (src/ads.js). When it is missing or not what we expect, there is no card.
export const AFTER = 8; // games before the card

export const https = (u) => { try { return new URL(u).protocol === 'https:'; } catch { return false; } };
const usable = (c) => Boolean(c) && ['title', 'text', 'by', 'label'].every((k) => typeof c[k] === 'string') && https(c.link) && https(c.image);

/** A partner's card, each with the same chance. Our own when there is no partner. */
export function pickAd(answer, random = Math.random) {
  const cards = Array.isArray(answer?.cards) ? answer.cards.filter(usable) : [];
  return cards[Math.floor(random() * cards.length)] ?? (usable(answer?.own) ? answer.own : null);
}

export const LEAST = 3; // a list of a kind with fewer games gets no card

/** The keywords that fit a list of games: "racing" for Racing, and every kind inside it for Driving and flying. */
export const topicsOfList = (kinds, category, part = '') => (part ? [part] : Object.keys(kinds[category]?.kinds ?? {})).map((k) => `kind:${k}`);

/** For the list of a kind: a partner whose keyword fits it, each of those with the same chance, else no card. Never ours.
 * The answer is here already, so nobody is told which list a visitor opened (flisk-sh/ads docs/adr/0008). */
export function pickFor(answer, topics, random = Math.random) {
  const cards = (Array.isArray(answer?.cards) ? answer.cards : []).filter((c) => usable(c) && Array.isArray(c.topics) && c.topics.some((t) => topics.includes(t)));
  return cards[Math.floor(random() * cards.length)] ?? null;
}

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

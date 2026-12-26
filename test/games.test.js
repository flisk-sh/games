import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { handle, safePath } from '../src/index.js';
import { pickAd } from '../public/ad.js';
import { canonicalOf } from '../public/address.js';
import { placeAnswer } from '../src/ads.js';

const catalog = JSON.parse(readFileSync(new URL('../public/catalog.json', import.meta.url)));

describe('catalog.json', () => {
  test('every entry is complete and https; a thumbnail is in the repo, on the game\'s own site, or none', () => {
    expect(catalog.length).toBeGreaterThan(0);
    for (const g of catalog) {
      for (const key of ['id', 'title', 'author', 'url', 'category', 'description', 'added']) expect(typeof g[key] === 'string' && g[key].length > 0).toBe(true);
      expect(g.id).toMatch(/^[a-z0-9-]+$/);
      expect(g.added).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(typeof g.embed).toBe('boolean');
      const url = new URL(g.url);
      expect(url.protocol).toBe('https:');
      // A framed page on our own origin would escape the iframe sandbox.
      expect(url.hostname).not.toBe('games.flisk.si');
      if (g.thumb?.startsWith('/')) {
        expect(g.thumb).toMatch(/^\/thumbs\/[a-z0-9-]+\.(png|jpg|webp)$/);
        expect(existsSync(new URL(`../public${g.thumb}`, import.meta.url))).toBe(true);
      } else if (g.thumb !== undefined) {
        expect(new URL(g.thumb).protocol).toBe('https:');
      }
      if (g.post !== undefined) expect(g.post).toMatch(/^https:\/\/x\.com\/[^/]+\/status\/\d+$/);
    }
    expect(new Set(catalog.map((g) => g.id)).size).toBe(catalog.length);
  });
});

describe('labels (docs/adr/0001)', () => {
  const { kinds, about, play } = JSON.parse(readFileSync(new URL('../public/kinds.json', import.meta.url)));

  test('every game says what kind of game it is, with labels from public/kinds.json', () => {
    for (const g of catalog) {
      const [top, sub, ...more] = String(g.kind).split('/');
      if (!kinds[top]?.kinds[sub] || more.length) throw new Error(`${g.id}: "kind" is "${g.kind}". Take one from public/kinds.json, like "puzzle/merge". None fits? Add it there in the same pull request.`);
      expect([g.id, g.category]).toEqual([g.id, kinds[top].label]);
      for (const [field, words] of Object.entries({ about, play })) {
        if (g[field] === undefined) continue;
        expect([g.id, g[field].length > 0 && g[field].length <= 3 && new Set(g[field]).size === g[field].length]).toEqual([g.id, true]);
        for (const w of g[field]) if (!Object.hasOwn(words, w)) throw new Error(`${g.id}: "${w}" is not a "${field}" word in public/kinds.json.`);
      }
    }
  });

  test('a kind is never the name of a model or a word that says nothing', () => {
    const labels = Object.values(kinds).flatMap((k) => [k.label, ...Object.values(k.kinds)]);
    for (const l of labels) expect(l).not.toMatch(/gpt|claude|gemini|opus|^gaming$|^entertainment$|^games?$/i);
  });

  test('every label has a game, so no filter is empty', () => {
    const used = new Set(catalog.flatMap((g) => [g.kind, ...(g.about ?? []), ...(g.play ?? [])]));
    for (const [top, k] of Object.entries(kinds)) for (const sub of Object.keys(k.kinds)) expect([`${top}/${sub}`, used.has(`${top}/${sub}`)]).toEqual([`${top}/${sub}`, true]);
    for (const w of [...Object.keys(about), ...Object.keys(play)]) expect([w, used.has(w)]).toEqual([w, true]);
  });
});

describe('analytics', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const headers = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
  const head = html.slice(0, html.indexOf('</head>'));

  test('the Flisk snippet is in the <head> of the served page', () => {
    expect(head).toContain('<script defer data-domain="games.flisk.si" src="https://flisk.sh/a.js"></script>');
  });

  test('the CSP allows the analytics script and its beacon endpoint', () => {
    const csp = headers.split('\n').find((l) => l.trim().startsWith('content-security-policy:'));
    expect(csp).toContain("script-src 'self' https://flisk.sh");
    expect(csp).toContain("connect-src 'self' https://analytics.flisk.si");
  });

  test('the CSP lets the analytics dashboard frame the site', () => {
    const csp = headers.split('\n').find((l) => l.trim().startsWith('content-security-policy:'));
    expect(csp).toContain("frame-ancestors 'self' https://analytics.flisk.si");
    expect(csp).not.toContain("frame-ancestors 'none'");
  });
});

const b64u = (bytes) => Buffer.from(bytes).toString('base64url');
const pair = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
async function token(claims) {
  const now = Math.floor(Date.now() / 1000);
  const payload = b64u(JSON.stringify({ login: 'octocat', id: 1, aud: 'https://games.flisk.si', iat: now, exp: now + 60, ...claims }));
  return `${payload}.${b64u(await crypto.subtle.sign('Ed25519', pair.privateKey, new TextEncoder().encode(payload)))}`;
}
const kv = new Map();
const env = {
  ASSETS: { fetch: async () => new Response(readFileSync(new URL('../public/kinds.json', import.meta.url))) },
  PUBLIC_ORIGIN: 'https://games.flisk.si',
  LOGIN_ORIGIN: 'https://login.flisk.si',
  LOGIN_PUBLIC_KEY: b64u(await crypto.subtle.exportKey('raw', pair.publicKey)),
  SESSIONS: {
    put: async (k, v) => void kv.set(k, v),
    get: async (k) => (kv.has(k) ? JSON.parse(kv.get(k)) : null),
    delete: async (k) => void kv.delete(k),
  },
};
const offline = async () => { throw new Error('no test may ask a live site'); };
const call = (path, init) => handle(new Request(`https://games.flisk.si${path}`, init), env, { fetch: offline });
const cookiePair = (res, name) => res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`)).split(';')[0];

async function start(next = '/saved') {
  const res = await call(`/auth/start?next=${encodeURIComponent(next)}`);
  const back = new URL(new URL(res.headers.get('location')).searchParams.get('return'));
  return { state: back.searchParams.get('s'), cookie: cookiePair(res, '__Host-games_state') };
}
const done = (state, tok, cookie) => call(`/auth/done?s=${state}&flisk_token=${tok}`, { headers: { cookie } });

describe('sign-in', () => {
  test('signs in, shows the user, and signing out ends the session', async () => {
    const s = await start();
    const res = await done(s.state, await token(), s.cookie);
    expect(res.headers.get('location')).toBe('/saved');
    const cookie = cookiePair(res, '__Host-games_session');
    expect((await (await call('/api/me', { headers: { cookie } })).json()).user).toEqual({ login: 'octocat' });
    await call('/auth/out', { method: 'POST', headers: { cookie, origin: 'https://games.flisk.si' } });
    expect((await (await call('/api/me', { headers: { cookie } })).json()).user).toBeNull();
  });
  test('refuses a token for another site, an expired one, and a wrong state', async () => {
    const s = await start();
    for (const [state, tok] of [[s.state, await token({ aud: 'https://grow.flisk.si' })], [s.state, await token({ exp: 1 })], ['other', await token()]]) {
      expect((await done(state, tok, s.cookie)).headers.get('location')).toBe('/?signin=failed');
    }
  });
  test('refuses a callback with no state cookie', async () => {
    expect((await done('x', await token(), '')).headers.get('location')).toBe('/?signin=failed');
  });
  test('sign-out needs this site as origin', async () => {
    expect((await call('/auth/out', { method: 'POST', headers: { origin: 'https://evil.example' } })).status).toBe(403);
  });
  test('next stays on this site', () => {
    for (const bad of ['//evil.example', 'https://evil.example', '/\\evil.example', null]) expect(safePath(bad)).toBe('/');
    expect(safePath('/play/koi-pond')).toBe('/play/koi-pond');
  });
});

describe('app.js', () => {
  // The other tests read app.js as text, so a syntax error in it would pass them and leave every page empty.
  test('parses', () => {
    const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
    expect(() => new Bun.Transpiler({ loader: 'js' }).transformSync(app)).not.toThrow();
  });
});

describe('player', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  test('a game that plays here never links out to its site; only one that blocks framing does', () => {
    expect(app.match(/href: game\.url/g)).toHaveLength(1);
    expect(app).toContain("if (!game.embed) {\n    return el('a', { class: 'frame poster', href: game.url");
  });
  test('the game loads at once, with a fullscreen button on the game and a fallback that fills the window', () => {
    expect(app).toContain("loading: 'eager'");
    expect(app).toContain("class: 'fs'");
    expect(app).toContain("stage.classList.add('max')");
  });
});

describe('the report link and the privacy notice', () => {
  const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');

  test('every game page links to a report form that is in the repo', () => {
    expect(read('app.js')).toContain('template=report-game.yml');
    expect(existsSync(new URL('../.github/ISSUE_TEMPLATE/report-game.yml', import.meta.url))).toBe(true);
  });

  test('the privacy notice is the shared one on flisk.si, and the old address goes there', () => {
    expect(read('index.html')).toContain('<a href="https://flisk.si/privacy/">');
    expect(read('_redirects')).toContain('/privacy https://flisk.si/privacy/ 301');
  });
});

describe('Flisk Sans', () => {
  const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');
  const csp = read('_headers').split('\n').find((l) => l.trim().startsWith('content-security-policy:'));
  const directive = (name) => csp.split(';').map((d) => d.trim()).find((d) => d.startsWith(`${name} `));

  // One HTML file serves every page kind: home, a game, feed, saved, how and the unknown-path fallback (single-page app).
  test('the one HTML shell loads the stylesheet before the site stylesheet', () => {
    const html = read('index.html');
    const link = '<link rel="stylesheet" href="https://flisk.si/assets/fonts/flisk-sans.css?v=1">';
    expect(html).toContain(link);
    expect(html.indexOf(link)).toBeLessThan(html.indexOf('<link rel="stylesheet" href="/style.css">'));
  });

  test('the CSP allows the stylesheet from flisk.si and the font files from GitHub, and no other font host', () => {
    expect(directive('style-src')).toContain('https://flisk.si');
    expect(directive('font-src')).toBe('font-src https://raw.githubusercontent.com');
    expect(csp).not.toMatch(/googleapis|gstatic/);
  });

  test('the text font is Flisk Sans, headings are 450, and Inter is gone', () => {
    const css = read('style.css');
    expect(css).toMatch(/body \{[^}]*font:400 15px\/1\.5 "Flisk Sans",system-ui/);
    expect(css).toMatch(/h1, h2, h3 \{ font-weight:450; letter-spacing:-\.016em \}/);
    expect(css).not.toContain('Inter');
  });

});

describe('the card from the ad exchange', () => {
  const partner = (n) => ({ id: n, title: `Site ${n}`, text: 'A line', link: `https://${n}.example/`, image: 'https://ads.flisk.si/i/1', by: `${n}.example`, label: 'Partner', report: 'https://ads.flisk.si/report?card=1' });
  const own = { ...partner('own'), label: 'From Flisk' };
  const answers = (body, init) => async () => Response.json(body, init);

  test('every partner has the same chance, and ours shows when there is none', () => {
    const cards = ['a', 'b', 'c'].map(partner);
    expect([0, 0.4, 0.99].map((r) => pickAd({ cards, own }, () => r).id)).toEqual(['a', 'b', 'c']);
    expect(pickAd({ cards: [], own }).label).toBe('From Flisk');
  });
  test('a link or a picture that is not https is never shown', () => {
    expect(pickAd({ cards: [{ ...partner('a'), link: 'javascript:alert(1)' }, { ...partner('b'), image: 'http://b.example/x.png' }], own }).id).toBe('own');
    expect(pickAd({ cards: [null, {}], own: null })).toBeNull();
  });
  // Cloudflare's cache in one location, on a pretend clock.
  const location = () => {
    const kept = new Map(), clock = { t: 0 };
    return { clock, match: async (k) => { const e = kept.get(k); return e && clock.t < e.until ? new Response(e.body) : undefined; },
      put: async (k, r) => { kept.set(k, { body: await r.text(), until: clock.t + Number(/max-age=(\d+)/.exec(r.headers.get('cache-control'))[1]) }); } };
  };
  test('no card when ads.flisk.si is down or answers something else', async () => {
    for (const fetch of [async () => { throw new Error('down'); }, answers({}, { status: 500 }), async () => new Response('<html>'), answers({})]) {
      expect(pickAd(await placeAnswer({ fetch, cache: undefined }))).toBeNull();
    }
  });
  test('a hundred visits ask the exchange once, and a new partner shows by itself within the hour', async () => {
    const cache = location();
    let cards = [], asked = 0;
    const fetch = async (url, init) => { asked++; expect(init.signal).toBeInstanceOf(AbortSignal); return Response.json({ place: 'games-list', cards, own }); };
    const visit = async () => (await handle(new Request('https://games.flisk.si/api/me'), env, { fetch, cache })).json();
    for (let i = 0; i < 100; i++) expect(pickAd((await visit()).ad).id).toBe('own');
    expect(asked).toBe(1);
    cards = [partner('a')];
    cache.clock.t = 3601;
    expect(pickAd((await visit()).ad).id).toBe('a');
    expect(asked).toBe(2);
  });
  test('a broken answer is not asked for again for ten minutes, and sign-in works without the exchange', async () => {
    const cache = location();
    let asked = 0;
    const fetch = async () => { asked++; throw new Error('down'); };
    const visit = async () => (await handle(new Request('https://games.flisk.si/api/me'), env, { fetch, cache })).json();
    expect(await visit()).toEqual({ user: null, ad: null });
    await visit();
    expect(asked).toBe(1);
  });
  test('the browser itself never asks the exchange', () => {
    const csp = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
    expect(csp.match(/connect-src[^;]*/)[0]).not.toContain('ads.flisk.si');
    expect(readFileSync(new URL('../public/ad.js', import.meta.url), 'utf8')).not.toContain('fetch(');
  });
  test('it is marked as sponsored and is only on the home list', () => {
    const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
    expect(app).toContain("rel: 'sponsored noopener'");
    expect(app.match(/adCard\(ad\)/g)).toHaveLength(1);
  });
});

test('every game page by somebody else invites its author to the ad exchange', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  expect(app).toContain("if (host(game.url).endsWith('.flisk.si')) return null;");
  expect(app).toContain("href: 'https://ads.flisk.si/', target: '_blank', rel: 'noopener' }, 'Get your game shown'");
});

// A path with no file answers with the home page (single-page application), so these two need a real file (#61).
test('llms.txt and robots.txt are text, not the home page', () => {
  const read = (name) => readFileSync(new URL(`../public/${name}`, import.meta.url), 'utf8');
  expect(read('llms.txt')).toStartWith('# Flisk Games\n');
  expect(read('llms.txt')).toContain('https://games.flisk.si/catalog.json');
  expect(read('robots.txt')).toStartWith('User-agent: *');
});

test('each page names its own address for search engines, and never the home page\'s', () => {
  expect(canonicalOf('/', null)).toBe('https://games.flisk.si/');
  expect(canonicalOf('/how', null)).toBe('https://games.flisk.si/how');
  expect(canonicalOf('/play/koi/', { id: 'koi' })).toBe('https://games.flisk.si/play/koi');
  for (const path of ['/saved', '/feed', '/play/unknown', '/nope']) expect(canonicalOf(path, null)).toBe('');
  // The same HTML goes out for every path, so nothing in it may name one page.
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  expect(html).not.toMatch(/og:url|rel="canonical"/);
});

describe('the topic of the game on screen', () => {
  test('topicOf passes only a short fixed list', async () => {
    const { topicOf } = await import('../src/ads.js');
    const kinds = new Set(['racing', 'shooter']);
    expect(['kind:racing', 'play:friends'].map((t) => topicOf(t, kinds))).toEqual(['kind:racing', 'play:friends']);
    for (const bad of ['kind:shooter', 'kind:made-up', 'about:space', 'play:x', 'kind:', null, undefined, 'kind:racing&x=1']) expect(topicOf(bad, kinds)).toBe('');
    expect(topicOf('kind:racing')).toBe('');
  });
  test('/api/me?about= makes the same single request, with the topic, once an hour per topic', async () => {
    const urls = [], store = new Map();
    const cache = { match: async (k) => store.get(k)?.clone(), put: async (k, r) => { store.set(k, r); } };
    const fetch = async (url) => { urls.push(String(url)); return Response.json({ cards: [], own: null }); };
    const visit = (q) => handle(new Request(`https://games.flisk.si/api/me${q}`), env, { fetch, cache });
    await visit('?about=kind:racing'); await visit('?about=kind:racing'); await visit('?about=kind:shooter'); await visit('?about=kind:made-up'); await visit('');
    expect(urls).toEqual(['https://ads.flisk.si/api/place/games-list?about=kind%3Aracing', 'https://ads.flisk.si/api/place/games-list']);
  });
});

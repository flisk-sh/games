const $ = (sel) => document.querySelector(sel);
const view = $('#view');

// All catalog text goes in as text nodes, never HTML.
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (value !== null && value !== undefined && value !== false) node.setAttribute(key, value);
  }
  node.append(...children.filter(Boolean));
  return node;
}

const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} },
};

let games = [];
let user = null;
let category = 'All';

const savedKey = () => `saved:${user?.login || ''}`;
const isSaved = (id) => store.get(savedKey(), []).includes(id);
function toggleSaved(id) {
  const list = store.get(savedKey(), []);
  store.set(savedKey(), list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
}

function toast(text) {
  $('#toast').textContent = text;
  $('#toast').classList.add('on');
  setTimeout(() => $('#toast').classList.remove('on'), 2200);
}

const host = (url) => new URL(url).hostname;

// A thumb is a file in /thumbs/ or the game's own share picture on its site, loaded from there and
// never copied. A game with neither gets a tile with its title.
function thumb(game, props = {}) {
  if (!game.thumb) return el('div', { class: 'thumb blank', ...props }, el('span', {}, game.title));
  return el('img', { class: 'thumb', src: game.thumb, alt: '', referrerpolicy: 'no-referrer', ...props });
}

function card(game) {
  return el('a', { class: 'card', href: `/play/${game.id}`, 'data-nav': '', onpointerenter: () => warm(game), ontouchstart: () => warm(game) },
    thumb(game, { loading: 'lazy' }),
    el('div', { class: 'meta' },
      el('span', { class: 'avatar' }, game.author.replace(/^@/, '')[0]),
      el('div', {},
        el('h3', {}, game.title),
        el('p', {}, game.author),
        el('p', {}, `${game.category} · ${host(game.url)}`))));
}

const empty = (title, text) => el('div', { class: 'empty' }, el('h2', {}, title), el('p', {}, text));

function grid(list, emptyTitle, emptyText) {
  return list.length ? el('div', { class: 'grid' }, ...list.map(card)) : empty(emptyTitle, emptyText);
}

function matches(game) {
  const q = $('#search').value.trim().toLowerCase();
  return !q || `${game.title} ${game.author} ${game.category} ${game.description}`.toLowerCase().includes(q);
}

function home() {
  const chips = ['All', 'New', ...new Set(games.map((g) => g.category))];
  let list = games.filter(matches);
  if (category === 'New') list = [...list].sort((a, b) => b.added.localeCompare(a.added));
  else if (category !== 'All') list = list.filter((g) => g.category === category);
  return [
    el('nav', { class: 'chips', 'aria-label': 'Categories' }, ...chips.map((name) =>
      el('button', { type: 'button', class: 'chip', 'aria-pressed': String(name === category), onclick: () => { category = name; render(); } }, name))),
    grid(list, 'No games found', 'Try another search or category.'),
  ];
}

// Icons are our own fixed SVG strings, never catalog text.
const ICONS = {
  full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  exit: '<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>',
  share: '<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
  save: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  saved: '<path d="M6 3h12v18l-6-4-6 4z" fill="currentColor"/>',
  post: '<path d="M4 4l16 16M20 4L4 20"/>',
  play: '<path d="M7 4l13 8-13 8z" fill="currentColor"/>',
  out: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
};
function icon(name) {
  const span = document.createElement('span');
  span.className = 'ico';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return span;
}

// Fullscreen for the stage (the game and its exit button). Where the browser has no Fullscreen API
// for it (iPhone), the stage fills the window instead.
const isFull = (stage) => document.fullscreenElement === stage || stage.classList.contains('max');
function setFull(stage, on) {
  if (on === isFull(stage)) return;
  if (on && stage.requestFullscreen) {
    // Fill the window if the browser refuses, or does not answer within half a second.
    const fallback = () => { if (document.fullscreenElement !== stage) stage.classList.add('max'); };
    stage.requestFullscreen().catch(fallback);
    setTimeout(fallback, 500);
  }
  else if (on) stage.classList.add('max');
  else if (document.fullscreenElement === stage) document.exitFullscreen().catch(() => {});
  else stage.classList.remove('max');
}

// A game that allows framing plays here, and starts loading as soon as the page opens. One whose
// site does not allow it opens on that site.
function player(game) {
  if (!game.embed) {
    return el('a', { class: 'frame poster', href: game.url, target: '_blank', rel: 'noopener' },
      game.thumb ? el('img', { src: game.thumb, alt: '', referrerpolicy: 'no-referrer' }) : el('span', { class: 'poster-title' }, game.title),
      el('span', { class: 'pill play' }, icon('out'), `Play on ${host(game.url)}`));
  }
  const cover = el('div', { class: 'cover' },
    game.thumb ? el('img', { src: game.thumb, alt: '', referrerpolicy: 'no-referrer' }) : el('span', { class: 'poster-title' }, game.title),
    el('span', { class: 'loading' }, el('span', { class: 'spinner' }), 'Loading game'));
  const frame = el('iframe', { class: 'game', src: game.url, title: game.title, loading: 'eager', allow: 'fullscreen; gamepad; autoplay; pointer-lock', allowfullscreen: '', sandbox: 'allow-scripts allow-same-origin allow-pointer-lock allow-popups allow-popups-to-escape-sandbox allow-forms' });
  frame.addEventListener('load', () => cover.classList.add('gone'));
  const stage = el('div', { class: 'frame stage' }, frame, cover);
  const corner = el('button', { type: 'button', class: 'fs', 'aria-label': 'Fullscreen', title: 'Fullscreen (F)', onclick: () => setFull(stage, !isFull(stage)) }, icon('full'));
  stage.append(corner);
  const sync = () => {
    const on = isFull(stage);
    corner.replaceChildren(icon(on ? 'exit' : 'full'));
    corner.setAttribute('aria-label', on ? 'Exit fullscreen' : 'Fullscreen');
    document.body.classList.toggle('playing-max', stage.classList.contains('max'));
  };
  document.addEventListener('fullscreenchange', sync);
  new MutationObserver(sync).observe(stage, { attributes: true, attributeFilter: ['class'] });
  stage.full = (on) => setFull(stage, on);
  stage.isFull = () => isFull(stage);
  return stage;
}

// F toggles fullscreen, Escape leaves the window-filling mode (the browser handles real fullscreen).
document.addEventListener('keydown', (e) => {
  const stage = document.querySelector('.stage');
  if (!stage || e.target.closest?.('input, textarea, select')) return;
  if (e.key === 'f' || e.key === 'F') stage.full(!stage.isFull());
  else if (e.key === 'Escape' && stage.classList.contains('max')) stage.full(false);
});

// Warm up the connection to a game's site when a card is about to be opened.
const warmed = new Set();
function warm(game) {
  const origin = new URL(game.url).origin;
  if (warmed.has(origin)) return;
  warmed.add(origin);
  document.head.append(el('link', { rel: 'preconnect', href: origin }));
}

async function share(game) {
  const link = `${location.origin}/play/${game.id}`;
  try {
    if (navigator.share) await navigator.share({ title: game.title, url: link });
    else { await navigator.clipboard.writeText(link); toast('Link copied'); }
  } catch {}
}

function play(game) {
  const frame = player(game);
  const saveLabel = () => [icon(isSaved(game.id) ? 'saved' : 'save'), isSaved(game.id) ? 'Saved' : 'Save'];
  const save = el('button', { type: 'button', class: 'pill', onclick: () => { toggleSaved(game.id); save.replaceChildren(...saveLabel()); } }, ...saveLabel());
  const others = games.filter((g) => g.id !== game.id);
  return [el('div', { class: 'watch' },
    el('section', {},
      frame,
      el('h1', {}, game.title),
      el('div', { class: 'actions' },
        el('span', { class: 'avatar' }, game.author.replace(/^@/, '')[0]),
        el('strong', {}, game.author),
        el('span', { class: 'spacer' }),
        game.embed && el('button', { type: 'button', class: 'pill accent', onclick: () => frame.full(true) }, icon('full'), 'Fullscreen'),
        game.post && el('a', { class: 'pill', href: game.post, target: '_blank', rel: 'noopener', title: 'The author\'s post on X' }, icon('post'), 'Author'),
        el('button', { type: 'button', class: 'pill', onclick: () => share(game) }, icon('share'), 'Share'),
        save,
        el('a', { class: 'pill', href: `https://github.com/flisk-sh/games/issues/new?template=report-game.yml&title=${encodeURIComponent(`Report: ${game.id}`)}&game=${encodeURIComponent(`${location.origin}/play/${game.id}`)}`, target: '_blank', rel: 'noopener', title: 'Tell us this game is illegal, copied, shows personal data or is not safe for children' }, 'Report this game')),
      el('p', { class: 'about' }, game.description),
      game.post && el('p', { class: 'credit' }, `Made and hosted by ${game.author}. Listed from their post, not made by Flisk.`)),
    el('div', { class: 'next' },
      el('h2', {}, 'Up next'),
      ...others.map(card)))];
}

function feed() {
  return [el('div', { class: 'feed' }, ...games.filter(matches).map((g) => el('article', {},
    el('a', { href: `/play/${g.id}`, 'data-nav': '' }, thumb(g, { loading: 'lazy' }), el('h3', {}, g.title)),
    el('p', {}, g.description))))];
}

function how() {
  return [el('div', { class: 'prose' },
    el('h1', {}, 'How Games works'),
    el('p', {}, 'Games is a list of browser games and playable pages. Each one is hosted by its own author.'),
    el('p', {}, 'The whole catalog is one file, catalog.json. To add a game, open a pull request that adds an entry to it.'),
    el('p', {}, 'Sign in with GitHub to keep a saved list under your name. Saved games stay in this browser.'),
    el('a', { class: 'pill light', href: 'https://github.com/flisk-sh/games#add-a-game', target: '_blank', rel: 'noopener' }, '＋ Add a game'))];
}

// Written from the code: each key, cookie and outside request below is one this site makes. test/games.test.js checks the names.
function privacy() {
  const row = (what, where, long) => el('tr', {}, el('td', {}, what), el('td', {}, where), el('td', {}, long));
  return [el('div', { class: 'prose' },
    el('h1', {}, 'Privacy'),
    el('p', {}, 'Games is run by Flisk. Who we are, your rights and the services we use are in the shared notice at '),
    el('a', { href: 'https://flisk.si/terms/' }, 'flisk.si/terms'),
    el('p', {}, 'Games lists browser games that other people host. When you open one here it runs in a frame on its author\'s site, under its author\'s rules: we do not control what it shows, stores or sends, and the list does not check for ads or tracking. To report one, press Report this game on its page.'),
    el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'What'), el('th', {}, 'Where, and why'), el('th', {}, 'How long'))), el('tbody', {},
      row('theme', 'Your browser\'s localStorage: light or dark. Never sent anywhere.', 'Until you clear it'),
      row('saved:<your login>', 'Your browser\'s localStorage: the games you press Save on. Never sent anywhere.', 'Until you clear it'),
      row('__Host-games_state', 'A cookie for 10 minutes while you sign in with GitHub. Needed for sign-in.', '10 minutes'),
      row('__Host-games_session', 'A cookie, and a record in Cloudflare KV with your GitHub login, made only when you sign in. Needed to stay signed in.', '30 days, or until you sign out'),
      row('Your address and browser details', 'Cloudflare serves this site and sees them. The analytics script from flisk.sh counts visits without cookies; the shared bar and footer come from flisk.si.', 'Set by those services'),
      row('Typeface', 'The font, Flisk Sans, loads from GitHub (raw.githubusercontent.com, with its stylesheet from flisk.si), so GitHub receives your IP address.', 'Set by GitHub'),
      row('Your address, to other sites', 'Your picture comes from github.com when you are signed in. A game\'s picture may load from its own site, and an opened game loads from its own site.', 'Their rules')))),
    el('a', { class: 'pill light', href: '/', 'data-nav': '' }, 'Back to Games'))];
}

function render() {
  const path = location.pathname;
  const game = path.startsWith('/play/') ? games.find((g) => g.id === path.slice(6)) : null;
  let content;
  if (path === '/') content = home();
  else if (game) content = play(game);
  else if (path === '/feed') content = feed();
  else if (path === '/saved') content = [grid(games.filter((g) => isSaved(g.id) && matches(g)), 'Nothing saved yet', 'Press Save on a game to keep it here.')];
  else if (path === '/how') content = how();
  else if (path === '/privacy') content = privacy();
  else content = [empty('Page not found', 'That game is not in the catalog.')];
  view.replaceChildren(...content);
  document.title = game ? `${game.title} · Games` : 'Games · Play in your browser';
  document.body.classList.toggle('watching', Boolean(game));
  for (const a of document.querySelectorAll('aside a[data-nav]')) a.toggleAttribute('aria-current', a.getAttribute('href') === path);
}

function go(path) {
  history.pushState(null, '', path);
  render();
  scrollTo(0, 0);
}

function account() {
  if (!user) {
    const next = encodeURIComponent(location.pathname);
    return [el('a', { class: 'pill accent', href: `/auth/start?next=${next}`, onclick: (e) => { e.currentTarget.href = `/auth/start?next=${encodeURIComponent(location.pathname)}`; } }, 'Sign in with GitHub')];
  }
  return [
    el('img', { class: 'avatar', src: `https://github.com/${user.login}.png?size=64`, alt: '' }),
    el('span', { class: 'login' }, user.login),
    el('button', { type: 'button', class: 'pill', onclick: async () => { await fetch('/auth/out', { method: 'POST' }); user = null; $('#account').replaceChildren(...account()); render(); } }, 'Sign out'),
  ];
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-nav]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  go(a.getAttribute('href'));
});
addEventListener('popstate', render);
$('#search').addEventListener('input', () => { if (location.pathname.startsWith('/play/') || location.pathname === '/how' || location.pathname === '/privacy') go('/'); else render(); });
$('#menu').addEventListener('click', () => document.body.classList.toggle('menu'));

const theme = store.get('theme', null);
if (theme) document.documentElement.dataset.theme = theme;
$('#theme').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next;
  store.set('theme', next);
});

const me = fetch('/api/me').then((r) => r.json()).then((d) => d.user).catch(() => null);
try {
  games = await fetch('/catalog.json').then((r) => r.json());
  render();
} catch {
  view.replaceChildren(empty('Could not load the games', 'Reload the page to try again.'));
}
user = await me;
$('#account').replaceChildren(...account());
if (user && location.pathname === '/saved') render();
if (new URLSearchParams(location.search).get('signin') === 'failed') toast('Sign-in did not work. Try again.');

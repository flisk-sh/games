# Games

Browser games and playable pages, free to play: https://games.flisk.si

## Add a game

Open a pull request that adds one entry to [`public/catalog.json`](public/catalog.json) and one 16:9 image to `public/thumbs/`.

| Field | Meaning |
| --- | --- |
| `id` | Lowercase letters, digits and dashes. The page is `/play/<id>`. |
| `title`, `author`, `description` | Plain text. |
| `url` | The game's `https` address. You host it. |
| `thumb` | `/thumbs/<name>.png`, `.jpg` or `.webp`, or the `https` address of the game's own share picture (its `og:image`), loaded from the game's site. Leave it out and the card shows the title. |
| `kind` | What kind of game it is, from [`public/kinds.json`](public/kinds.json): `puzzle/merge`. None fits? Add one there in the same pull request. It becomes a filter. |
| `category` | The first part of `kind` in words: `Puzzle`. |
| `about` | Optional. Up to three words for what is in it, from the same file: `["space", "machines"]`. |
| `play` | Optional, from the same file: `daily`, `friends`, `body`, `adult`. |
| `madeWith` | Optional. The AI model that made it. This is never the kind. |
| `added` | `YYYY-MM-DD`. |
| `embed` | `true` to play inside Games. Use `false` if your site blocks framing (`x-frame-options` or CSP `frame-ancestors`); to allow it, add `https://games.flisk.si` to `frame-ancestors`. |
| `post` | Optional. The `https://x.com/<user>/status/<id>` post where the author shared the game. The page then links it and says the game is the author's, not Flisk's. |

## Report a game

Every game page has a Report this game button. It opens the `report-game` issue form (public: no email). A person reads it and decides; a game is taken off by a pull request that deletes its entry. Privacy: [games.flisk.si/privacy](https://games.flisk.si/privacy).

## The card from the ad exchange

The home page shows one card after the first 8 games: a partner's, or ours when there is none. It comes from [flisk-sh/ads](https://github.com/flisk-sh/ads) (`public/ad.js`), is labelled, and is never on a game's page. The Worker asks for all visitors together and keeps the answer for an hour in each Cloudflare location (`src/ads.js`). The card then comes with `/api/me`, which every page asks for anyway, so it adds no request for a visitor. A new partner shows by itself. If the exchange does not answer within a second, there is no card.

The list of a kind (for example Racing) shows a card only when a partner chose that kind as a keyword: after 8 games, or at the end of a shorter list, and not in a list with fewer than 3 games or beside a search. The page chooses from the answer it already has, so nothing is sent about the list a visitor opened.

Each game's page also asks its author "Is this your game?" and links to the exchange, except for games on flisk.si.

## Sign-in

GitHub sign-in goes through [flisk-sh/login](https://github.com/flisk-sh/login). This repo holds no secrets: it checks the login token with a public key and keeps sessions in Cloudflare KV. Saved games stay in the visitor's browser.

## Run, test, deploy

```bash
bun run dev
```

```bash
bun test
```

```bash
bun run deploy
```

## License

MIT. Each game belongs to its author.

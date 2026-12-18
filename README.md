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
| `category` | One word or two. Each category becomes a filter. |
| `added` | `YYYY-MM-DD`. |
| `embed` | `true` to play inside Games. Use `false` if your site blocks framing (`x-frame-options` or CSP `frame-ancestors`); to allow it, add `https://games.flisk.si` to `frame-ancestors`. |
| `post` | Optional. The `https://x.com/<user>/status/<id>` post where the author shared the game. The page then links it and says the game is the author's, not Flisk's. |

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

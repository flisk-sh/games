# 0001. A game is labelled by what you do in it

Status: Accepted (2026-12-26)

## Context

[Flisk Trends](https://github.com/flisk-sh/trends) wants to say what kinds of games people play. It could not, and neither could this site. On December 26, 2026 the 73 games had these categories:

| Category | Games | What it says about the game |
| --- | --- | --- |
| GPT-6.3 Astra, Claude Opus 5.6 | 46 | Which model made it |
| Gaming, Entertainment | 23 | Nothing |
| Action, Strategy, Simulation, Roguelite | 4 | The kind of game |

30 titles did not name the game either ("A game built in about an hour" is Heisei Game Castle).

## Decision

Each game in `public/catalog.json` has:

- **`kind`**, required: one path of two parts, `puzzle/merge`. It says what the player does.
- **`about`**, up to three: what is in it, such as `space` or `food`. One game can be in several.
- **`play`**: how it is played, when that is special: every day, with friends, with your body, 18 and over.
- **`madeWith`**: the model that made it, when the author says so. It is a filter of its own and never the kind.

`public/kinds.json` holds every allowed word and its name on screen. A test refuses a game without a kind and a word that is not in the file, and says what to do. A new word comes in with the first game that needs it, in the same pull request.

A person or an agent sets the labels after opening the game's page. Where a page did not say enough, the description decided. `category` stays, because Flisk Search reads it, and is now the first part of the kind in words.

## Considered options

- **Free tags from the author.** Rejected: 4 of 5 GitHub topics in our Ranker sample are used once, so nothing can be counted.
- **A model that labels each game on every visit or deploy.** Rejected: it costs, changes its mind, and nobody can review it.
- **A deep tree.** Rejected: with 73 games, a third level holds one game each. `about` gives more ways to go on than another level would.
- **One label only.** Rejected: "Star Blaster" is a shooter and it is in space, and people look for both.

## Consequences

- Trends can go from games to puzzles to merge games to one game, and from there to everything else about food.
- Somebody who adds a game has one more field to fill in.
- Four entries turned out not to be games. They are labelled `other`, and whether they stay is a separate decision.

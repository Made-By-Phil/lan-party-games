# lan-party games

The curated game collection for [lan-party](https://github.com/Made-By-Phil/lan-party).
Every game here is reviewed, validated against the engine in CI, and installable by name.

```
npx lan-party add trivia
npx lan-party add blackjack
npx lan-party add bomberman
```

## What's here

| Game | id | Players | Display |
| --- | --- | --- | --- |
| Trivia | `lan-party/trivia` | 1–16 | adaptive |
| Blackjack | `lan-party/blackjack` | 1–7 | adaptive |
| Boom Grid | `lan-party/bomberman` | 2–8 | shared arena |

## How installing works

`games.json` is the index. Each entry points at a tarball of this repo plus the
`subdir` holding that game, so one download serves any game and there are no
per-game release artifacts to keep in sync.

```jsonc
{
  "id": "lan-party/trivia",
  "engine": "^0.1.0",
  "tarball": "https://codeload.github.com/Made-By-Phil/lan-party-games/tar.gz/main",
  "subdir": "games/trivia"
}
```

The host validates before it installs: manifest, engine range, a real build, and a
smoke test that runs the game's server in a child process to confirm it survives junk
input and releases the event loop afterwards. A game that fails any of that never
lands in your `games/` folder.

## Adding a game

1. Read the [authoring guide](https://github.com/Made-By-Phil/lan-party/blob/main/docs/writing-a-game.md).
2. Put it in `games/<name>/` with a namespaced id (`scope/name`) and an `engine` range.
3. Check it locally: `npx lan-party validate games/<name>`
4. Add an entry to `games.json`.
5. Open a PR. CI runs the same validation on every game.

Games are plain TypeScript and TSX — no build step, no dependencies of their own.
The only framework imports are `lan-party/sdk` (types) and `lan-party/sdk/controls`
(touch controls).

## Versioning

Games declare an `engine` range and the repo is tagged as a whole, so every game in a
release is known to work with that engine. While the engine is `0.x`, a minor bump may
break games: `^0.1.0` accepts `0.1.9` but not `0.2.0`.

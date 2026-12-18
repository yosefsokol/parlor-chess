# Parlor Chess

Chess in the browser, against a computer you can tune from beginner to
grandmaster, or against a friend on the same device. It shares its look with
[Landlord's Gambit](https://github.com/yosefsokol/landlords-gambit).

## Features

- **Ten computer levels**, from about 400 to full strength (3000+).
  - Levels 3 to 5 play in a **human style**. They use
    [Maia](https://maiachess.com), networks trained on millions of online
    games to choose the moves that people of a given rating choose (the
    1100, 1500 and 1900 networks). They make plans and mistakes the way
    people do.
  - The other levels use [Stockfish](https://stockfishchess.org), the
    strongest open-source chess engine. It also gives the hints and the
    evaluation bar.
  - Both run inside the page, with no internet needed once loaded.
- **Your rating.** Rated games against the computer give you a personal rating
  (the Glicko system), saved in your browser. It moves quickly over your first
  games and settles after about ten. Games where you take back a move, use a
  hint, turn on the evaluation bar, or start from a custom position are
  unrated.
- **Several players on one device.** Each player has their own name,
  rating and history, settings and saved game. The Players list ranks
  everyone by rating, so a club can share one iPad or laptop. Ratings and
  names stay on that device.
- **Clocks** with standard time controls: 1|0, 3|2, 5|0, 10|0, 15|10, 30|0.
- **Review** any earlier move: tap a move in the list, or use the arrow keys.
- **Evaluation bar** (optional) showing who is ahead.
- **Hints, take-backs, draw offers, resigning, rematch** (colors swapped).
- **Two players on one device**, with an option to turn the board each move.
- **Start from any position** by pasting a FEN.
- **Copy the game** as PGN to review it on any chess site.
- Three board styles, sounds, and layouts for desktop, phone and tablet. Games
  save automatically and can be resumed.

## Sharing it

**As a website:** with GitHub Pages turned on, the game lives at
`https://yosefsokol.github.io/parlor-chess/`. On an iPhone, open that link in
Safari, tap Share, then **Add to Home Screen**: it then works like an app,
offline too.

**As one file:** `dist/parlor-chess.html` (about 11 MB) is the whole game,
engines included. Email it or double-click it. It has been tested in Chrome.
Phones generally will not run an emailed HTML file, so send phone users the
link instead.

After changing anything in `index.html`, `css/`, `js/`, `fonts/` or `vendor/`,
rebuild the file:

```bash
node tools/build-single-file.js
```

If you change a file that `sw.js` lists, also raise `CACHE_VERSION` in `sw.js`
so installed copies pick up the change.

## About the computer's ratings

Every rating shown is approximate, and all of them are on one scale:
Stockfish's own. Stockfish can aim at a rating between 1320 and 3190
(levels 6 to 9 use it). Those numbers are calibrated against other engines,
not people, so how they compare with a school, USCF or chess.com rating
still has to be checked against real players.

Below 1320 Stockfish has no setting, so levels 1 and 2 search only a move or
two ahead and sometimes play a random move.

**The Maia levels were measured, not taken from their names.** Maia picks
a move at random in proportion to how likely people at its rating are to
play it, which gives varied, human games. Played that way against
Stockfish's settings and against each other (about 600 games in all), the
networks came out well below their names and closer together:

| Network | Measured | ± |
|---|---|---|
| Maia 1100 | 1205 | 38 |
| Maia 1300 | 1243 | 33 |
| Maia 1500 | 1316 | 34 |
| Maia 1700 | 1413 | 36 |
| Maia 1900 | 1509 | 48 |

So the game uses the 1100, 1500 and 1900 networks for levels 3, 4 and 5,
labelled 1200, 1300 and 1500, and Stockfish at 1700 and 1900 for levels 6
and 7. Maia's own lichess bots always play the single likeliest move, which
is stronger. A later version may use that to reach higher.

`tools/level-match.js` plays the computer against itself to check the levels
are in the right order (it also takes `sf1500` for a Stockfish rating, or
`maia-1500` for a Maia network):

```bash
node tools/level-match.js 3 4 24
```

Results so far:
- Level 2 scored 77% against level 1 (30 games).
- Level 3 (Maia 1100) scored 94% against level 2 (40 games).
- Levels 3, 4 and 5 are in order through the Maia matches above.
- Stockfish beat each Maia network at the same nominal rating by 60% to
  89%, which is what puts Stockfish's 1700 and 1900 above level 5.
- Level 8 scored 94% against Maia 1900, which is level 5 (36 games).

The order is solid. Each step's size is less certain (about ±40 to ±110
points), which also limits how exact your personal rating can be.

## License

Parlor Chess is free software under the GNU General Public License, version 3
(see `LICENSE`), because it includes Stockfish, which uses that license. See
`THIRD_PARTY_NOTICES.md` for the parts made by others.

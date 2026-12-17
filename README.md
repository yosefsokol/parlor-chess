# Parlor Chess

Chess in the browser, against a computer you can tune from beginner to
grandmaster, or against a friend on the same device. It shares its look with
[Landlord's Gambit](https://github.com/yosefsokol/landlords-gambit).

## Features

- **Ten computer levels**, from about 400 to full strength (3000+). The
  computer is [Stockfish](https://stockfishchess.org), the strongest
  open-source chess engine, running inside the page.
- **Your rating.** Rated games against the computer give you a personal rating
  (the Glicko system), saved in your browser. It moves quickly over your first
  games and settles after about ten. Games where you take back a move, use a
  hint, turn on the evaluation bar, or start from a custom position are
  unrated. Each device keeps its own rating.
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

**As one file:** `dist/parlor-chess.html` (about 2.7 MB) is the whole game,
engine included. Email it or double-click it. It has been tested in Chrome.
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

Stockfish can aim at a rating between 1320 and 3190 on its own. Those numbers
are calibrated against other engines, not people, so every rating shown is
approximate. Below 1320 Stockfish has no setting, so levels 1 to 3 search only
a few moves ahead and sometimes play a random move.

`tools/level-match.js` plays the computer against itself to check the levels
are in the right order:

```bash
node tools/level-match.js 3 4 24
```

In testing, each level beat the one below it: level 2 scored 77% against
level 1 (30 games), level 3 93% against level 2 (30 games), level 4 88%
against level 3 (24 games), level 5 100% against level 4 (12 games). The order
is solid. The size of each step is less certain, which also limits how exact
your personal rating can be.

## License

Parlor Chess is free software under the GNU General Public License, version 3
(see `LICENSE`), because it includes Stockfish, which uses that license. See
`THIRD_PARTY_NOTICES.md` for the parts made by others.

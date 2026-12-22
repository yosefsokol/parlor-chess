# Parlor Chess

Chess in the browser, against a computer you can tune from beginner to
grandmaster, or against a friend on the same device. It shares its look with
[Landlord's Gambit](https://github.com/yosefsokol/landlords-gambit).

## Features

- **Thirty lessons with Odalys the owl**, from how the pieces move to forks,
  checkmates, first openings and endgames. Everything is done on the board:
  collect stars, find the move, or play out a checkmate against Stockfish. A
  lesson with no slips or hints earns a gold star. The lessons are in
  `js/lessons.js`. After changing one, run `node tools/check-lessons.js`,
  which checks every position with Stockfish.
- **Nine characters to play**, from Pip the mouse (400) to Cinder the dragon
  (full strength). Each has their own openings, pace and way of talking. They
  text you during the game, you tap replies, and they remember how your last
  game went. Beat one in a rated game for a gold star. Everything they say is
  written in `js/characters.js`: nothing is generated or sent anywhere, and
  they never comment on how good a move was. Chat can be switched off.
- **Play a computer of any rating**, from 400 to full strength. Slide to a
  rough strength, type an exact number, or match your own rating.
  - Up to about 1550 it plays in a **human style**, using
    [Maia](https://maiachess.com): networks trained on millions of online
    games to choose the moves people choose. It makes plans and mistakes the
    way people do.
  - Above that it is [Stockfish](https://stockfishchess.org), the strongest
    open-source chess engine, which also gives the hints and the analysis.
  - Both run inside the page, with no internet needed once loaded.
- **Go over the game** when it ends: a chart of who was winning, the doubtful
  moves marked, an accuracy for each side, and the better moves shown. Then
  **try your mistakes again**: the board goes back to each one and you look
  for something better.
- **Your rating.** Rated games against the computer give you a personal rating
  (the Glicko system), saved in your browser. It moves quickly over your first
  games and settles after about ten.
- **Rated or practice.** A rated game has no hints or take-backs, and leaving
  it unfinished counts as a loss. A practice game has both, an optional
  evaluation bar, and no effect on your rating.
- **Several players on one device.** Each player has their own name,
  rating and history, settings and saved game. The Players list ranks
  everyone by rating, so a club can share one iPad or laptop. Ratings and
  names stay on that device.
- **Clocks** with standard time controls, from 1|0 to 60|30.
- **Opening names** as you play, from lichess's list.
- **Review** any earlier move: tap a move in the list, or use the arrow keys.
- **Draw offers, resigning, rematch** (colors swapped).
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

**As one file:** `dist/parlor-chess.html` (about 8 MB) is the whole game,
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

Every rating is approximate, and all of them are on one scale, Stockfish's
own. Stockfish can aim at any rating from 1320 to 3190, but those numbers are
calibrated against other engines, not people. How they compare with a school,
USCF or chess.com rating still has to be checked against real players.

**Up to 1550 the computer is Maia.** It picks each move at random, in
proportion to how likely people are to play it. A "temperature" sets how
carefully: above 1 it wanders further from its best guesses, below 1 it sticks
closer to them. These settings were measured by playing 1,650 games against
each other and against Stockfish, and fitting one rating to each:

| Network | Temperature | Measured | ± |
|---|---|---|---|
| Maia 1100 | 3 | 363 | 80 |
| Maia 1100 | 2 | 611 | 63 |
| Maia 1100 | 1.5 | 817 | 49 |
| Maia 1100 | 1.23 | 1090 | 45 |
| Maia 1100 | 1 | 1209 | 29 |
| Maia 1500 | 1 | 1300 | 40 |
| Maia 1900 | 1 | 1425 | 29 |
| Maia 1900 | 0.7 | 1487 | 39 |
| Maia 1900 | 0.5 | 1555 | 26 |

Maia plays below the rating in its name because it copies people's slips as
well as their good moves. For a rating between two rows, the temperature is
set in between, or, between two networks, each move comes from one or the
other.

Four ratings that were not used in the measuring were then tried, 80 games
each. Asked for 700, 950 and 1530, it played at 685, 1031 and 1539 (each ±
about 40). Asked for 1360 it played at 1466 against Stockfish's 1400, but
level with 1360 against Maia on either side of it. Every Maia setting did
better than expected against Stockfish at 1400, so that setting seems a little
weak for its number.

`tools/level-match.js` plays any two settings against each other:

```bash
node tools/level-match.js 1000 1200 40
```

It takes ratings, `sf1500` for Stockfish at 1500, or `maia-1500~2` for a
network at a temperature. (These matches gave Stockfish 0.12 seconds a move
rather than the game's 0.7. At a limited strength it settles on its move at a
shallow depth, well within that.)

## License

Parlor Chess is free software under the GNU General Public License, version 3
(see `LICENSE`), because it includes Stockfish, which uses that license. See
`THIRD_PARTY_NOTICES.md` for the parts made by others.

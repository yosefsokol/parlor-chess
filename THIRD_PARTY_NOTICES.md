# Third-party components

| Component | Files | Author | License |
|---|---|---|---|
| Stockfish 19 (lite, single-threaded WebAssembly build, from [stockfish.js](https://github.com/nmrugg/stockfish.js) by Nathan Rugg) | `vendor/stockfish/` | The Stockfish developers | GPL-3.0 (`vendor/stockfish/Copying.txt`) |
| Maia chess networks 1100, 1500, 1900 ([maia-chess](https://github.com/CSSLab/maia-chess) v1.0), converted to a compact form by `tools/convert-maia.py` | `vendor/maia/` | Reid McIlroy-Young, Siddhartha Sen, Jon Kleinberg, Ashton Anderson (CSSLab, University of Toronto) | GPL-3.0 (same text as `LICENSE`) |
| Leela Chess Zero's move list and policy map, and its method of describing a position to the network (reimplemented in `js/maia.js`) | `js/maia-tables.js`, `js/maia.js` | The LCZero authors | GPL-3.0 |
| chess.js 1.4.0 | `vendor/chess.js/chess.js` | Jeff Hlywa and contributors | BSD-2-Clause (`vendor/chess.js/LICENSE`) |
| "cburnett" chess pieces, as distributed by [Lichess](https://github.com/lichess-org/lila) | `js/pieces.js` | Colin M.L. Burnett | GPL-2.0-or-later |
| Opening names from [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) | `js/openings.js` | The Lichess authors | CC0 (public domain) |
| Inter (variable, latin subset) | `fonts/inter-var.woff2` | Rasmus Andersson | SIL Open Font License 1.1 |
| Playfair Display (variable, latin subset) | `fonts/playfair-var.woff2` | Claus Eggers Sørensen | SIL Open Font License 1.1 |

The Glicko rating system used in `js/rating.js` is by Mark Glickman (1995).

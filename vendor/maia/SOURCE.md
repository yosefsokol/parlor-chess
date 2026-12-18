# Maia networks

These files are the Maia chess networks from
<https://github.com/CSSLab/maia-chess> (release v1.0, GPL-3.0), converted by
`tools/convert-maia.py`. The conversion keeps the input layer, the residual
tower and the move (policy) head with their exact 16-bit values, and drops the
win/draw/loss head, which the game does not use.

| File | Original | SHA-256 of the original |
|---|---|---|
| maia-1100.bin | maia-1100.pb.gz | e1cf1cd0c96b8a4fa6a275f4b9fd54ed1ffebf9fe44641b9fceded310e9619c4 |
| maia-1500.bin | maia-1500.pb.gz | 35ab6f20421d59e1df3b17c5a5016947af4c6761368ef84044a9a9c7619a9a00 |
| maia-1900.bin | maia-1900.pb.gz | e2f565f42d7cd9f122557e6dc4eb84e5bbaedceda1d404dc485d3611c7c97a12 |

The 1300 and 1700 networks were converted and checked too, but are not
included: they played too close in strength to their neighbours to make
separate levels (see the README).

`js/maia.js` was checked against Leela Chess Zero 0.31.2 running the original
files (`go nodes 1`, policy temperature 1). Across about 800 positions, from
normal games, random games, custom starting positions, castling, en passant,
promotions and repeated positions, every move's probability matched to
within 0.08 percentage points, and the likeliest move was the same in every
position.

Paper: McIlroy-Young, Sen, Kleinberg and Anderson, "Aligning Superhuman AI
with Human Behavior: Chess as a Model System", KDD 2020.

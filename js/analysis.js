/* Going over a finished game: a score for every position, which moves were
   mistakes, and an accuracy for each side.

   The method is the one lichess publishes. A centipawn score becomes a
   winning chance, because losing a pawn matters more in a level game than in
   a won one. A move is judged by how much winning chance it gave away. */
'use strict';
(function (root) {
  const MARKS = {
    blunder: { sign: '??', name: 'Blunder', plural: 'blunders' },
    mistake: { sign: '?', name: 'Mistake', plural: 'mistakes' },
    slip: { sign: '?!', name: 'Inaccuracy', plural: 'inaccuracies' },
  };

  /** White's winning chance, 0 to 100, from a score seen by White. */
  function winChance(s) {
    if (s.mate !== undefined) return s.mate === 0 ? (s.winner === 'w' ? 100 : s.winner === 'b' ? 0 : 50) : s.mate > 0 ? 100 : 0;
    const cp = Math.max(-1000, Math.min(1000, s.cp));
    return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
  }

  /** The mark for giving away this much winning chance (in points of 100). */
  function markFor(drop) { return drop >= 15 ? 'blunder' : drop >= 10 ? 'mistake' : drop >= 5 ? 'slip' : null; }

  const moveAccuracy = (drop) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * drop) - 3.1669));

  /**
   * scores: one per position from the start to the end of the game, each
   * { cp | mate, best } seen by White. moves: chess.js verbose moves.
   * Returns { chances, moves: [{ color, drop, mark, best }], w: {...}, b: {...} }.
   */
  function judge(scores, moves) {
    const chances = scores.map(winChance);
    const judged = moves.map((m, i) => {
      const sign = m.color === 'w' ? 1 : -1;
      const played = m.from + m.to + (m.promotion || '');
      const best = scores[i].best || null;
      const drop = played === best ? 0 : Math.max(0, sign * (chances[i] - chances[i + 1]));
      return { color: m.color, drop, mark: markFor(drop), best };
    });
    const side = (color) => {
      const mine = judged.filter((j) => j.color === color);
      const acc = mine.map((j) => Math.max(1, moveAccuracy(j.drop)));
      const count = (k) => mine.filter((j) => j.mark === k).length;
      // the average, pulled down by the worst moves (a mean with a harmonic mean)
      const accuracy = acc.length
        ? (acc.reduce((a, b) => a + b, 0) / acc.length + acc.length / acc.reduce((a, b) => a + 1 / b, 0)) / 2 : null;
      return { accuracy, moves: mine.length, blunder: count('blunder'), mistake: count('mistake'), slip: count('slip') };
    };
    return { chances, moves: judged, w: side('w'), b: side('b') };
  }

  const API = { MARKS, winChance, markFor, moveAccuracy, judge };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Analysis = API;
})(typeof window !== 'undefined' ? window : globalThis);

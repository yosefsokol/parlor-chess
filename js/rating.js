/* Parlor Chess: your personal rating, worked out from rated games against
   the computer and saved in this browser.

   It uses the Glicko system (Mark Glickman, 1995). Besides a rating, it keeps
   a "rating deviation" (RD): how unsure it still is. A new player starts at
   1200 with RD 350, so early results move the rating a lot. Each game shrinks
   the RD and so the size of later changes. After about ten games the rating
   settles. Time away slowly raises the RD again.

   The opponent's rating is the level's estimate (see js/engine.js), given an
   RD of 100 because those estimates are approximate themselves. */
'use strict';
(function (root) {
  const START_R = 1200, START_RD = 350, MIN_RD = 50, MAX_RD = 350;
  const LEVEL_RD = 100;            // how unsure the level estimates are
  const C_PER_DAY = 12;            // RD regained per day without games
  const PROVISIONAL_GAMES = 10;
  const Q = Math.log(10) / 400;

  const g = (rd) => 1 / Math.sqrt(1 + (3 * Q * Q * rd * rd) / (Math.PI * Math.PI));
  const expected = (r, rj, rdj) => 1 / (1 + Math.pow(10, (-g(rdj) * (r - rj)) / 400));

  function fresh() { return { r: START_R, rd: START_RD, last: null, games: 0, history: [] }; }

  /** RD after time away. */
  function decayedRd(state, now) {
    if (!state.last) return state.rd;
    const days = Math.max(0, (now - state.last) / 86400000);
    return Math.min(MAX_RD, Math.sqrt(state.rd * state.rd + C_PER_DAY * C_PER_DAY * days));
  }

  /**
   * One rated game. score: 1 win, 0.5 draw, 0 loss. oppRating: the level's
   * estimate. Returns a new state; the input is left unchanged.
   */
  function update(state, oppRating, score, info = {}, now = Date.now()) {
    const rd = decayedRd(state, now);
    const gj = g(LEVEL_RD);
    const E = expected(state.r, oppRating, LEVEL_RD);
    const d2 = 1 / (Q * Q * gj * gj * E * (1 - E));
    const denom = 1 / (rd * rd) + 1 / d2;
    const r = state.r + (Q / denom) * gj * (score - E);
    const newRd = Math.max(MIN_RD, Math.sqrt(1 / denom));
    const entry = Object.assign({ date: now, opp: oppRating, score, before: Math.round(state.r), after: Math.round(r) }, info);
    return {
      r, rd: newRd, last: now, games: state.games + 1,
      history: [entry].concat(state.history || []).slice(0, 200),
    };
  }

  function isProvisional(state) { return state.games < PROVISIONAL_GAMES; }

  /** "1234" or "1234?" while provisional. */
  function label(state) { return Math.round(state.r) + (isProvisional(state) ? '?' : ''); }

  const API = { fresh, update, decayedRd, isProvisional, label, expected, START_R, PROVISIONAL_GAMES };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.Rating = API;
})(typeof window !== 'undefined' ? window : globalThis);

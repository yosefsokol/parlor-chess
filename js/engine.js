/* Parlor Chess: who the computer plays as at a chosen rating, and the
   Stockfish engine.

   You can ask for any rating from 400 up. Two engines cover the range:

   - Up to HUMAN_TOP, Maia (js/maia.js): networks trained on lichess games to
     choose the moves people choose. How carefully it chooses is set by a
     "temperature": above 1 it wanders further from its best guesses, below 1
     it sticks closer to them. ANCHORS lists settings whose strength was
     measured (tools/level-match.js; see the README). Between two anchors with
     the same network, the temperature is set in between. Between two
     networks, each move comes from one or the other at random, in proportion.
   - Above that, Stockfish, which can aim at any rating from 1320 to 3190
     itself (UCI_Elo), and at the top plays without a limit.

   Every number is on Stockfish's scale, which is calibrated against other
   engines, not people, so they are rough guides. */
'use strict';
(function (root) {
  const ANCHORS = [
    { r: 360, net: 'maia-1100', temp: 3 },
    { r: 610, net: 'maia-1100', temp: 2 },
    { r: 815, net: 'maia-1100', temp: 1.5 },
    { r: 1090, net: 'maia-1100', temp: 1.23 },
    { r: 1210, net: 'maia-1100', temp: 1 },
    { r: 1300, net: 'maia-1500', temp: 1 },
    { r: 1425, net: 'maia-1900', temp: 1 },
    { r: 1490, net: 'maia-1900', temp: 0.7 },
    { r: 1550, net: 'maia-1900', temp: 0.5 },
  ];
  const HUMAN_TOP = ANCHORS[ANCHORS.length - 1].r;
  const MIN_RATING = 400, MAX_RATING = 3200; // the top of the range is full strength
  const DEFAULT_RATING = 1200;
  const SF_MIN = 1320, SF_MAX = 3190;        // the range of Stockfish's own setting
  const ELO_MOVETIME = 700;   // ms per move for the rating-limited settings
  const MAX_MOVETIME = 1500;  // ms per move at full strength
  const HINT_MOVETIME = 1000;

  // The ten fixed levels of earlier versions, for saved games and settings.
  const OLD_LEVELS = { 1: 400, 2: 700, 3: 1200, 4: 1300, 5: 1500, 6: 1700, 7: 1900, 8: 2200, 9: 2500, 10: 3200 };

  const BANDS = [ // up to this rating, this name
    [549, 'Newcomer', 'Still learning how the pieces move. Leaves pieces hanging.'],
    [849, 'Beginner', 'Knows the rules but misses simple threats.'],
    [1149, 'Novice', 'Has a plan, and forgets to check for captures.'],
    [1299, 'Casual', 'Plays sensible moves and still slips now and then.'],
    [1449, 'Improving', 'Knows some openings. Punishes loose pieces.'],
    [1649, 'Club player', 'A solid school team board.'],
    [1849, 'Strong club', 'Sharp at tactics. Few free gifts.'],
    [2099, 'Tournament', 'You will need a plan and no blunders.'],
    [2399, 'Expert', 'Very hard to trick.'],
    [2699, 'Master', 'A draw here is something to be proud of.'],
    [MAX_RATING - 1, 'Grandmaster', 'Good luck.'],
    [Infinity, 'Full strength', 'Stockfish with no limit, stronger than any human.'],
  ];

  function clampRating(r) {
    r = Math.round(+r);
    return Number.isFinite(r) ? Math.min(MAX_RATING, Math.max(MIN_RATING, r)) : DEFAULT_RATING;
  }
  const ratingOfLevel = (level) => OLD_LEVELS[level] || DEFAULT_RATING;

  /** Everything the game shows about the computer at this rating. */
  function opponentFor(rating) {
    const r = clampRating(rating);
    const [, name, about] = BANDS.find(([top]) => r <= top);
    const human = r <= HUMAN_TOP;
    return { rating: r, name, about, human, label: r >= MAX_RATING ? '3200+' : `≈ ${r}`,
      style: human ? 'Plays in a human style' : 'Played by Stockfish' };
  }

  /** The Maia settings for a rating, [{ net, temp, share }], or null above Maia's range. */
  function maiaMix(rating) {
    const r = clampRating(rating);
    if (r > HUMAN_TOP) return null;
    if (r <= ANCHORS[0].r) return [Object.assign({ share: 1 }, ANCHORS[0])];
    const i = ANCHORS.findIndex((a) => a.r >= r), hi = ANCHORS[i], lo = ANCHORS[i - 1];
    const share = (r - lo.r) / (hi.r - lo.r);
    if (lo.net === hi.net) return [{ net: lo.net, temp: lo.temp * Math.pow(hi.temp / lo.temp, share), share: 1 }];
    return [Object.assign({ share: 1 - share }, lo), Object.assign({ share }, hi)].filter((x) => x.share > 0);
  }

  /** The UCI commands that set up one Stockfish search at a rating. Below
      Stockfish's range (used only if Maia cannot load) it searches a move or
      two ahead and sometimes plays a random legal move. */
  function planFor(rating) {
    const r = clampRating(rating);
    if (r < 1100) return {
      random: r < 550 ? 0.55 : r < 850 ? 0.30 : 0.12,
      setup: ['setoption name UCI_LimitStrength value false', 'setoption name Skill Level value 0'],
      go: `go depth ${r < 550 ? 1 : r < 850 ? 2 : 4}`,
    };
    if (r < MAX_RATING) return {
      random: 0,
      setup: ['setoption name Skill Level value 20', 'setoption name UCI_LimitStrength value true',
        `setoption name UCI_Elo value ${Math.min(SF_MAX, Math.max(SF_MIN, r))}`],
      go: `go movetime ${ELO_MOVETIME}`,
    };
    return {
      random: 0,
      setup: ['setoption name UCI_LimitStrength value false', 'setoption name Skill Level value 20'],
      go: `go movetime ${MAX_MOVETIME}`,
    };
  }

  const HINT_PLAN = {
    random: 0,
    setup: ['setoption name UCI_LimitStrength value false', 'setoption name Skill Level value 20'],
    go: `go movetime ${HINT_MOVETIME}`,
  };

  /**
   * opts.createWorker(): returns an object with postMessage(cmd), terminate(),
   *   and an onmessage property that receives text lines (event.data or string).
   * opts.Chess: the chess.js Chess class (used for the random moves).
   * opts.rng: random number source, Math.random by default.
   */
  class EngineClient {
    constructor(opts) {
      this.Chess = opts.Chess;
      this.rng = opts.rng || Math.random;
      this.generation = 0;
      this.searching = false;
      this.chain = Promise.resolve();
      this.listeners = [];
      this.failed = null;
      try {
        this.worker = opts.createWorker();
        this.worker.onmessage = (e) => this._line(typeof e === 'string' ? e : e.data);
        if ('onerror' in this.worker) this.worker.onerror = (e) => { this.failed = (e && e.message) || 'engine failed to start'; this._fail(); };
      } catch (e) {
        this.failed = e.message || 'engine failed to start';
      }
      this.ready = this.failed ? Promise.reject(new Error(this.failed)) : this._handshake();
      this.ready.catch(() => {});
    }

    _line(line) {
      if (typeof line !== 'string') return;
      for (const l of this.listeners.slice()) l(line);
    }
    _fail() { for (const l of this.listeners.slice()) l('__failed__'); }
    _send(cmd) { this.worker.postMessage(cmd); }
    _waitFor(test, timeoutMs) {
      return new Promise((resolve, reject) => {
        const timer = timeoutMs ? setTimeout(() => { off(); reject(new Error('engine timed out')); }, timeoutMs) : null;
        const fn = (line) => {
          if (line === '__failed__') { off(); reject(new Error(this.failed || 'engine failed')); return; }
          if (test(line)) { off(); resolve(line); }
        };
        const off = () => { clearTimeout(timer); this.listeners = this.listeners.filter(x => x !== fn); };
        this.listeners.push(fn);
      });
    }
    async _handshake() {
      const ok = this._waitFor(l => l === 'uciok', 30000);
      this._send('uci');
      await ok;
      const ready = this._waitFor(l => l === 'readyok', 30000);
      this._send('isready');
      await ready;
    }

    /** Best move for the side to move, as {from, to, promotion}, or null if
        cancelled. opts.maxMs caps the thinking time (used when clocks run).
        opts.start and opts.moves (a FEN and UCI moves) give the game so far,
        so the engine can see repetitions. */
    bestMove(fen, rating, opts = {}) {
      const plan = Object.assign({}, planFor(rating));
      if (opts.start) plan.position = `position fen ${opts.start}${opts.moves && opts.moves.length ? ' moves ' + opts.moves.join(' ') : ''}`;
      const m = plan.go.match(/^go movetime (\d+)$/);
      if (m && opts.maxMs) plan.go = `go movetime ${Math.max(100, Math.min(+m[1], Math.round(opts.maxMs)))}`;
      return this._search(fen, plan);
    }
    /** Full-strength suggestion for the side to move. */
    hint(fen) { return this._search(fen, HINT_PLAN); }

    /** Full-strength judgement of the position: { cp } in centipawns or
        { mate } in moves, from the side to move's point of view. */
    evaluate(fen, ms = 350) {
      return this._search(fen, Object.assign({}, HINT_PLAN, { go: `go movetime ${ms}`, wantScore: true }));
    }

    /** For going over a finished game: the score, as evaluate() gives it, and
        the best move, { cp | mate, best: 'e2e4' }. A fixed depth, not a fixed
        time, so a slow device judges the same as a fast one. */
    analyze(fen, depth = 14) {
      return this._search(fen, Object.assign({}, HINT_PLAN, { go: `go depth ${depth} movetime 4000`, wantScore: true, wantBest: true }));
    }

    /** Abandon any search in progress (new game, takeback). Its promise resolves null. */
    cancel() {
      this.generation++;
      if (this.searching) this._send('stop');
    }

    newGame() {
      this.cancel();
      this.chain = this.chain.then(() => this.ready).then(() => {
        this._send('ucinewgame');
        const r = this._waitFor(l => l === 'readyok', 15000);
        this._send('isready');
        return r;
      }).catch(() => {});
      return this.chain;
    }

    _search(fen, plan) {
      const gen = this.generation;
      const job = this.chain.then(() => this.ready).then(async () => {
        if (gen !== this.generation) return null;
        if (plan.random && this.rng() < plan.random) {
          const moves = new this.Chess(fen).moves({ verbose: true });
          if (moves.length) {
            const m = moves[Math.floor(this.rng() * moves.length)];
            return { from: m.from, to: m.to, promotion: m.promotion };
          }
        }
        for (const c of plan.setup) this._send(c);
        this._send(plan.position || `position fen ${fen}`);
        let score = null;
        const scoreFn = (l) => {
          const m = l.startsWith('info') && !/ (lower|upper)bound/.test(l) && l.match(/ score (cp|mate) (-?\d+)/);
          if (m && !/ multipv [2-9]/.test(l)) score = m[1] === 'cp' ? { cp: +m[2] } : { mate: +m[2] };
        };
        if (plan.wantScore) this.listeners.push(scoreFn);
        const done = this._waitFor(l => l.startsWith('bestmove'), 60000);
        this.searching = true;
        this._send(plan.go);
        let line;
        try { line = await done; } finally {
          this.searching = false;
          this.listeners = this.listeners.filter(x => x !== scoreFn);
        }
        if (gen !== this.generation) return null;
        const uci = line.split(/\s+/)[1];
        if (plan.wantScore) return score && plan.wantBest ? Object.assign({ best: uci === '(none)' ? null : uci }, score) : score;
        if (!uci || uci === '(none)') return null;
        return { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined };
      });
      this.chain = job.catch(() => {});
      return job;
    }

    terminate() { try { this.worker.terminate(); } catch (e) { /* already gone */ } }
  }

  /** In the page: the engine runs in a background worker so the board stays smooth. */
  function createBrowserWorker() {
    const embedded = document.getElementById('stockfish-src');
    if (embedded) {
      // Single-file build: the engine's code (with its wasm bytes inside) is
      // embedded in the page, because a double-clicked file cannot load others.
      const url = URL.createObjectURL(new Blob([embedded.textContent], { type: 'text/javascript' }));
      return new Worker(url + '#embedded-stockfish.wasm');
    }
    return new Worker('vendor/stockfish/stockfish-19-lite-single.js');
  }

  const API = { ANCHORS, HUMAN_TOP, MIN_RATING, MAX_RATING, DEFAULT_RATING, clampRating, ratingOfLevel, opponentFor, maiaMix, planFor, EngineClient, createBrowserWorker };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.ChessEngine = API;
})(typeof window !== 'undefined' ? window : globalThis);

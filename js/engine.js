/* Parlor Chess: the computer levels, and the Stockfish engine.

   Levels 3 to 5 are played by Maia (js/maia.js), networks trained on lichess
   games to choose the moves people of a given rating choose. Their ratings
   here were measured by playing them against Stockfish's rating-limited
   settings (tools/level-match.js; see the README): Maia plays below the
   rating it was trained on, so its levels show the measured number.
   Stockfish plays the rest. It can aim at a rating between 1320 and 3190 on its own
   (UCI_Elo), but those numbers are calibrated against other engines, not
   against people, so the ratings below are rough guides. Stockfish has no
   setting below 1320, so the two easiest levels search only a move or two
   ahead at its lowest skill, and sometimes play a random legal move instead.
   A Maia level also names a Stockfish rating to fall back on if its network
   cannot be loaded. "est" is the number the personal rating (js/rating.js)
   uses for each level. */
'use strict';
(function (root) {
  const LEVELS = [
    { id: 1, est: 400,  name: 'Newcomer',      rating: '≈ 400',  random: 0.55, depth: 1 },
    { id: 2, est: 700,  name: 'Beginner',      rating: '≈ 700',  random: 0.30, depth: 2 },
    { id: 3, est: 1200, name: 'Casual',        rating: '≈ 1200', maia: 'maia-1100', elo: 1320 },
    { id: 4, est: 1300, name: 'Improving',     rating: '≈ 1300', maia: 'maia-1500', elo: 1350 },
    { id: 5, est: 1500, name: 'Club player',   rating: '≈ 1500', maia: 'maia-1900', elo: 1500 },
    { id: 6, est: 1700, name: 'Strong club',   rating: '≈ 1700', elo: 1700 },
    { id: 7, est: 1900, name: 'Tournament',    rating: '≈ 1900', elo: 1900 },
    { id: 8, est: 2200, name: 'Expert',        rating: '≈ 2200', elo: 2200 },
    { id: 9, est: 2500, name: 'Master',        rating: '≈ 2500', elo: 2500 },
    { id: 10, est: 3200, name: 'Full strength', rating: '3000+' },
  ];
  const DEFAULT_LEVEL = 4;
  const ELO_MOVETIME = 700;   // ms per move for the rating-limited levels
  const MAX_MOVETIME = 1500;  // ms per move at full strength
  const HINT_MOVETIME = 1000;

  function levelById(id) {
    return LEVELS.find(l => l.id === +id) || LEVELS.find(l => l.id === DEFAULT_LEVEL);
  }

  /** The UCI commands that set up one search at a level. */
  function planFor(id) {
    const L = levelById(id);
    if (L.depth) return {
      random: L.random,
      setup: ['setoption name UCI_LimitStrength value false', 'setoption name Skill Level value 0'],
      go: `go depth ${L.depth}`,
    };
    if (L.elo) return {
      random: 0,
      setup: ['setoption name Skill Level value 20', 'setoption name UCI_LimitStrength value true', `setoption name UCI_Elo value ${L.elo}`],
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
        cancelled. opts.maxMs caps the thinking time (used when clocks run). */
    bestMove(fen, levelId, opts = {}) {
      const plan = Object.assign({}, planFor(levelId));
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
        this._send(`position fen ${fen}`);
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
        if (plan.wantScore) return score;
        const uci = line.split(/\s+/)[1];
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

  const API = { LEVELS, DEFAULT_LEVEL, levelById, planFor, EngineClient, createBrowserWorker };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.ChessEngine = API;
})(typeof window !== 'undefined' ? window : globalThis);

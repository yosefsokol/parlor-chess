/* When a character speaks, and which line they use (the lines are in
   js/characters.js). They comment just after their own move, on what both
   players can see: captures, checks, castling, the count of pieces. They never
   judge a move, so nothing they say is help. */
'use strict';
(function (root) {
  const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const PIECE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

  // How often each event gets a remark. The first that applies is the one used.
  const CHANCE = [
    ['iPromote', 1], ['youPromote', 1], ['iTakeQueen', 1], ['youTakeQueen', 1],
    ['trade', 0.35], ['iTake', 0.75], ['youTake', 0.75],
    ['iCheck', 0.5], ['youCheck', 0.5], ['iCastle', 0.6], ['youCastle', 0.6],
    ['opening', 0.8], ['ahead', 0.7], ['behind', 0.7], ['endgame', 0.8], ['lowTime', 0.8],
  ];
  const ONCE = new Set(['opening', 'ahead', 'behind', 'endgame', 'lowTime']);
  const LOUD = new Set(['iPromote', 'youPromote', 'iTakeQueen', 'youTakeQueen']); // said even right after another remark
  const QUIET_PLIES = 8;      // after this long without a word, they may start a conversation
  const GAP_PLIES = 3;        // otherwise at least this far apart

  /**
   * What just happened, as a set of event names. Called when it is the
   * player's turn, so it looks at the player's last move and the answer.
   * chess: a chess.js game; human: the player's color.
   */
  function events(chess, human, extra = {}) {
    const hist = chess.history({ verbose: true }), n = hist.length;
    const bot = hist[n - 1], you = hist[n - 2], before = hist[n - 3];
    const out = new Set(), info = {};
    if (!bot || bot.color === human) return { out, info };
    const tookBack = you && you.captured && bot.captured && bot.to === you.to;
    const youTookBack = you && you.captured && before && before.captured && before.to === you.to
      && VALUE[before.captured] >= VALUE[you.captured] - 1;
    if (tookBack && Math.abs(VALUE[you.captured] - VALUE[bot.captured]) <= 1 && VALUE[bot.captured] >= 3) out.add('trade');
    else {
      if (bot.captured === 'q') out.add('iTakeQueen');
      else if (bot.captured && VALUE[bot.captured] >= 3 && !tookBack && !chess.isAttacked(bot.to, human)) { out.add('iTake'); info.iTake = PIECE[bot.captured]; }
      if (you && you.captured === 'q' && !(youTookBack && before.captured === 'q')) out.add('youTakeQueen');
      else if (you && you.captured && VALUE[you.captured] >= 3 && !youTookBack && !tookBack) { out.add('youTake'); info.youTake = PIECE[you.captured]; }
    }
    if (bot.promotion) out.add('iPromote');
    if (you && you.promotion) out.add('youPromote');
    if (chess.inCheck()) out.add('iCheck');
    if (you && /\+/.test(you.san)) out.add('youCheck');
    if (/^O-O/.test(bot.san)) out.add('iCastle');
    if (you && /^O-O/.test(you.san)) out.add('youCastle');
    if (extra.opening && n >= 5) { out.add('opening'); info.opening = extra.opening.split(':')[0]; }
    const total = { w: 0, b: 0 };
    for (const row of chess.board()) for (const p of row) if (p) total[p.color] += VALUE[p.type];
    const lead = total[human === 'w' ? 'b' : 'w'] - total[human];
    if (lead >= 6) out.add('ahead');
    if (lead <= -6) out.add('behind');
    if (total.w + total.b <= 26 && n > 30) out.add('endgame');
    if (extra.lowTime) out.add('lowTime');
    return { out, info };
  }

  class Talk {
    /** state: what a saved game remembered (see save()). */
    constructor(character, { name = null, rng = Math.random, state = null } = {}) {
      this.who = character;
      this.name = name;
      this.rng = rng;
      this.used = new Set(state ? state.used : []);
      this.once = new Set(state ? state.once : []);
      this.last = state ? state.last : 0;   // the ply of their last remark
    }
    save() { return { used: [...this.used], once: [...this.once], last: this.last }; }

    /** A line not yet used this game, filled in, or null if none fits. */
    line(bank, key, info = {}, ok = () => true) {
      const all = (this.who[bank][key] || []).map((t, i) => [t, `${bank}.${key}.${i}`])
        .filter(([t]) => ok(t) && (!t.includes('{name}') || this.name));
      if (!all.length) return null;
      let fresh = all.filter(([, id]) => !this.used.has(id));
      if (!fresh.length) { for (const [, id] of all) this.used.delete(id); fresh = all; }
      const [t, id] = fresh[Math.floor(this.rng() * fresh.length)];
      this.used.add(id);
      return t.replace(/\{name\}/g, this.name).replace(/\{(piece|opening)\}/g, (_, k) => info[k] || '')
        .replace(/\{(PIECE|OPENING)\}/g, (_, k) => (info[k.toLowerCase()] || '').toUpperCase());
    }

    /** The first words. last: how the previous game with this player went ('w' if the player won). */
    hello(met) {
      if (!met) return this.line('lines', 'hello');
      const key = met.last === 'w' ? 'lostLast' : met.last === 'l' ? 'wonLast' : 'again';
      return this.line('lines', this.rng() < 0.6 ? key : 'again');
    }

    /** A remark for the player's turn, or null to say nothing. */
    remark(chess, human, extra) {
      const ply = chess.history().length, since = ply - this.last;
      const { out, info } = events(chess, human, extra);
      for (const [key, chance] of CHANCE) {
        if (!out.has(key) || (ONCE.has(key) && this.once.has(key))) continue;
        if (since < GAP_PLIES && !LOUD.has(key)) continue;
        if (ONCE.has(key)) this.once.add(key);
        if (this.rng() >= chance) continue;
        const text = this.line('lines', key, { piece: info[key], opening: info.opening });
        if (text) { this.last = ply; return text; }
      }
      if (since >= QUIET_PLIES && this.rng() < 0.4) {
        this.last = ply;
        return this.line('lines', 'chat');
      }
      return null;
    }

    /** What they say when the game ends. result: { winner, reason }. */
    farewell(result, human) {
      if (!result.winner) return this.line('lines', 'draw');
      if (result.winner !== human && result.reason === 'resign') return this.line('lines', 'youResign');
      const key = result.winner === human ? 'youWin' : 'iWin';
      const mate = result.reason === 'checkmate';
      return this.line('lines', key, {}, (t) => mate || !/mate|my king/i.test(t)) || this.line('says', 'gg');
    }
    answer(key) { return this.line('says', key); }
    say(key) { return this.line('lines', key); }
  }

  /** Which three replies to offer: by the stage of the game, moving on past ones just used. */
  function replyKeys(stage, usedKeys = []) {
    const pool = stage === 'start' ? ['hi', 'luck', 'boast', 'joke'] : stage === 'end' ? ['gg', 'wow', 'joke', 'tip'] : ['nice', 'joke', 'oops', 'wow', 'tip'];
    const fresh = pool.filter((k) => !usedKeys.includes(k));
    const old = pool.filter((k) => usedKeys.includes(k)).sort((a, b) => usedKeys.lastIndexOf(a) - usedKeys.lastIndexOf(b));
    return [...fresh, ...old].slice(0, 3);
  }

  const API = { events, Talk, replyKeys };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Chat = API;
})(typeof window !== 'undefined' ? window : globalThis);

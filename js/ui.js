/* Parlor Chess: the board, the screens, and the flow of a game. */
'use strict';
(function () {
  const { Chess } = window.ChessJS;
  const CE = window.ChessEngine;
  const $ = (id) => document.getElementById(id);

  const SAVE_KEY = 'parlor_chess_game_v1';
  const PREFS_KEY = 'parlor_chess_prefs_v1';
  const RATING_KEY = 'parlor_chess_rating_v1';  // before players: the one rating
  const PLAYERS_KEY = 'parlor_chess_players_v1';
  const NAME_MAX = 24;
  const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const FILES = 'abcdefgh';
  const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const ANIM_MS = 210;
  const SPIN_MS = 520;
  // Browsers before 2021 (iOS 14.4 and older) lack the separate translate
  // property. They position pieces with transform and skip the piece effects.
  const HAS_TRANSLATE = !!(window.CSS && CSS.supports && CSS.supports('translate', '1px 1px'));
  if (!HAS_TRANSLATE) document.documentElement.classList.add('no-translate');
  function setPos(el, x, y) {
    if (HAS_TRANSLATE) el.style.translate = `${x}% ${y}%`;
    else el.style.transform = `translate(${x}%, ${y}%)`;
  }
  const reducedMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // Quotes and brackets are escaped too, so the result is safe inside a
  // style="" attribute as well as in a stylesheet.
  const pieceUrl = (code) => `url('data:image/svg+xml;utf8,${encodeURIComponent(window.PIECE_SVG[code])
    .replace(/['()]/g, (c) => '%' + c.charCodeAt(0).toString(16))}')`;
  const code = (p) => p.color + p.type.toUpperCase();
  const other = (c) => (c === 'w' ? 'b' : 'w');
  const colorName = (c) => (c === 'w' ? 'White' : 'Black');
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const icon = (name) => `<svg class="ic" aria-hidden="true"><use href="#i-${name}"/></svg>`;

  function load(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } }
  function store(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; } }
  function drop(key) { try { localStorage.removeItem(key); } catch (e) { /* storage unavailable */ } }

  /* ================= STATE ================= */
  // Settings saved for the whole device: sound on or off, and the starting
  // settings for a new player. Each player keeps their own copy of the rest.
  const DEFAULT_PREFS = {
    mode: 'computer', char: 'biscuit', chat: true, opp: CE.DEFAULT_RATING, kind: 'rated', color: 'w', theme: 'walnut', muted: false,
    clock: 'none', evalBar: false, dots: true, autoFlip: false, fen: '',
  };
  const devicePrefs = Object.assign({}, DEFAULT_PREFS, load(PREFS_KEY) || {});
  if (devicePrefs.level && !(load(PREFS_KEY) || {}).opp) devicePrefs.opp = CE.ratingOfLevel(devicePrefs.level);
  if (!load(PREFS_KEY) || 'char' in load(PREFS_KEY)) { /* new here, or already choosing characters */ } else devicePrefs.char = null;
  SFX.setMuted(!!devicePrefs.muted);

  /* ================= PLAYERS ================= */
  // Several people can share one device. Each player has a name, a rating with
  // its history, their own settings and their own saved game.
  //   { current: id, players: [{ id, name, rating, prefs, created }] }
  const newId = () => 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
  const saveKeyFor = (id) => `${SAVE_KEY}:${id}`;
  function loadRoster() {
    const r = load(PLAYERS_KEY);
    if (r && Array.isArray(r.players) && r.players.length) {
      for (const p of r.players) {
        p.rating = Object.assign(Rating.fresh(), p.rating || {});
        p.prefs = p.prefs || {};
        p.name = String(p.name || 'Player').slice(0, NAME_MAX);
      }
      if (!r.players.some((p) => p.id === r.current)) r.current = r.players[0].id;
      return r;
    }
    // First run, or coming from the version with one rating: that rating, the
    // saved game and the settings become the first player's.
    const id = newId();
    const roster = { current: id, players: [{
      id, name: 'Player 1', created: Date.now(),
      rating: Object.assign(Rating.fresh(), load(RATING_KEY) || {}),
      prefs: Object.assign({}, devicePrefs),
    }] };
    const oldGame = load(SAVE_KEY);
    if (oldGame) store(saveKeyFor(id), oldGame);
    store(PLAYERS_KEY, roster);
    return roster;
  }
  let roster = loadRoster();
  const playerById = (id) => roster.players.find((p) => p.id === id);
  const me = () => playerById(roster.current);
  function saveRoster() { store(PLAYERS_KEY, roster); }
  let prefs = playerPrefs(me());
  function playerPrefs(p) {
    const o = Object.assign({}, DEFAULT_PREFS, p.prefs);
    if (!(p.prefs && p.prefs.opp) && o.level) o.opp = CE.ratingOfLevel(o.level); // settings from when there were ten levels
    if (p.prefs && (p.prefs.opp || p.prefs.level) && !('char' in p.prefs)) o.char = null; // settings from before there were characters
    if (o.char && !Characters.byId(o.char)) o.char = null;
    delete o.level;
    o.opp = CE.clampRating(o.opp);
    o.muted = !!devicePrefs.muted;
    return o;
  }
  function savePrefs() {
    const own = Object.assign({}, prefs); delete own.muted;
    me().prefs = own;
    saveRoster();
  }
  const possessive = (name) => (/s$/i.test(name) ? `${name}'` : `${name}'s`);
  function initialOf(name) { const m = /\S/u.exec(String(name)); return m ? m[0].toUpperCase() : '?'; }
  function hueOf(id) { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; }
  const avatarHTML = (p, cls = '') => `<span class="pl-avatar ${cls}" style="--h:${hueOf(p.id)}">${esc(initialOf(p.name))}</span>`;

  let game = null;          // see startGame
  let selected = null;      // square of the selected piece
  let targets = [];         // legal destination squares for it
  let drag = null;          // pointer drag in progress
  let pieceEls = new Map(); // square -> piece element
  let thinking = false;     // computer is choosing a move
  let thinkToken = 0;
  let hint = null;          // { from, to, san }
  let hintBusy = false;
  let drawBusy = false;
  let animating = false;
  let viewPly = null;       // null: the live game. A number: reviewing that many moves in.
  let clockSince = 0;       // when the running clock last started counting
  let evalToken = 0;
  let spinning = false;     // the board is turning around
  let freshCapture = null;  // { ply, color, type, t }: a capture just made, so its icon can pop in
  let movesShown = 0;       // moves in the list at the last redraw
  let lastStatus = '';
  let drill = null;         // trying again at a mistake: see "MISTAKES TO TRY AGAIN"

  /* ================= YOUR RATING ================= */
  // A rated game has no hints, take-backs or evaluation bar, and leaving it
  // unfinished counts as a loss. Otherwise a player could dodge every defeat,
  // and the players' list would mean little.
  /** Why the current game will not count, or null if it is rated. */
  function unratedReason(g = game) {
    if (g.mode !== 'computer') return 'two-player games are not rated';
    if (g.startFen !== START_FEN) return 'it started from a custom position';
    if (g.kind !== 'rated') return 'this was a practice game';
    return null;
  }
  function recordRating() {
    if (!game || !game.result || game.ratingDone) return;
    game.ratingDone = true;
    if (foe()) remember(playerById(game.playerId), game.char, !game.result.winner ? 'd' : game.result.winner === game.human ? 'w' : 'l', !unratedReason() && humanMoves() > 0);
    const reason = unratedReason();
    const myMoves = game.chess.history({ verbose: true }).filter((m) => m.color === game.human).length;
    if (reason) { game.ratingNote = { unrated: reason }; return; }
    if (myMoves === 0) { game.ratingNote = { unrated: 'the game ended before your first move' }; return; }
    const r = game.result;
    const score = !r.winner ? 0.5 : r.winner === game.human ? 1 : 0;
    const player = playerById(game.playerId);
    if (!player) { game.ratingNote = { unrated: 'that player was removed' }; return; }
    const before = player.rating.r;
    rate(player, game.opp, score, game.human, r.reason, game.char);
    game.ratingNote = { before: Math.round(before), after: Math.round(player.rating.r), provisional: Rating.isProvisional(player.rating), name: player.name };
  }
  /** A character remembers how games with each player went. Only rated ones are counted. */
  function remember(player, char, outcome, rated) {
    if (!player) return;
    player.met = player.met || {};
    const m = player.met[char] || (player.met[char] = { w: 0, l: 0, d: 0 });
    m.last = outcome;
    if (rated && outcome === 'w' && !m.w && game) game.newStar = true;
    if (rated) m[outcome]++;
    saveRoster();
  }
  function rate(player, opp, score, color, reason, char) {
    const who = Characters.byId(char);
    player.rating = Rating.update(player.rating, opp, score, { levelName: who ? who.name : CE.opponentFor(opp).name, color, reason });
    saveRoster();
  }
  /** A saved game, read into today's form (older saves had levels and could turn unrated midway). */
  function readSave(data) {
    if (!data || !Array.isArray(data.moves) || data.result) return null;
    const assisted = data.assisted && (data.assisted.hint || data.assisted.takeback);
    const d = Object.assign({}, data);
    d.opp = CE.clampRating(data.opp || CE.ratingOfLevel(data.level));
    d.kind = data.kind || (assisted || (data.opts && data.opts.evalBar) ? 'practice' : 'rated');
    d.startFen = data.startFen || START_FEN;
    const first = d.startFen.split(' ')[1];
    const mine = d.moves.filter((_, i) => (i % 2 === 0) === (first === (data.human || 'w'))).length;
    d.countsIfLeft = mine > 0 && !unratedReason(d);
    return d;
  }

  function ratingText(rt) {
    return rt.games ? `${Math.round(rt.r)}${Rating.isProvisional(rt) ? '?' : ''}` : '–';
  }
  function renderRatingCard() {
    const slot = $('rating-slot');
    const p = me(), rt = p.rating, n = rt.games;
    let value;
    if (!n) value = '<div class="rc-sub">No rating yet. Rated games against the computer earn one.</div><button class="link-btn new-here" id="learn-link">New to chess? Take a lesson</button>';
    else {
      const last = rt.history[0];
      const delta = last ? last.after - last.before : 0;
      value = `<div class="rc-value">${Math.round(rt.r)}${Rating.isProvisional(rt) ? '<span class="rc-q" title="Provisional: fewer than ten rated games">?</span>' : ''}
        ${delta ? `<span class="rc-delta ${delta > 0 ? 'up' : 'down'}">${delta > 0 ? '▲' : '▼'} ${Math.abs(delta)}</span>` : ''}</div>
        <div class="rc-sub">${n} rated game${n === 1 ? '' : 's'}${Rating.isProvisional(rt) ? ` · settles after ${Rating.PROVISIONAL_GAMES}` : ''}</div>`;
    }
    slot.innerHTML = `<div class="rating-card">
      ${avatarHTML(p, 'big')}
      <div class="rc-main"><div class="rc-label">Playing as</div><div class="rc-name">${esc(p.name)}</div>${value}</div>
      <div class="rc-buttons">
        <button class="btn btn-ghost" id="players-btn" title="Switch, add or rename players">${icon('people')} Players</button>
        ${n ? '<button class="btn btn-ghost" id="rating-hist-btn">History</button>' : ''}
      </div></div>`;
    $('players-btn').addEventListener('click', () => { SFX.click(); showPlayers(); });
    if ($('learn-link')) $('learn-link').addEventListener('click', () => { SFX.click(); showLessons(); });
    if (n) $('rating-hist-btn').addEventListener('click', showRatingHistory);
  }

  /** The players on this device, best rating first: a switcher and a leaderboard. */
  function showPlayers(note) {
    const rated = roster.players.filter((p) => p.rating.games).sort((a, b) => b.rating.r - a.rating.r);
    const unrated = roster.players.filter((p) => !p.rating.games).sort((a, b) => (a.created || 0) - (b.created || 0));
    const rows = [...rated, ...unrated].map((p) => {
      const rank = p.rating.games ? rated.indexOf(p) + 1 : '';
      const cur = p.id === roster.current;
      return `<li class="roster-row${cur ? ' current' : ''}">
        <span class="rr-rank">${rank}</span>${avatarHTML(p)}
        <span class="rr-name">${esc(p.name)}<i>${p.rating.games ? `${p.rating.games} game${p.rating.games === 1 ? '' : 's'}` : 'no games yet'}</i></span>
        <span class="rr-rating">${ratingText(p.rating)}</span>
        ${cur ? '<span class="rr-tag">Playing</span>' : `<button class="btn btn-primary rr-play" data-play="${p.id}">Play</button>`}
        <button class="icon-btn rr-edit" data-edit="${p.id}" title="Rename or remove ${esc(p.name)}" aria-label="Rename or remove ${esc(p.name)}">${icon('pencil')}</button>
      </li>`;
    }).join('');
    openModal(`
      <h2>Players</h2>
      <div class="sub">Each player keeps their own rating, history, settings and saved game on this device.</div>
      <ol class="roster">${rows}</ol>
      <form class="add-player" id="add-form">
        <input id="new-name" maxlength="${NAME_MAX}" placeholder="New player's name" autocomplete="off" enterkeyhint="done">
        <button class="btn btn-primary" type="submit">Add</button>
      </form>
      <div class="field-note" id="players-note">${note ? esc(note) : ''}</div>
      <div class="modal-buttons"><button class="btn btn-ghost" id="m-close">Done</button></div>`);
    $('m-close').addEventListener('click', closeModal);
    for (const b of document.querySelectorAll('[data-play]')) b.addEventListener('click', () => switchPlayer(b.dataset.play));
    for (const b of document.querySelectorAll('[data-edit]')) b.addEventListener('click', () => editPlayer(b.dataset.edit));
    $('add-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = $('new-name').value.trim().slice(0, NAME_MAX);
      if (!name) { $('players-note').textContent = 'Type a name first.'; $('new-name').focus(); return; }
      if (roster.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
        $('players-note').textContent = `There is already a player called ${name}.`; return;
      }
      const p = { id: newId(), name, created: Date.now(), rating: Rating.fresh(), prefs: Object.assign({}, me().prefs, { fen: '' }) };
      roster.players.push(p);
      SFX.click();
      switchPlayer(p.id);
    });
  }

  function switchPlayer(id) {
    if (!playerById(id)) return;
    roster.current = id;
    saveRoster();
    prefs = playerPrefs(me());
    SFX.click();
    closeModal();
    renderSetup();
    toast(`Playing as ${me().name}.`);
  }

  function editPlayer(id) {
    const p = playerById(id);
    if (!p) return;
    SFX.click();
    const only = roster.players.length === 1;
    openModal(`
      <h2>${esc(p.name)}</h2>
      <form class="add-player" id="rename-form">
        <input id="rename" maxlength="${NAME_MAX}" value="${esc(p.name)}" autocomplete="off" aria-label="Name">
        <button class="btn btn-primary" type="submit">Rename</button>
      </form>
      <div class="field-note" id="rename-note"></div>
      <div class="modal-buttons">
        <button class="btn btn-ghost" id="m-back">Back</button>
        ${only ? '' : '<button class="btn btn-danger" id="m-remove">Remove player</button>'}
      </div>`);
    $('m-back').addEventListener('click', () => showPlayers());
    $('rename-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = $('rename').value.trim().slice(0, NAME_MAX);
      if (!name) { $('rename-note').textContent = 'A name cannot be empty.'; return; }
      if (roster.players.some((q) => q.id !== id && q.name.toLowerCase() === name.toLowerCase())) {
        $('rename-note').textContent = `There is already a player called ${name}.`; return;
      }
      p.name = name;
      saveRoster();
      renderSetup();
      showPlayers();
    });
    if (!only) $('m-remove').addEventListener('click', () => {
      openModal(`<h2>Remove ${esc(p.name)}?</h2>
        <div class="sub">This deletes ${esc(possessive(p.name))} rating, history and saved game on this device. It cannot be undone.</div>
        <div class="modal-buttons"><button class="btn btn-ghost" id="m-no">Keep</button><button class="btn btn-danger" id="m-yes">Remove</button></div>`);
      $('m-no').addEventListener('click', () => editPlayer(id));
      $('m-yes').addEventListener('click', () => {
        roster.players = roster.players.filter((q) => q.id !== id);
        drop(saveKeyFor(id));
        if (roster.current === id) { roster.current = roster.players[0].id; prefs = playerPrefs(me()); }
        saveRoster();
        renderSetup();
        showPlayers(`${p.name} was removed.`);
      });
    });
  }
  function showRatingHistory() {
    SFX.click();
    const p = me(), rating = p.rating;
    const rows = rating.history.slice(0, 60).map((h) => {
      const d = new Date(h.date);
      const res = h.score === 1 ? '<span class="w">Won</span>' : h.score === 0 ? '<span class="l">Lost</span>' : '<span class="d">Draw</span>';
      const ch = h.after - h.before;
      return `<tr><td>${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</td><td>${esc(h.levelName || 'Computer')} <i>${h.opp}</i></td><td>${res}</td><td class="num">${h.after} <i class="${ch >= 0 ? 'up' : 'down'}">${ch >= 0 ? '+' : ''}${ch}</i></td></tr>`;
    }).join('');
    openModal(`
      <h2>${esc(possessive(p.name))} rating</h2>
      <div class="sub">${Math.round(rating.r)}${Rating.isProvisional(rating) ? ' (provisional)' : ''} after ${rating.games} rated game${rating.games === 1 ? '' : 's'}.
        It is measured against the computer levels' approximate ratings, so treat it as a guide.</div>
      <div class="hist-wrap"><table class="hist"><thead><tr><th>Date</th><th>Opponent</th><th>Result</th><th>Rating</th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="modal-buttons">
        <button class="btn btn-ghost" id="m-reset">Start over</button>
        <button class="btn btn-primary" id="m-close">Close</button>
      </div>`);
    $('m-close').addEventListener('click', closeModal);
    $('m-reset').addEventListener('click', () => {
      openModal(`<h2>Start ${esc(possessive(p.name))} rating over?</h2><div class="sub">This deletes ${esc(possessive(p.name))} rating and its history on this device.</div>
        <div class="modal-buttons"><button class="btn btn-ghost" id="m-no">Keep it</button><button class="btn btn-danger" id="m-yes">Start over</button></div>`);
      $('m-no').addEventListener('click', showRatingHistory);
      $('m-yes').addEventListener('click', () => { p.rating = Rating.fresh(); saveRoster(); closeModal(); renderSetup(); });
    });
  }

  /* ================= ENGINE ================= */
  let engineOk = null;      // null: starting, true: ready, false: unavailable
  const engine = new CE.EngineClient({ createWorker: CE.createBrowserWorker, Chess });
  engine.ready.then(() => { engineOk = true; renderSetup(); if (game) { renderAll(); requestEval(); } })
    .catch((e) => {
      engineOk = false;
      console.warn('Engine unavailable:', e && e.message);
      if (prefs.mode === 'computer') prefs.mode = 'friend';
      renderSetup();
      if (game) renderAll();
    });

  /* ================= MAIA (the human-style levels) ================= */
  // The single-file build embeds each model and the worker code in the page;
  // the website loads them from files.
  function loadMaiaModel(name) {
    const el = document.getElementById('model-' + name);
    if (el) {
      const bin = atob(el.textContent.trim());
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return Promise.resolve(bytes.buffer);
    }
    return fetch(`vendor/maia/${name}.bin`).then((r) => {
      if (!r.ok) throw new Error(`could not load ${name} (${r.status})`);
      return r.arrayBuffer();
    });
  }
  function createMaiaWorker() {
    if (typeof Worker === 'undefined') return null;
    const src = document.getElementById('maia-src');
    if (src) return new Worker(URL.createObjectURL(new Blob([src.textContent], { type: 'text/javascript' })));
    return new Worker('js/maia.js');
  }
  const maia = new Maia.MaiaClient({ loadModel: loadMaiaModel, createWorker: createMaiaWorker });
  let maiaBroken = false;   // a model failed to load: Stockfish stands in for this session

  /** Every position of the game so far, as FEN strings, oldest first. */
  function gameFens() {
    const c = new Chess(game.startFen);
    const fens = [c.fen()];
    for (const m of game.chess.history({ verbose: true })) { c.move(m.san); fens.push(c.fen()); }
    return fens;
  }

  /** Characters have openings they like. While the game follows one, they usually play it. */
  function bookMove() {
    if (!foe() || game.startFen !== START_FEN || Math.random() < 0.12) return null;
    const played = game.chess.history();
    const next = foe().book[other(game.human)].map((l) => l.split(' ')).filter((l) => l.length > played.length && played.every((m, i) => m === l[i])).map((l) => l[played.length]);
    const san = next[Math.floor(Math.random() * next.length)];
    const m = san && game.chess.moves({ verbose: true }).find((x) => x.san === san);
    return m ? { from: m.from, to: m.to } : null;
  }

  /** A move from Maia, or null if this rating is above its range (or it is unavailable). */
  async function maiaMove(opp) {
    const mix = CE.maiaMix(opp);
    if (!mix || maiaBroken) return null;
    try {
      const m = await maia.play(mix, gameFens(), game.chess.moves({ verbose: true }));
      return { from: m.from, to: m.to, promotion: m.promotion };
    } catch (e) {
      maiaBroken = true;
      console.warn('Maia unavailable:', e && e.message);
      toast('The human-style opponent could not load here, so Stockfish is playing instead.');
      return null;
    }
  }

  /* ================= SETUP SCREEN ================= */
  const SEGS = { 'seg-mode': 'mode', 'seg-color': 'color', 'seg-kind': 'kind', 'seg-theme': 'theme', 'seg-clock': 'clock' };
  $('human-top').textContent = CE.HUMAN_TOP;
  $('lessons-btn').addEventListener('click', (e) => { e.stopPropagation(); SFX.click(); showLessons(); });

  function renderSetup() {
    for (const [id, key] of Object.entries(SEGS)) {
      for (const b of $(id).querySelectorAll('button')) {
        const on = b.dataset.v === prefs[key];
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on);
      }
    }
    const computerBtn = document.querySelector('#seg-mode button[data-v="computer"]');
    computerBtn.disabled = engineOk === false;
    const note = $('engine-note');
    if (engineOk === false) {
      note.textContent = 'This browser would not start the computer opponent. You can still play a friend on this device. Opening the game from its website link usually fixes this.';
      note.classList.remove('hidden');
    } else note.classList.add('hidden');
    const isComputer = prefs.mode === 'computer' && engineOk !== false;
    $('level-field').classList.toggle('hidden', !isComputer && engineOk !== false);
    $('color-field').classList.toggle('hidden', !isComputer);
    $('kind-field').classList.toggle('hidden', !isComputer);
    $('autoflip-row').classList.toggle('hidden', isComputer);
    // who to play: one of the characters, or the plain computer at any rating
    const who = Characters.byId(prefs.char);
    for (const b of $('cast').children) {
      const on = (b.dataset.c || null) === (prefs.char || null);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on);
      const met = b.dataset.c && me().met && me().met[b.dataset.c];
      b.classList.toggle('beaten', !!(met && met.w));
    }
    $('any-rating').classList.toggle('hidden', !!who);
    $('char-card').classList.toggle('hidden', !who);
    if (who) {
      const met = (me().met || {})[who.id];
      const score = met && met.w + met.l + met.d ? `You: ${met.w} won, ${met.l} lost${met.d ? `, ${met.d} drawn` : ''}` : 'You have not played a rated game yet.';
      $('char-card').innerHTML = `<b>${esc(who.name)} ${esc(who.kind)}</b> <span class="cc-rating">${esc(CE.opponentFor(who.rating).label)}</span>
        <div>${esc(who.about)}</div><div class="cc-score">${score}</div>`;
    }
    $('opt-chat').checked = !!prefs.chat;
    $('chat-row').classList.toggle('hidden', !isComputer);
    // the computer's rating
    const O = CE.opponentFor(prefs.opp);
    $('opp').value = O.rating;
    $('opp').disabled = $('opp-num').disabled = engineOk === false;
    $('opp').style.setProperty('--fill', (O.rating - CE.MIN_RATING) / (CE.MAX_RATING - CE.MIN_RATING));
    if (document.activeElement !== $('opp-num')) $('opp-num').value = O.rating;
    $('level-readout').textContent = who ? '' : O.name;
    $('level-blurb').innerHTML = `${esc(O.about)} <i>${esc(O.style)}.</i>`;
    const mine = me().rating, same = Math.round(mine.r) === O.rating;
    $('match-btn').classList.toggle('hidden', !mine.games || same);
    $('match-btn').lastElementChild.textContent = `Match mine, ${Math.round(mine.r)}`;
    // rated or practice
    const custom = !!prefs.fen, rated = isComputer && prefs.kind === 'rated' && !custom;
    $('kind-help').textContent = prefs.kind === 'rated'
      ? 'Counts toward your rating. No hints or take-backs, and leaving early is a loss.'
      : 'Hints and take-backs allowed. Your rating stays the same.';
    $('eval-row').classList.toggle('hidden', rated);
    $('opt-eval').checked = !!prefs.evalBar;
    $('opt-dots').checked = !!prefs.dots;
    $('opt-autoflip').checked = !!prefs.autoFlip;
    if (document.activeElement !== $('opt-fen')) $('opt-fen').value = prefs.fen || '';
    renderResume();
    renderRatingCard();
    $('rated-note').innerHTML = !isComputer ? 'Two players, one device. Not rated.'
      : custom ? 'Not rated, because it starts from a custom position.'
      : `${rated ? '<b>Rated</b>' : 'Practice'} against ${esc(who ? who.name : O.name)}, ${esc(who ? CE.opponentFor(who.rating).label : O.label)}`;
  }

  for (const [id, key] of Object.entries(SEGS)) {
    $(id).addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      prefs[key] = b.dataset.v;
      savePrefs();
      SFX.click();
      renderSetup();
    });
  }
  $('cast').innerHTML = Characters.CAST.map((c) => `<button data-c="${c.id}" title="${esc(c.name)} ${esc(c.kind)}">
      <span class="cast-face">${Faces.face(c.id)}<span class="cast-star">${icon('star')}</span></span><span class="cast-name">${esc(c.name)}</span><small>${c.rating >= CE.MAX_RATING ? 'Max' : c.rating}</small></button>`).join('')
    + `<button data-c="" title="The plain computer, at any rating you like"><span class="cast-face plain">${icon('cpu')}</span><span class="cast-name">Any</span><small>rating</small></button>`;
  $('cast').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || engineOk === false) return;
    prefs.char = b.dataset.c || null;
    savePrefs(); SFX.click(); renderSetup();
  });
  function setOpponent(r) { prefs.opp = CE.clampRating(r); savePrefs(); renderSetup(); }
  $('opp').addEventListener('input', (e) => setOpponent(e.target.value));
  // Typing: follow along once the number is in range, tidy it up on leaving the box.
  $('opp-num').addEventListener('input', (e) => {
    const r = +e.target.value;
    if (r >= CE.MIN_RATING && r <= CE.MAX_RATING) setOpponent(r);
  });
  $('opp-num').addEventListener('change', (e) => { if (e.target.value !== '') setOpponent(e.target.value); e.target.value = prefs.opp; });
  $('opp-num').addEventListener('focus', (e) => e.target.select());
  $('opp-num').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
  $('match-btn').addEventListener('click', () => { SFX.click(); setOpponent(me().rating.r); });
  for (const [id, key] of [['opt-eval', 'evalBar'], ['opt-dots', 'dots'], ['opt-chat', 'chat'], ['opt-autoflip', 'autoFlip']]) {
    $(id).addEventListener('change', (e) => { prefs[key] = e.target.checked; savePrefs(); renderSetup(); });
  }
  $('opt-fen').addEventListener('input', (e) => { prefs.fen = e.target.value.trim(); savePrefs(); $('fen-note').classList.add('hidden'); renderSetup(); });
  for (const el of document.querySelectorAll('.mini-piece')) el.style.backgroundImage = pieceUrl(el.dataset.p);
  document.querySelector('.emblem').style.backgroundImage = pieceUrl('wN');

  function parseClock(v) {
    const m = /^(\d+)\+(\d+)$/.exec(v || '');
    return m ? { base: +m[1] * 60000, inc: +m[2] * 1000 } : null;
  }

  $('start-btn').addEventListener('click', () => {
    SFX.click();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); // a rating still being typed
    const saved = readSave(load(saveKeyFor(roster.current)));
    if (saved && saved.moves.length) leaveSaved(saved, startFromSettings); else startFromSettings();
  });
  function startFromSettings() {
    let startFen = START_FEN;
    if (prefs.fen) {
      try { startFen = new Chess(prefs.fen).fen(); }
      catch (e) {
        $('more-options').open = true;
        $('fen-note').textContent = `That position could not be read: ${e.message}`;
        $('fen-note').classList.remove('hidden');
        return;
      }
    }
    const mode = prefs.mode === 'computer' && engineOk !== false ? 'computer' : 'friend';
    const human = mode === 'computer' ? (prefs.color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : prefs.color) : 'w';
    const clock = parseClock(prefs.clock);
    startGame({
      mode, opp: prefs.opp, char: prefs.char, kind: prefs.kind, human, orientation: mode === 'friend' && prefs.autoFlip ? startFen.split(' ')[1] : human,
      theme: prefs.theme, startFen, moves: [],
      clock: clock ? { base: clock.base, inc: clock.inc, w: clock.base, b: clock.base } : null,
      opts: { evalBar: !!prefs.evalBar, dots: !!prefs.dots, autoFlip: !!prefs.autoFlip },
    });
  }

  /** Ask before a game in progress is given up. A rated one is scored as a loss. */
  function leaveSaved(saved, then) {
    const p = me();
    openModal(`<h2>You have a game in progress</h2>
      <div class="sub">${saved.countsIfLeft ? 'It is rated, so giving it up counts as a loss.' : 'It is not rated. Giving it up deletes it.'}</div>
      <div class="modal-buttons">
        <button class="btn btn-ghost" id="m-give">Give it up</button>
        <button class="btn btn-primary" id="m-back">Go back to it</button>
      </div><button class="link-btn" id="m-cancel">Cancel</button>`);
    $('m-cancel').addEventListener('click', closeModal);
    $('m-back').addEventListener('click', () => { SFX.click(); startGame(saved); });
    $('m-give').addEventListener('click', () => {
      SFX.click();
      drop(saveKeyFor(p.id));
      if (saved.countsIfLeft) {
        const before = Math.round(p.rating.r);
        rate(p, saved.opp, 0, saved.human, 'left', saved.char);
        if (saved.char) remember(p, saved.char, 'l', true);
        toast(`Counted as a loss. ${possessive(p.name)} rating: ${before} → ${Math.round(p.rating.r)}.`);
      }
      closeModal();
      renderSetup();
      if (then) then();
    });
  }

  function renderResume() {
    const slot = $('resume-slot');
    const data = readSave(load(saveKeyFor(roster.current)));
    if (!data) { slot.innerHTML = ''; return; }
    const O = CE.opponentFor(data.opp), ch = Characters.byId(data.char);
    const who = data.mode === 'computer' ? `${ch ? ch.name : O.name}, ${O.label}${data.countsIfLeft ? ' · Rated' : ''}` : 'With a friend';
    const n = Math.ceil(data.moves.length / 2);
    slot.innerHTML = `
      <div class="resume-card">
        <div class="resume-info">
          <div class="resume-title">Game in progress</div>
          <div class="resume-sub">${esc(who)} · ${n ? `move ${n}` : 'not started'}</div>
        </div>
        <button class="btn btn-primary" id="resume-btn">Resume</button>
        <button class="icon-btn" id="discard-btn" title="Give up this game" aria-label="Give up this game">${icon('x')}</button>
      </div>`;
    $('resume-btn').addEventListener('click', () => { SFX.click(); startGame(data); });
    $('discard-btn').addEventListener('click', () => {
      if (data.moves.length) leaveSaved(data); else { drop(saveKeyFor(roster.current)); renderResume(); }
    });
  }

  /* ================= GAME LIFECYCLE ================= */
  function startGame(cfg) {
    drill = null;
    engine.cancel();
    let chess;
    try { chess = new Chess(cfg.startFen || START_FEN); } catch (e) { chess = new Chess(); }
    for (const uci of cfg.moves || []) {
      try { chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch (e) { break; }
    }
    const opts = Object.assign({ evalBar: false, dots: true, autoFlip: false }, cfg.opts || {});
    game = {
      chess,
      startFen: cfg.startFen || START_FEN,
      mode: cfg.mode === 'lesson' ? 'lesson' : cfg.mode === 'computer' && engineOk !== false ? 'computer' : 'friend',
      opp: CE.clampRating(cfg.opp || CE.ratingOfLevel(cfg.level)),
      kind: cfg.kind || (cfg.assisted || opts.evalBar ? 'practice' : 'rated'),
      human: cfg.human || 'w',
      orientation: cfg.orientation || cfg.human || 'w',
      theme: cfg.theme || 'walnut',
      clock: cfg.clock ? Object.assign({}, cfg.clock) : null,
      opts,
      result: null,
      evalScore: null,
      ratingDone: false,
      playerId: roster.current,
      char: null, talk: null, chat: [], // see CHAT
      analysis: null,       // see runAnalysis
      drawAsked: -99,       // the ply of the last draw offer to the computer
    };
    if (unratedReason()) game.kind = 'practice';
    else opts.evalBar = false;
    const who = game.mode === 'computer' && Characters.byId(cfg.char);
    if (who) { game.char = who.id; game.opp = who.rating; }
    selected = null; targets = []; hint = null; thinking = false; viewPly = null;
    clockSince = Date.now();
    closeModal();
    $('setup-screen').classList.add('hidden');
    $('lessons-screen').classList.add('hidden');
    $('game-screen').classList.remove('hidden');
    $('game-screen').classList.toggle('in-lesson', game.mode === 'lesson');
    $('board').className = 'theme-' + game.theme;
    $('game-screen').classList.toggle('with-eval', opts.evalBar);
    $('evalbar').classList.toggle('hidden', !opts.evalBar);
    spinning = false;
    $('board').classList.remove('spin');
    freshCapture = null; movesShown = 0; lastStatus = '';
    buildSquares();
    syncPieces(true);
    engine.newGame();
    if (game.mode === 'computer' && !maiaBroken) for (const m of CE.maiaMix(game.opp) || []) maia.ensure(m.net).catch(() => {}); // load while the pieces are set out
    startChat(cfg.talk, cfg.chat);
    game.result = checkResult();
    game.ratingDone = !!game.result; // a finished position loaded from a save is not rated again
    save();
    renderAll();
    requestEval();
    maybeComputerMove();
  }

  function save() {
    if (!game || game.mode === 'lesson') return;
    if (game.result) { recordRating(); drop(saveKeyFor(game.playerId)); return; }
    store(saveKeyFor(game.playerId), {
      v: 3, mode: game.mode, opp: game.opp, kind: game.kind, human: game.human,
      orientation: game.orientation, theme: game.theme, startFen: game.startFen,
      moves: game.chess.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion || '')),
      clock: game.clock ? { base: game.clock.base, inc: game.clock.inc, w: liveClock('w'), b: liveClock('b') } : null,
      opts: game.opts,
      char: game.char, talk: game.talk ? game.talk.save() : null, chat: game.chat.slice(-30),
    });
  }

  function toSetup() {
    if (game && game.mode === 'lesson') { showLessons(); return; }
    cancelThinking();
    engine.cancel();
    closeModal();
    if (game && !game.result) save();
    game = null; drill = null;
    $('game-screen').classList.add('hidden');
    $('setup-screen').classList.remove('hidden');
    renderSetup();
  }

  function rematch() {
    if (!game) return;
    SFX.click();
    const human = game.mode === 'computer' ? other(game.human) : 'w';
    startGame({
      mode: game.mode, opp: game.opp, char: game.char, kind: game.kind, human,
      orientation: game.mode === 'computer' ? human : (game.opts.autoFlip ? game.startFen.split(' ')[1] : 'w'),
      theme: game.theme, startFen: game.startFen, moves: [],
      clock: game.clock ? { base: game.clock.base, inc: game.clock.inc, w: game.clock.base, b: game.clock.base } : null,
      opts: game.opts,
    });
  }

  /* ================= POSITION SHOWN ================= */
  let shownCache = { ply: -1, chess: null };
  /** A copy of the game after this many moves. */
  function replay(ply) {
    const c = new Chess(game.startFen);
    const hist = game.chess.history({ verbose: true });
    for (let i = 0; i < ply; i++) c.move(hist[i].san);
    return c;
  }
  /** The position on screen: the live game, an earlier one while reviewing, or a mistake being tried again. */
  function shown() {
    if (drill) return drill.chess;
    if (viewPly === null) return game.chess;
    if (shownCache.ply !== viewPly || shownCache.game !== game) shownCache = { ply: viewPly, chess: replay(viewPly), game };
    return shownCache.chess;
  }
  /** The position moves are made in. */
  const playing = () => (drill ? drill.chess : game.chess);
  function plies() { return game.chess.history().length; }

  /* ================= BOARD GEOMETRY ================= */
  function cellOf(sq) {
    const f = FILES.indexOf(sq[0]), r = +sq[1];
    return game.orientation === 'w' ? { col: f, row: 8 - r } : { col: 7 - f, row: r - 1 };
  }
  function squareAt(col, row) {
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    return game.orientation === 'w' ? FILES[col] + (8 - row) : FILES[7 - col] + (row + 1);
  }
  function squareFromPoint(x, y) {
    const r = $('board').getBoundingClientRect();
    return squareAt(Math.floor(((x - r.left) / r.width) * 8), Math.floor(((y - r.top) / r.height) * 8));
  }
  function place(el, sq) {
    const { col, row } = cellOf(sq);
    // The individual translate property positions the piece, which leaves
    // transform, scale and rotate free for lifting, shaking and toppling.
    setPos(el, col * 100, row * 100);
  }

  function buildSquares() {
    const host = $('squares');
    host.innerHTML = '';
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const sq = squareAt(col, row);
        const f = FILES.indexOf(sq[0]), r = +sq[1];
        const div = document.createElement('div');
        div.className = 'sq ' + ((f + r) % 2 === 1 ? 'd' : 'l');
        div.dataset.sq = sq;
        if (col === 0) div.insertAdjacentHTML('beforeend', `<span class="coord rank">${r}</span>`);
        if (row === 7) div.insertAdjacentHTML('beforeend', `<span class="coord file">${sq[0]}</span>`);
        host.appendChild(div);
      }
    }
  }

  function makePiece(p, sq) {
    const el = document.createElement('div');
    el.className = 'piece no-anim';
    el.style.backgroundImage = pieceUrl(code(p));
    el.dataset.p = code(p);
    place(el, sq);
    $('pieces').appendChild(el);
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('no-anim')));
    return el;
  }

  /** Redraw every piece from the shown position. With entrance, the pieces
   *  drop into place one rank after another, as at the start of a game. */
  function syncPieces(entrance) {
    $('pieces').innerHTML = '';
    pieceEls = new Map();
    const cascade = entrance && HAS_TRANSLATE && !reducedMotion();
    for (const rank of shown().board()) for (const p of rank) {
      if (!p) continue;
      const el = makePiece(p, p.square);
      if (cascade) {
        const { col, row } = cellOf(p.square);
        // Nearest ranks first, so the pieces seem to be set out from your side.
        el.style.animationDelay = `${(7 - row) * 45 + col * 12}ms`;
        el.classList.add('enter');
      }
      pieceEls.set(p.square, el);
    }
    if (cascade) setTimeout(() => { for (const el of $('pieces').children) el.classList.remove('enter'); }, 1000);
  }

  /** Slide the pieces for one move (including castling, en passant, promotion). */
  function animateMove(m) {
    const el = pieceEls.get(m.from);
    if (!el) { syncPieces(); return; }
    const capSq = m.flags.includes('e') ? m.to[0] + m.from[1] : m.to;
    const capEl = m.captured ? pieceEls.get(capSq) : null;
    if (capEl) {
      capEl.classList.add('captured');
      pieceEls.delete(capSq);
      setTimeout(() => capEl.remove(), ANIM_MS + 160);
    }
    pieceEls.delete(m.from);
    el.classList.remove('dragging');
    el.classList.add('moving');
    place(el, m.to);
    pieceEls.set(m.to, el);
    if (m.flags.includes('k') || m.flags.includes('q')) {
      const rank = m.from[1];
      const [rf, rt] = m.flags.includes('k') ? ['h' + rank, 'f' + rank] : ['a' + rank, 'd' + rank];
      const rook = pieceEls.get(rf);
      if (rook) {
        pieceEls.delete(rf); rook.classList.add('moving'); place(rook, rt); pieceEls.set(rt, rook);
        setTimeout(() => rook.classList.remove('moving'), ANIM_MS + 50);
      }
    }
    if (m.promotion) {
      setTimeout(() => {
        const c = m.color + m.promotion.toUpperCase();
        el.style.backgroundImage = pieceUrl(c);
        el.dataset.p = c;
      }, ANIM_MS * 0.6);
    }
    animating = true;
    setTimeout(() => {
      animating = false;
      el.classList.remove('moving');
      if (!game) return;
      // Safety net: if the elements ever disagree with the position, redraw.
      let ok = true, count = 0;
      for (const rank of shown().board()) for (const p of rank) {
        if (!p) continue;
        count++;
        const e = pieceEls.get(p.square);
        if (!e || e.dataset.p !== code(p)) ok = false;
      }
      if (!ok || count !== pieceEls.size) syncPieces();
    }, ANIM_MS + 50);
  }

  /* ================= RENDER ================= */
  function renderAll() {
    if (!game) return;
    $('game-screen').classList.toggle('reviewing', viewPly !== null);
    renderSquares();
    renderStrips();
    renderStatus();
    renderMoves();
    renderButtons();
    renderEval();
    drawArrow();
  }

  function kingSquare(c, color) {
    for (const rank of c.board()) for (const p of rank) if (p && p.type === 'k' && p.color === color) return p.square;
    return null;
  }

  function renderSquares() {
    const c = shown();
    const hist = c.history({ verbose: true });
    const last = hist[hist.length - 1];
    const checkSq = c.inCheck() ? kingSquare(c, c.turn()) : null;
    const targetSet = new Set(game.opts.dots ? targets : []);
    const live = viewPly === null || !!drill;
    const canMove = canHumanMove();
    for (const div of $('squares').children) {
      const sq = div.dataset.sq;
      div.classList.toggle('last-from', !!last && sq === last.from);
      div.classList.toggle('last-to', !!last && sq === last.to);
      div.classList.toggle('sel', sq === selected);
      const p = canMove ? c.get(sq) : null;
      div.classList.toggle('grab', !!p && p.color === c.turn());
      div.classList.toggle('check', sq === checkSq);
      div.classList.toggle('target', targetSet.has(sq));
      div.classList.toggle('capture', targetSet.has(sq) && !!c.get(sq));
    }
    // The selected piece lifts. When a game is won, the loser's king topples
    // and the winner's glows.
    const r = game.result;
    const loser = live && !drill && r && r.winner ? other(r.winner) : null;
    // The topple plays once. A redraw after that (a flip, say) shows the king already down.
    if (!loser) game.endAt = null;
    else if (!game.endAt) game.endAt = Date.now();
    const still = !!loser && Date.now() - game.endAt > 1500;
    for (const [sq, el] of pieceEls) {
      el.classList.toggle('still', still);
      el.classList.toggle('lifted', live && sq === selected);
      el.classList.toggle('fallen', !!loser && el.dataset.p === loser + 'K');
      el.classList.toggle('victor', !!loser && el.dataset.p === r.winner + 'K');
    }
  }

  function material(c) {
    const m = { w: 0, b: 0 };
    for (const rank of c.board()) for (const p of rank) if (p) m[p.color] += VALUE[p.type];
    return m;
  }

  /* ---- clocks ---- */
  function clockRunning() { return !!(game && game.clock && !game.result && plies() >= 2); }
  function liveClock(color) {
    if (!game.clock) return 0;
    let t = game.clock[color];
    if (clockRunning() && game.chess.turn() === color) t -= Date.now() - clockSince;
    return Math.max(0, t);
  }
  function fmtClock(ms) {
    if (ms < 10000) return (Math.floor(ms / 100) / 10).toFixed(1);
    const s = Math.ceil(ms / 1000);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + ':' + String(sec).padStart(2, '0');
  }
  function renderClocks() {
    if (!game || !game.clock) return;
    for (const el of document.querySelectorAll('.clock')) {
      const color = el.dataset.c;
      const t = liveClock(color);
      el.textContent = fmtClock(t);
      const running = clockRunning() && game.chess.turn() === color;
      el.classList.toggle('running', running);
      el.classList.toggle('low', t < 20000 && !!game.clock && game.clock.base >= 60000);
      el.classList.toggle('flagged', t <= 0);
    }
  }
  setInterval(() => {
    if (!game || !game.clock) return;
    renderClocks();
    if (clockRunning() && liveClock(game.chess.turn()) <= 0) onFlag(game.chess.turn());
  }, 100);

  /** Can this side still checkmate with what it has? (A simplified FIDE rule.) */
  function canMate(color) {
    const counts = { p: 0, n: 0, b: 0, r: 0, q: 0 };
    for (const rank of game.chess.board()) for (const p of rank) if (p && p.color === color && p.type !== 'k') counts[p.type]++;
    return counts.p + counts.r + counts.q > 0 || counts.n + counts.b >= 2;
  }
  function onFlag(color) {
    if (!game || game.result) return;
    game.clock[color] = 0;
    cancelThinking();
    game.result = canMate(other(color)) ? { winner: other(color), reason: 'timeout' } : { reason: 'timeout-draw' };
    save();
    renderAll();
    announceResult();
  }

  /** The character across the board, or null for the plain computer or a friend. */
  const foe = () => (game && game.char ? Characters.byId(game.char) : null);
  /** Their name for a sentence: "Pip", "The computer" or "the computer". */
  const foeName = (start = true) => (foe() ? foe().name : start ? 'The computer' : 'the computer');
  function playerName() { const p = playerById(game.playerId); return p ? p.name : 'You'; }
  function stripHTML(color) {
    if (game.mode === 'lesson') return lessonStrip(color);
    const O = CE.opponentFor(game.opp);
    let name, sub;
    if (game.mode === 'computer') {
      if (color === game.human) { name = playerName(); sub = `Playing ${colorName(color)} · ${unratedReason() ? 'Practice' : 'Rated'}`; }
      else { name = foe() ? foe().name : 'Computer'; sub = `${O.label} · ${foe() ? foe().kind.replace(/^the /, '') : O.name}`; }
    } else { name = colorName(color); sub = ''; }
    const c = shown();
    // pieces this side has taken, grouped by kind, most valuable first
    const taken = c.history({ verbose: true }).filter((m) => m.color === color && m.captured).map((m) => m.captured);
    taken.sort((a, b) => VALUE[b] - VALUE[a] || a.localeCompare(b));
    // The piece just taken pops into the row.
    const f = freshCapture;
    let popType = f && f.color === color && f.ply === plies() && viewPly === null && Date.now() - f.t < 400 ? f.type : null;
    let caps = '', prev = null;
    for (const t of taken) {
      const pop = t === popType;
      if (pop) popType = null;
      caps += `<span class="cap${prev && prev !== t ? ' gap' : ''}${pop ? ' new' : ''}" style="background-image:${pieceUrl(other(color) + t.toUpperCase())}"></span>`;
      prev = t;
    }
    const mat = material(c);
    const adv = mat[color] - mat[other(color)];
    const isThinking = thinking && game.mode === 'computer' && color !== game.human;
    return `
      ${foe() && color !== game.human ? `<span class="ps-avatar has-face">${Faces.face(game.char)}</span>` : `<span class="ps-avatar" style="background-image:${pieceUrl(color + 'K')}"></span>`}
      <span class="ps-text"><div class="ps-name">${esc(name)}${isThinking ? '<span class="thinking"><i></i><i></i><i></i></span>' : ''}</div>${sub ? `<div class="ps-sub">${esc(sub)}</div>` : ''}</span>
      <span class="ps-captured">${caps}${adv > 0 ? `<span class="adv">+${adv}</span>` : ''}</span>
      ${game.clock ? `<span class="clock" data-c="${color}"></span>` : ''}`;
  }

  function renderStrips() {
    const bottom = game.orientation, top = other(bottom);
    const toMove = game.result ? null : game.chess.turn();
    $('strip-top').innerHTML = stripHTML(top);
    $('strip-bottom').innerHTML = stripHTML(bottom);
    $('strip-top').classList.toggle('to-move', toMove === top);
    $('strip-bottom').classList.toggle('to-move', toMove === bottom);
    renderClocks();
  }

  function resultText(r) {
    const how = {
      checkmate: 'by checkmate', resign: 'by resignation', timeout: 'on time',
    }[r.reason] || '';
    if (r.winner) {
      if (game.mode === 'computer') {
        return r.winner === game.human
          ? { title: 'You win!', detail: `${cap(how)}. Well played.`, icon: '🏆', mood: 'win' }
          : { title: `${foeName()} wins`, detail: `${cap(how)}. Go over the game to see where it turned.`, icon: '♟️', mood: 'lose' };
      }
      return { title: `${colorName(r.winner)} wins`, detail: `${cap(how)}.`, icon: '🏆', mood: 'win' };
    }
    const why = {
      stalemate: 'Stalemate: the side to move has no legal move but is not in check.',
      insufficient: 'Neither side has enough pieces left to checkmate.',
      repetition: 'The same position came up three times.',
      fifty: 'Fifty moves passed with no capture and no pawn move.',
      agreement: 'Agreed by both players.',
      'timeout-draw': 'A clock ran out, but the other side has too little left to checkmate.',
    }[r.reason] || '';
    return { title: 'Draw', detail: why, icon: '🤝', mood: 'draw' };
  }

  function renderStatus() {
    const c = game.chess;
    let html;
    if (drill) html = drillHTML();
    else if (viewPly !== null) {
      const judged = game.analysis && game.analysis.done && game.analysis.moves[viewPly - 1];
      if (judged) html = judgedHTML(judged, viewPly);
      else html = `<b>Reviewing</b> ${viewPly ? moveName(viewPly) : 'the starting position'}. <a href="#" id="back-live">Back to ${game.result ? 'the end' : 'the game'}</a>`;
    } else if (game.result) {
      const t = resultText(game.result);
      html = `<span class="big">${esc(t.title)}</span>${esc(t.detail)}`;
    } else if (game.mode === 'computer') {
      if (c.turn() === game.human) html = c.inCheck() ? '<b>Check!</b> Your move. Get your king to safety.' : '<b>Your move.</b>';
      else html = `${esc(foeName())} is thinking…`;
    } else {
      html = `<b>${colorName(c.turn())} to move.</b>${c.inCheck() ? ' Check!' : ''}`;
    }
    if (hint && !game.result && viewPly === null) html += `<br>${icon('bulb')} Hint: <b>${esc(hint.san)}</b>`;
    const st = $('status');
    st.innerHTML = html;
    // A new message fades in, so a change catches the eye.
    if (html !== lastStatus && st.animate && !reducedMotion()) {
      st.animate([{ opacity: 0.25, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'ease-out' });
    }
    lastStatus = html;
    const back = $('back-live');
    if (back) back.addEventListener('click', (e) => { e.preventDefault(); goLive(); });
    wireDrill();
  }
  /** "12. Nf3" or "12… Nf6" for the move that led to this ply. */
  function moveName(ply) {
    const m = game.chess.history({ verbose: true })[ply - 1];
    if (!m) return '';
    return `${m.before.split(' ')[5]}${m.color === 'w' ? '.' : '…'} ${m.san}`;
  }

  function sanHTML(san, color) {
    if (/^[KQRBN]/.test(san)) return `<span class="fig" style="background-image:${pieceUrl('w' + san[0])}"></span>${esc(san.slice(1))}`;
    return esc(san);
  }

  function renderMoves() {
    const hist = game.chess.history({ verbose: true });
    const ol = $('moves');
    const firstBlack = game.startFen.split(' ')[1] === 'b';
    const startNo = +game.startFen.split(' ')[5] || 1;
    if (!hist.length) {
      ol.innerHTML = `<li class="empty">No moves yet. ${colorName(game.startFen.split(' ')[1])} moves first.</li>`;
    } else {
      const cur = viewPly === null ? hist.length : viewPly;
      let html = '';
      let i = 0, no = startNo;
      if (firstBlack) {
        html += `<li class="num">${no}.</li><li class="mv dim">…</li>${mvLi(hist[0], 1, cur)}`;
        i = 1; no++;
      }
      for (; i < hist.length; i += 2, no++) {
        html += `<li class="num">${no}.</li>${mvLi(hist[i], i + 1, cur)}${hist[i + 1] ? mvLi(hist[i + 1], i + 2, cur) : '<li></li>'}`;
      }
      ol.innerHTML = html;
      if (viewPly === null && hist.length > movesShown) {
        const newest = ol.querySelector(`.mv[data-ply="${hist.length}"]`);
        if (newest) newest.classList.add('fresh');
      }
      const curEl = ol.querySelector('.mv.cur');
      if (viewPly === null && !drill) ol.scrollTop = ol.scrollHeight;
      else if (curEl) { // scroll the list only: scrollIntoView would move the whole page on a phone
        const top = curEl.offsetTop - ol.offsetTop, h = curEl.offsetHeight;
        if (top < ol.scrollTop) ol.scrollTop = top; else if (top + h > ol.scrollTop + ol.clientHeight) ol.scrollTop = top + h - ol.clientHeight;
      } else ol.scrollTop = 0;
    }
    movesShown = hist.length;
    $('opening').textContent = openingName(viewPly === null ? hist.length : viewPly) || 'Moves';
    $('opening').classList.toggle('named', $('opening').textContent !== 'Moves');
    $('rv-label').textContent = viewPly === null ? (!hist.length ? '' : game.result ? 'End' : 'Live') : `${viewPly} / ${hist.length}`;
    $('rv-first').disabled = !hist.length || viewPly === 0;
    $('rv-prev').disabled = !hist.length || viewPly === 0;
    $('rv-next').disabled = viewPly === null;
    $('rv-last').disabled = viewPly === null;
  }
  function mvLi(m, ply, cur) {
    const j = game.analysis && game.analysis.done && game.analysis.moves[ply - 1];
    const mark = j && j.mark ? `<span class="mk ${j.mark}" title="${Analysis.MARKS[j.mark].name}">${Analysis.MARKS[j.mark].sign}</span>` : '';
    return `<li class="mv${ply === cur ? ' cur' : ''}" data-ply="${ply}">${sanHTML(m.san, m.color)}${mark}</li>`;
  }

  /** The opening's name: the last named position the game passed through by this ply. */
  function openingName(ply) {
    if (!game.fensAt || game.fensAt.n !== plies()) game.fensAt = { n: plies(), fens: game.chess.history({ verbose: true }).map((m) => m.after) };
    for (let i = Math.min(ply, 14) - 1; i >= 0; i--) { const n = Openings.nameOf(game.fensAt.fens[i]); if (n) return n; }
    return null;
  }

  function humanMoves() {
    const hist = game.chess.history({ verbose: true });
    return game.mode === 'computer' ? hist.filter((m) => m.color === game.human).length : hist.length;
  }
  function renderButtons() {
    const live = viewPly === null, over = !!game.result, helped = !!unratedReason();
    const humanTurn = live && !over && (game.mode === 'friend' || game.chess.turn() === game.human);
    const an = game.analysis;
    // Which buttons there are depends on the stage: no help in a rated game,
    // and once a game is over, what you can do with it.
    const show = {
      'analyze-btn': over && !an && engineOk === true && plies() > 1, 'rematch-btn': over,
      'undo-btn': helped, 'hint-btn': helped && !over, 'flip-btn': true, 'draw-btn': !over, 'resign-btn': !over, 'new-btn': true,
    };
    for (const [id, on] of Object.entries(show)) $(id).classList.toggle('hidden', !on);
    const n = Object.values(show).filter(Boolean).length;
    $('actions').dataset.cols = over ? 'over' : n === 4 ? 4 : 3;
    $('game-screen').classList.toggle('over', over);
    const label = (id, text) => { $(id).lastElementChild.textContent = text; };
    $('undo-btn').disabled = humanMoves() === 0;
    $('hint-btn').disabled = !humanTurn || engineOk !== true || hintBusy;
    label('hint-btn', hintBusy ? 'Thinking…' : 'Hint');
    $('draw-btn').disabled = !humanTurn || drawBusy || (game.mode === 'computer' && engineOk !== true);
    label('draw-btn', drawBusy ? 'Asking…' : 'Draw');
    $('mute-btn').innerHTML = icon(SFX.isMuted() ? 'mute' : 'sound');
    renderChat();
    renderAnalysis();
    renderLesson();
  }

  /* ---- evaluation bar ---- */
  async function requestEval() {
    if (!game || !game.opts.evalBar || engineOk !== true) return;
    if (game.analysis && !game.analysis.done) return;
    const c = shown();
    const token = ++evalToken;
    if (c.isCheckmate()) { game.evalScore = { mate: 0, winner: other(c.turn()) }; renderEval(); return; }
    if (c.isGameOver()) { game.evalScore = { cp: 0 }; renderEval(); return; }
    // While the computer is choosing its move, wait: that position will change.
    if (thinking && viewPly === null) return;
    const fen = c.fen();
    let s = null;
    try { s = await engine.evaluate(fen, 300); } catch (e) { return; }
    if (!game || token !== evalToken || !s) return;
    const sign = fen.split(' ')[1] === 'w' ? 1 : -1; // engine scores are for the side to move
    game.evalScore = s.mate !== undefined ? { mate: s.mate * sign } : { cp: s.cp * sign };
    renderEval();
  }
  function renderEval() {
    const bar = $('evalbar');
    if (!game || !game.opts.evalBar) return;
    const s = game.evalScore;
    let share = 0.5, label = '0.0';
    if (s && s.mate !== undefined) {
      const whiteWins = s.mate === 0 ? s.winner === 'w' : s.mate > 0;
      share = whiteWins ? 1 : 0;
      label = s.mate === 0 ? '#' : 'M' + Math.abs(s.mate);
    } else if (s) {
      share = 1 / (1 + Math.pow(10, -s.cp / 400));
      label = Math.abs(s.cp / 100).toFixed(1);
    }
    bar.classList.toggle('flipped', game.orientation === 'b');
    $('eval-fill').style.height = (share * 100).toFixed(1) + '%';
    const num = $('eval-num');
    num.textContent = s ? label : '';
    // The number sits at the end of the side that is ahead.
    const whiteAhead = share >= 0.5;
    // White's share grows from White's side of the board; dark text on it, light text on Black's.
    num.className = (whiteAhead === (game.orientation === 'w') ? 'at-bottom' : 'at-top') + (whiteAhead ? ' on-light' : ' on-dark');
    bar.title = s ? `Evaluation: ${share >= 0.5 ? 'White' : 'Black'} ${s.mate !== undefined ? (s.mate === 0 ? 'has won' : `mates in ${Math.abs(s.mate)}`) : `is ahead by ${label} pawns`}` : 'Evaluation';
  }

  let arrowKey = '';
  /** Arrows and marks over the board: the hint, a better move, a mistake's mark. */
  function drawArrow() {
    const svg = $('arrows');
    const items = [];
    if (hint && !game.result && viewPly === null) items.push({ kind: 'hint', from: hint.from, to: hint.to });
    const j = !drill && viewPly && game.analysis && game.analysis.done && game.analysis.moves[viewPly - 1];
    if (j && j.mark) {
      if (j.best) items.push({ kind: 'better', from: j.best.slice(0, 2), to: j.best.slice(2, 4) });
      items.push({ kind: 'mark', mark: j.mark, at: game.chess.history({ verbose: true })[viewPly - 1].to });
    }
    if (drill && drill.state === 'shown') items.push({ kind: 'better', from: drill.best.slice(0, 2), to: drill.best.slice(2, 4) });
    if (game && game.mode === 'lesson') items.push(...lessonMarks());
    const key = items.length ? JSON.stringify(items) + game.orientation : '';
    if (key === arrowKey) return; // already showing: do not restart the animation
    arrowKey = key;
    svg.innerHTML = items.map((it) => (it.kind === 'mark' ? markSVG(it) : it.kind === 'star' ? starSVG(it) : it.kind === 'ring' ? ringSVG(it) : arrowSVG(it))).join('');
  }
  function arrowSVG({ kind, from, to }) {
    const a = cellOf(from), b = cellOf(to);
    const x1 = a.col + 0.5, y1 = a.row + 0.5, x2 = b.col + 0.5, y2 = b.row + 0.5;
    // Drawn along the x axis from the tail, then turned to point at the target,
    // so the grow-in animation can scale it out of the tail.
    const len = Math.hypot(x2 - x1, y2 - y1);
    const deg = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
    const head = 0.42, w = 0.16, bx = len - head;
    const grow = reducedMotion() ? '' : '<animateTransform attributeName="transform" type="scale" from="0.15" to="1" dur="0.32s" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines="0.2 0.8 0.3 1"/>';
    return `
      <g class="${kind}-arrow" transform="translate(${x1} ${y1}) rotate(${deg})">
        <g>${grow}
          <path stroke-width="0.02" d="M 0 ${w / 2} L ${bx} ${w / 2} L ${bx} ${w * 1.6} L ${len} 0 L ${bx} ${-w * 1.6} L ${bx} ${-w / 2} L 0 ${-w / 2} Z"/>
        </g>
      </g>`;
  }
  function starSVG({ at }) {
    const { col, row } = cellOf(at);
    return `<g transform="translate(${col + 0.16} ${row + 0.16}) scale(${0.68 / 24})"><path class="lesson-star" d="M12 2l3 6.300 7 .9-5.100 4.800 1.300 6.900L12 17.600l-6.200 3.300 1.300-6.900L2 9.200l7-.9z"/></g>`;
  }
  function ringSVG({ at }) {
    const { col, row } = cellOf(at);
    return `<rect class="lesson-ring" x="${col + 0.05}" y="${row + 0.05}" width="0.9" height="0.9" rx="0.12"/>`;
  }
  /** A round mark on the corner of the square a doubtful move reached. */
  function markSVG({ mark, at }) {
    const { col, row } = cellOf(at);
    const x = Math.min(col + 0.86, 7.78), y = Math.max(row + 0.14, 0.22);
    return `<g class="mark-badge ${mark}"><circle cx="${x}" cy="${y}" r="0.2"/><text x="${x}" y="${y + 0.085}">${Analysis.MARKS[mark].sign}</text></g>`;
  }

  /* ================= CHAT ================= */
  // game.chat holds the messages, [{ me, t }]. game.talk decides what the
  // character says (js/chat.js). A message from them appears after a moment
  // of typing. If the player turns chat off, they say nothing at all.
  function startChat(talk, chat) {
    if (!foe()) return;
    const p = playerById(game.playerId), met = p && p.met && p.met[game.char];
    const named = p && !/^player \d+$/i.test(p.name) ? p.name : null;
    game.talk = new Chat.Talk(foe(), { name: named, state: talk });
    game.chat = Array.isArray(chat) ? chat.slice() : [];
    game.typing = 0; game.tapped = []; game.turnSince = Date.now(); game.slowSaid = 0;
    chatDrawn = null;
    if (!game.chat.length) botSays(game.talk.hello(met), 700);
  }
  function botSays(text, wait = 0) {
    if (!text || !game || !game.talk || !prefs.chat) return;
    const g = game;
    g.typing++;
    // Longer lines take longer to type, up to a point.
    const pace = Math.min(1700, 500 + text.length * 14) * (g.clock && g.clock.base <= 180000 ? 0.5 : 1);
    setTimeout(() => { if (game === g) renderChat(); }, wait);
    setTimeout(() => {
      g.typing = Math.max(0, g.typing - 1);
      if (game !== g || !prefs.chat) return;
      g.chat.push({ me: false, t: text });
      SFX.message();
      if (!g.result) save();
      renderChat();
    }, wait + pace);
  }
  /** After their move: say something about the board, now and then. */
  function remark() {
    if (!game.talk || !prefs.chat) return;
    game.turnSince = Date.now();
    const text = game.talk.remark(game.chess, game.human, {
      opening: game.startFen === START_FEN ? openingName(plies()) : null,
      lowTime: game.clock && game.clock.base >= 180000 && liveClock(game.human) < 30000,
    });
    if (text) botSays(text, 350);
  }
  function sayGoodbye() {
    if (!game.talk || !game.result) return;
    game.goodbye = game.talk.farewell(game.result, game.human);
    game.tapped = [];
    botSays(game.goodbye, 300);
  }
  // Someone thinking for a long time without a clock gets a gentle word, twice at most.
  setInterval(() => {
    if (!game || !game.talk || !prefs.chat || game.result || game.clock || thinking || document.hidden) return;
    if (plies() < 2 || game.slowSaid >= 2 || game.chess.turn() !== game.human) return;
    if (Date.now() - game.turnSince > 60000 * (1 + game.slowSaid * 2)) { game.slowSaid++; botSays(game.talk.say('slow')); }
  }, 2000);

  const chatStage = () => (game.result ? 'end' : plies() < 4 ? 'start' : 'middle');
  function tapReply(key, text) {
    if (!game || !game.talk) return;
    const g = game;
    g.chat.push({ me: true, t: text });
    g.tapped.push(key);
    // Lots of chatter on one move: a nudge back to the board.
    const now = plies();
    if (g.chatPly !== now) { g.chatPly = now; g.chatCount = 0; }
    g.chatCount++;
    const yourTurn = !g.result && g.chess.turn() === g.human;
    botSays(g.talk.answer(g.chatCount === 4 && yourTurn ? 'nag' : key), 450);
    renderChat();
  }
  let chatDrawn = null;
  function renderChat() {
    const box = $('chat'), on = !!(game && game.talk && prefs.chat);
    box.classList.toggle('hidden', !on);
    $('game-screen').classList.toggle('with-chat', on);
    if (!on) { chatDrawn = null; return; }
    const log = $('chat-log');
    if (chatDrawn === null) { log.innerHTML = ''; chatDrawn = 0; }
    log.querySelector('.typing')?.remove();
    for (; chatDrawn < game.chat.length; chatDrawn++) {
      const m = game.chat[chatDrawn], prev = game.chat[chatDrawn - 1];
      const first = !m.me && (!prev || prev.me);
      log.insertAdjacentHTML('beforeend', `<div class="msg ${m.me ? 'me' : 'them'}">${m.me ? '' : `<span class="msg-face">${first ? Faces.face(game.char) : ''}</span>`}<span class="bubble">${esc(m.t)}</span></div>`);
    }
    if (game.typing) log.insertAdjacentHTML('beforeend', `<div class="msg them typing"><span class="msg-face">${Faces.face(game.char)}</span><span class="bubble" aria-hidden="true"><i></i><i></i><i></i></span></div>`);
    log.scrollTop = log.scrollHeight;
    const keys = Chat.replyKeys(chatStage(), game.tapped), sig = keys.join() + game.tapped.length;
    const row = $('chat-replies');
    if (row.dataset.sig !== sig + game.char) {
      row.dataset.sig = sig + game.char;
      row.innerHTML = keys.map((k) => {
        const words = Characters.REPLIES[k];
        return `<button class="reply" data-k="${k}">${esc(words[game.tapped.filter((x) => x === k).length % words.length])}</button>`;
      }).join('');
    }
  }
  $('chat-replies').addEventListener('click', (e) => {
    const b = e.target.closest('.reply');
    if (b) tapReply(b.dataset.k, b.textContent);
  });
  $('chat-off').addEventListener('click', () => {
    SFX.click(); prefs.chat = false; savePrefs(); renderChat();
    toast('Chat is off. You can turn it on again under More options.');
  });

  /* ================= LESSONS ================= */
  // A lesson runs on the ordinary board, as a game of mode 'lesson'. The steps
  // are in js/lessons.js. game.lesson: { def, i, state, note, slips, hints, ... }
  // state: 'ask' (the student's turn), 'busy', or 'good' (done, waiting for Next).
  const doneLessons = () => me().lessons || {};

  function showLessons() {
    cancelThinking(); engine.cancel(); closeModal();
    game = null; drill = null;
    $('game-screen').classList.add('hidden');
    $('setup-screen').classList.add('hidden');
    $('lessons-screen').classList.remove('hidden');
    renderLessons();
  }
  function renderLessons() {
    const done = doneLessons(), n = Lessons.ALL.filter((l) => done[l.id]).length;
    const next = Lessons.ALL.find((l) => !done[l.id]);
    $('lessons-head').innerHTML = `${Faces.face('odalys', 'lh-face')}<div><h2>Lessons with Odalys</h2>
      <p>${n === 0 ? 'Good evening. Pull up a chair. We begin at the beginning, or anywhere you like.' : n === Lessons.ALL.length ? 'You have finished every lesson. Now go and play. Then come back and tell me about it.' : `${n} of ${Lessons.ALL.length} done. Good. Shall we go on?`}</p></div>`;
    $('lessons-list').innerHTML = Lessons.CHAPTERS.map((c) => `
      <section class="chapter"><h3>${esc(c.name)}</h3><p>${esc(c.about)}</p><div class="chapter-lessons">
        ${c.lessons.map((l) => { const d = done[l.id]; return `<button class="lesson-btn${d ? ' done' : ''}${l === next ? ' next' : ''}" data-l="${l.id}">
          <span class="lb-mark" title="${d ? (d.clean ? 'Done, with no slips' : 'Done') : ''}">${d ? icon(d.clean ? 'star' : 'check') : ''}</span>${esc(l.name)}</button>`; }).join('')}
      </div></section>`).join('');
    $('lessons-go').textContent = next ? `${n ? 'Next' : 'First lesson'}: ${next.name}` : 'Back to the parlor';
    $('lessons-go').dataset.l = next ? next.id : '';
  }
  $('lessons-list').addEventListener('click', (e) => { const b = e.target.closest('[data-l]'); if (b) { SFX.click(); startLesson(b.dataset.l); } });
  $('lessons-go').addEventListener('click', (e) => { SFX.click(); if (e.currentTarget.dataset.l) startLesson(e.currentTarget.dataset.l); else leaveLessons(); });
  $('lessons-back').addEventListener('click', () => { SFX.click(); leaveLessons(); });
  function leaveLessons() {
    $('lessons-screen').classList.add('hidden');
    $('setup-screen').classList.remove('hidden');
    renderSetup();
  }

  function startLesson(id) {
    const def = Lessons.byId(id);
    startGame({ mode: 'lesson', theme: prefs.theme, moves: [], opts: { dots: true } });
    game.lesson = { def, i: 0, slips: 0, hints: 0 };
    lessonStep(0, true);
  }
  const lessonNow = () => game.lesson.def.steps[game.lesson.i];
  const lessonOpen = () => { const L = game.lesson, s = L && lessonNow(); return !!(L && L.state === 'ask' && (s.find || s.stars || s.play)); };

  function setPosition(fen, entrance) {
    game.chess = new Chess(fen, { skipValidation: true }); // some positions have no kings
    game.startFen = fen; game.fensAt = null;
    selected = null; targets = [];
    syncPieces(entrance);
  }
  function lessonStep(i, entrance) {
    const L = game.lesson, s = L.def.steps[i];
    L.i = i; L.note = null; L.arrow = null; L.moves = 0; L.tapped = []; L.asked = 0;
    L.stars = s.stars ? s.stars.slice() : []; L.caps = s.captures || 0;
    L.state = s.find || s.stars || s.play || s.tap ? 'ask' : 'good';
    if (s.fen) {
      const turn = s.fen.split(' ')[1], side = turn === 'b' && s.find ? 'b' : 'w';
      if (game.orientation !== side || entrance) { game.orientation = side; buildSquares(); }
      setPosition(s.fen, entrance);
    }
    L.from = game.chess.fen();
    game.human = game.chess.turn();
    renderAll();
    boardIntoView();
  }
  /** The student did it. */
  function lessonGood() {
    const L = game.lesson, s = lessonNow();
    L.state = 'good'; L.note = null; L.arrow = null; L.praised = true;
    SFX.promote();
    renderAll();
  }
  function lessonSlip(text, counts = true) {
    const L = game.lesson;
    if (counts) L.slips++;
    L.note = text; L.noteKind = counts ? 'no' : 'so';
    SFX[counts ? 'illegal' : 'click']();
  }
  /** Put the position back to the start of the step. */
  function lessonAgain() {
    const L = game.lesson, s = lessonNow();
    L.stars = s.stars ? s.stars.slice() : []; L.caps = s.captures || 0; L.moves = 0; L.arrow = null;
    setPosition(L.from);
    L.state = 'ask';
    renderAll();
  }
  function lessonTap(sq) {
    const L = game.lesson, s = L && lessonNow();
    if (!s || !s.tap || L.state !== 'ask') return false;
    if (sq === s.tap[L.tapped.length]) {
      L.tapped.push(sq); L.note = null; SFX.move();
      if (L.tapped.length === s.tap.length) lessonGood(); else renderAll();
    } else { lessonSlip(`That is ${sq}. The letter is the column, the number is the row.`); renderAll(); }
    return true;
  }

  async function lessonMove(mv) {
    const g = game, L = g.lesson, s = lessonNow(), i = L.i;
    const here = () => game === g && L.i === i;
    const m = g.chess.move(mv), u = m.from + m.to + (m.promotion || '');
    L.state = 'busy'; L.arrow = null; L.note = null; selected = null; targets = [];
    animateMove(m);
    if (m.captured) SFX.capture(); else SFX.move();
    L.moves++;

    if (s.stars) {
      if (L.stars.includes(m.to)) { L.stars = L.stars.filter((x) => x !== m.to); SFX.message(); }
      if (m.captured) L.caps--;
      // only the student moves: hand the turn straight back
      const f = m.after.split(' '); f[1] = m.color; f[3] = '-';
      renderAll();
      await sleep(ANIM_MS + 70);
      if (!here()) return;
      g.chess = new Chess(f.join(' '), { skipValidation: true });
      if (!L.stars.length && L.caps <= 0) { lessonGood(); return; }
      if (s.limit && L.moves >= s.limit) { lessonSlip('Nearly. It can be done in fewer moves. Try once more.'); await sleep(500); if (here()) lessonAgain(); return; }
      L.state = 'ask'; renderAll(); return;
    }

    if (s.play) { lessonPlay(m, here); return; }

    if (s.mate ? g.chess.isCheckmate() : s.find.includes(u)) {
      const r = s.reply && (typeof s.reply === 'object' ? s.reply[u] : s.reply);
      if (!r) { await sleep(ANIM_MS + 40); if (here()) lessonGood(); return; }
      renderAll();
      await sleep(750); if (!here()) return;
      const a = g.chess.move({ from: r.slice(0, 2), to: r.slice(2, 4), promotion: r[4] });
      animateMove(a); if (a.captured) SFX.capture(); else SFX.move();
      renderAll();
      await sleep(ANIM_MS + 150); if (!here()) return;
      lessonStep(i + 1);
      return;
    }
    // Something else. Say why if the lesson has a word for it, then put it back.
    const open = s.open || L.def.open, also = s.also && s.also[u], wrong = s.wrong && s.wrong[u];
    if (also) lessonSlip(also, false);
    else if (wrong) lessonSlip(wrong);
    else if (s.mate && g.chess.isStalemate()) lessonSlip('Stalemate! He has no move and is not in check. That is only a draw.');
    else if (s.mate) lessonSlip(g.chess.inCheck() ? 'Check, but he can still get out of it. Look for the one that leaves no way out.' : 'That does not check him. Checkmate begins with check.');
    else if (s.miss) lessonSlip(s.miss, false);
    else if (open) lessonSlip('A reasonable move, but not the one I have in mind. Look again.', false);
    else lessonSlip('Not that one. Look again.');
    renderAll();
    await sleep(900);
    if (here()) lessonAgain();
  }

  /** Playing on against Stockfish until mate or a new queen. */
  async function lessonPlay(m, here) {
    const g = game, L = g.lesson, s = lessonNow(), c = g.chess;
    const fail = async (text) => { lessonSlip(text); renderAll(); await sleep(1500); if (here()) lessonAgain(); };
    renderAll();
    if (c.isCheckmate()) { await sleep(ANIM_MS + 60); if (here()) lessonGood(); return; }
    if (c.isStalemate()) { fail('Stalemate. He has no move and is not in check, so it is a draw. From the top.'); return; }
    if (s.play === 'promote' && m.promotion && !c.moves({ verbose: true }).some((x) => x.to === m.to)) { await sleep(ANIM_MS + 60); if (here()) lessonGood(); return; }
    let r = null;
    const t = Date.now();
    try { r = engineOk === true ? await engine.bestMove(c.fen(), CE.MAX_RATING, { maxMs: 350 }) : null; } catch (e) { /* any move will do */ }
    if (!here()) return;
    if (!r) { const all = c.moves({ verbose: true }); r = all[Math.floor(Math.random() * all.length)]; }
    await sleep(Math.max(0, 500 - (Date.now() - t))); if (!here()) return;
    const a = c.move(r);
    animateMove(a); if (a.captured) SFX.capture(); else SFX.move();
    if (c.isInsufficientMaterial()) { fail('He took your last piece, and without it you cannot win. Keep it guarded, or far away.'); return; }
    if (s.play === 'promote' && !c.board().some((row) => row.some((p) => p && p.color === g.human && p.type !== 'k'))) { fail('He caught the pawn. Start again.'); return; }
    if (c.isThreefoldRepetition()) { fail('The same position three times is a draw. Try a different plan.'); return; }
    if (L.moves >= s.limit) { fail(`That was ${s.limit} moves. He is holding out too well. Start again, and make the box smaller each time.`); return; }
    L.state = 'ask'; renderAll();
  }

  async function lessonHint() {
    const g = game, L = g.lesson, s = lessonNow(), i = L.i;
    L.hints++;
    if (s.play) {
      let h = null; try { h = await engine.hint(g.chess.fen()); } catch (e) { /* none */ }
      if (game !== g || L.i !== i || L.state !== 'ask' || !h) return;
      L.arrow = h.from + h.to; renderAll(); return;
    }
    L.asked++;
    if (s.hint && L.asked === 1) { L.note = s.hint; L.noteKind = 'so'; }
    else if (s.find) {
      const u = s.find.find((x) => g.chess.moves({ verbose: true }).some((y) => y.from + y.to === x.slice(0, 4)));
      L.arrow = u; L.note = 'Like this. Now you play it.'; L.noteKind = 'so';
    }
    renderAll();
  }
  function lessonNext() {
    const L = game.lesson;
    if (L.i + 1 < L.def.steps.length) { lessonStep(L.i + 1); return; }
    // finished
    const p = playerById(game.playerId) || me(), clean = !L.slips && !L.hints;
    p.lessons = p.lessons || {};
    const was = p.lessons[L.def.id];
    p.lessons[L.def.id] = { clean: clean || !!(was && was.clean) };
    saveRoster();
    const next = Lessons.ALL[Lessons.ALL.indexOf(L.def) + 1];
    SFX.win();
    if (clean) confetti();
    openModal(`<div class="trophy win">${Faces.face('odalys')}</div><h2>${esc(L.def.name)}: done</h2>
      <div class="quote">${clean ? 'Not one slip. I shall have to find you something harder.' : 'Good work. Do it once more some day, and see if you need me at all.'}</div>
      ${clean ? `<div class="star-line">${icon('star')} A gold star</div>` : ''}
      <div class="modal-buttons"><button class="btn btn-ghost" id="m-all">All lessons</button>
      ${next ? `<button class="btn btn-primary" id="m-next">Next: ${esc(next.name)}</button>` : ''}</div>`);
    $('m-all').addEventListener('click', () => { SFX.click(); showLessons(); });
    if (next) $('m-next').addEventListener('click', () => { SFX.click(); startLesson(next.id); });
  }

  /** Arrows, ringed squares and stars for the step. */
  function lessonMarks() {
    const L = game.lesson; if (!L) return [];
    const s = lessonNow(), out = [];
    const arrow = (a, kind) => out.push({ kind, from: a.slice(0, 2), to: a.slice(2, 4) });
    const fresh = L.moves === 0 && !L.praised;
    if (fresh) for (const sq of s.mark || []) out.push({ kind: 'ring', at: sq });
    if (fresh) for (const a of s.arrows || []) arrow(a, 'lesson');
    for (const sq of L.tapped || []) out.push({ kind: 'ring', at: sq });
    for (const sq of L.stars || []) out.push({ kind: 'star', at: sq });
    if (L.arrow) arrow(L.arrow, 'hint');
    return out;
  }
  function lessonStrip(color) {
    const L = game.lesson; if (!L) return '';
    if (color === game.orientation) return ''; // the student's own strip is hidden during a lesson
    return `<span class="ps-avatar has-face">${Faces.face('odalys')}</span><span class="ps-text"><div class="ps-name">Odalys</div><div class="ps-sub">${esc(L.def.name)}</div></span>
      <span class="ps-steps" role="img" aria-label="Step ${L.i + 1} of ${L.def.steps.length}">${L.def.steps.map((_, k) => `<i class="${k < L.i ? 'past' : k === L.i ? 'now' : ''}"></i>`).join('')}</span>`;
  }
  function renderLesson() {
    const box = $('lesson'), L = game && game.lesson;
    box.classList.toggle('hidden', !L);
    if (!L) { box.innerHTML = ''; return; }
    const s = lessonNow(), good = L.state === 'good', last = L.i === L.def.steps.length - 1;
    const did = good && L.praised && s.good;
    const btn = (id, text, main) => `<button class="btn ${main ? 'btn-primary' : 'btn-ghost'}" id="${id}">${text}</button>`;
    const left = s.play && s.limit <= 15 ? '' : s.play && L.moves ? `<span class="ls-count">Move ${L.moves} of ${s.limit}</span>` : '';
    const html = `<div class="ls-say${did ? ' ls-good' : ''}">${esc(did ? s.good : s.say)}</div>
      ${L.note ? `<div class="ls-note ${L.noteKind}">${esc(L.note)}</div>` : ''}
      <div class="ls-buttons">${good ? btn('ls-next', last ? 'Finish' : 'Next', true)
        : `${s.find || s.play ? btn('ls-hint', L.asked && s.find ? 'Show me' : 'Hint') : ''}${s.stars || s.play ? btn('ls-again', 'Start over') : ''}`}${left}
        <button class="link-btn" id="ls-leave">All lessons</button></div>`;
    if (html === L.drawn && box.firstChild) return; // leave the text and focus alone if nothing changed
    L.drawn = html;
    box.innerHTML = html;
    if ($('ls-next')) $('ls-next').addEventListener('click', () => { SFX.click(); L.praised = false; lessonNext(); });
    if ($('ls-hint')) $('ls-hint').addEventListener('click', () => { if (L.state === 'ask') { SFX.click(); lessonHint(); } });
    if ($('ls-again')) $('ls-again').addEventListener('click', () => { if (L.state === 'ask') { SFX.click(); L.note = null; lessonAgain(); } });
    $('ls-leave').addEventListener('click', () => { SFX.click(); showLessons(); });
  }

  /* ================= REVIEWING EARLIER MOVES ================= */
  function view(ply) {
    if (!game || game.mode === 'lesson') return;
    const n = plies();
    // Once a game has been gone over, its last move can be looked at like any other.
    const reviewable = game.analysis && game.analysis.done;
    const target = ply === null || (reviewable ? ply > n : ply >= n) ? null : Math.max(0, ply);
    if (target === viewPly && !drill) return;
    const wasDrill = !!drill;
    drill = null;
    const from = viewPly === null ? n : viewPly;
    const to = target === null ? n : target;
    select(null);
    viewPly = target;
    shownCache = { ply: -1 };
    // One step forward slides the piece; anything else redraws.
    if (to === from + 1 && !wasDrill) {
      const m = game.chess.history({ verbose: true })[from];
      animateMove(m);
      if (m.captured) SFX.capture(); else SFX.move();
    } else syncPieces();
    renderAll();
    requestEval();
  }
  function goLive() { view(null); }
  $('rv-first').addEventListener('click', () => view(0));
  $('rv-prev').addEventListener('click', () => view((viewPly === null ? plies() : viewPly) - 1));
  $('rv-next').addEventListener('click', () => { if (viewPly !== null) view(viewPly + 1); });
  $('rv-last').addEventListener('click', goLive);
  $('moves').addEventListener('click', (e) => {
    const li = e.target.closest('.mv[data-ply]');
    if (li) view(+li.dataset.ply);
  });

  /* ================= GOING OVER A FINISHED GAME ================= */
  const canGoOver = () => !!(game && game.result && engineOk === true && plies() > 1);

  /** Score every position with Stockfish at full strength, then judge each move. */
  async function runAnalysis() {
    if (!canGoOver() || game.analysis) return;
    const g = game, fens = gameFens(), scores = [];
    g.analysis = { done: false, at: 0, of: fens.length };
    renderAll();
    for (const fen of fens) {
      const white = fen.split(' ')[1] === 'w', c = new Chess(fen);
      let s;
      if (c.isCheckmate()) s = { mate: 0, winner: white ? 'b' : 'w' };
      else if (c.isGameOver()) s = { cp: 0 };
      else {
        try { s = await engine.analyze(fen); } catch (e) { s = null; }
        if (game !== g || !g.analysis) return;   // left, or took a move back
        if (!s) { g.analysis = null; renderAll(); toast('The engine stopped before finishing. Try again.'); return; }
        if (!white) s = s.mate !== undefined ? { mate: -s.mate, best: s.best } : { cp: -s.cp, best: s.best };
      }
      scores.push(s);
      g.analysis.at = scores.length;
      const bar = $('an-bar');
      if (bar) bar.style.width = `${100 * scores.length / fens.length}%`;
    }
    const moves = g.chess.history({ verbose: true });
    g.analysis = Object.assign({ done: true, scores }, Analysis.judge(scores, moves));
    for (const [i, j] of g.analysis.moves.entries()) {
      if (j.mark && j.best) j.bestSan = new Chess(fens[i]).move({ from: j.best.slice(0, 2), to: j.best.slice(2, 4), promotion: j.best[4] }).san;
    }
    // Start at the first bad moment, if there is one.
    const first = tryAgainList()[0];
    renderAll();
    if (first !== undefined && viewPly === null) view(first + 1);
    boardIntoView();
  }

  /** Whose moves the player will want to look at: theirs, or both sides' with a friend. */
  const minds = (color) => game.mode === 'friend' || color === game.human;
  /** The mistakes worth another try, as indexes into the moves. */
  function tryAgainList() {
    if (!game.analysis || !game.analysis.done) return [];
    return game.analysis.moves.map((j, i) => i).filter((i) => {
      const j = game.analysis.moves[i];
      return minds(j.color) && j.best && (j.mark === 'blunder' || j.mark === 'mistake');
    });
  }

  function judgedHTML(j, ply) {
    const back = `<a href="#" id="back-live">Back to the end</a>`;
    if (!j.mark) return `<b>${esc(moveName(ply))}</b> ${j.drop === 0 ? 'was the best move.' : 'was fine.'} ${back}`;
    return `<b>${esc(moveName(ply))}</b> <span class="mk ${j.mark}">${Analysis.MARKS[j.mark].name}</span><br>${j.bestSan ? `<b>${esc(j.bestSan)}</b> was better. ` : ''}${back}`;
  }

  function renderAnalysis() {
    const box = $('analysis'), an = game.analysis;
    box.classList.toggle('hidden', !an);
    if (!an) { box.innerHTML = ''; return; }
    if (!an.done) {
      if (!$('an-bar')) box.innerHTML = '<div class="an-wait">Going over the game…</div><div class="an-track"><div id="an-bar"></div></div>';
      return;
    }
    // The chart: White's winning chance after every move.
    const n = an.chances.length - 1, W = 300, H = 72;
    const x = (i) => (n ? i / n * W : 0), y = (c) => H - c / 100 * H;
    const line = an.chances.map((c, i) => `${x(i).toFixed(1)},${y(c).toFixed(1)}`).join(' ');
    const dots = an.moves.map((j, i) => (j.mark === 'blunder' || j.mark === 'mistake'
      ? `<circle class="${j.mark}" cx="${x(i + 1).toFixed(1)}" cy="${y(an.chances[i + 1]).toFixed(1)}" r="3"/>` : '')).join('');
    const at = drill ? drill.i : viewPly === null ? n : viewPly;
    const who = (c) => (game.mode === 'friend' ? colorName(c) : c === game.human ? playerName() : foe() ? foe().name : 'Computer');
    const side = (c) => {
      const s = an[c];
      const bits = ['blunder', 'mistake', 'slip'].map((k) =>
        `<span class="mk ${k}" title="${cap(Analysis.MARKS[k].plural)}">${Analysis.MARKS[k].sign} ${s[k]}</span>`).join('');
      return `<div class="an-side"><span class="an-disc ${c}"></span><span class="an-name">${esc(who(c))}</span>
        <span class="an-counts">${bits}</span><span class="an-acc" title="Accuracy">${s.accuracy === null ? '–' : Math.round(s.accuracy) + '%'}</span></div>`;
    };
    const again = tryAgainList();
    box.innerHTML = `
      <svg id="an-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="White's winning chances through the game">
        <polygon points="0,${H} ${line} ${W},${H}"/><line class="mid" x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}"/>
        <line class="at" x1="${x(at)}" x2="${x(at)}" y1="0" y2="${H}"/>${dots}
      </svg>
      <div class="an-sides"><div class="an-head"><span>Accuracy</span></div>${side(other(game.orientation))}${side(game.orientation)}</div>
      ${again.length && !drill ? `<button class="btn btn-primary btn-wide" id="an-again">${icon('target')} Try ${again.length === 1 ? 'that mistake' : `those ${again.length} mistakes`} again</button>` : ''}
      ${!again.length ? '<div class="an-clean">No mistakes to go back to. Well played.</div>' : ''}`;
    $('an-chart').addEventListener('pointerdown', (e) => {
      const r = $('an-chart').getBoundingClientRect();
      view(Math.round((e.clientX - r.left) / r.width * n));
    });
    if ($('an-again')) $('an-again').addEventListener('click', () => { SFX.click(); startDrill(0); });
  }

  /* ================= MISTAKES TO TRY AGAIN ================= */
  // The board goes back to just before a mistake, and the player looks for
  // something better. drill: { list, at, i, chess, best, bestSan, state }
  // where state is 'ask', 'checking', 'wrong', 'right' or 'shown'.
  function startDrill(at) {
    const list = tryAgainList();
    if (at >= list.length) { const last = list[list.length - 1]; drill = null; viewPly = null; view(last + 1); toast('That was the last one.'); return; }
    const i = list[at], j = game.analysis.moves[i];
    viewPly = i; shownCache = { ply: -1 };
    drill = { list, at, i, chess: replay(i), best: j.best, bestSan: j.bestSan, state: 'ask', color: j.color };
    selected = null; targets = [];
    if (game.orientation !== j.color) { game.orientation = j.color; buildSquares(); }
    syncPieces();
    renderAll();
    boardIntoView();
  }
  /** On a phone the page may be scrolled down to the buttons. */
  function boardIntoView() {
    $('board-col').scrollIntoView({ block: 'end', behavior: reducedMotion() ? 'auto' : 'smooth' });
  }
  async function tryDrillMove(mv) {
    const d = drill, before = d.chess.fen();
    const m = d.chess.move(mv);
    selected = null; targets = [];
    animateMove(m);
    if (m.captured) SFX.capture(); else SFX.move();
    d.tried = m.san;
    const uci = m.from + m.to + (m.promotion || '');
    d.state = 'checking';
    renderAll();
    let good = uci === d.best || d.chess.isCheckmate();
    if (!good && !d.chess.isGameOver()) {
      let s = null;
      try { s = await engine.analyze(d.chess.fen()); } catch (e) { /* judged as not better */ }
      if (drill !== d) return;
      if (s) {
        // the score is for the side now to move, the opponent
        const mine = 100 - Analysis.winChance(s.mate !== undefined ? { mate: s.mate } : { cp: s.cp });
        const was = d.color === 'w' ? game.analysis.chances[d.i] : 100 - game.analysis.chances[d.i];
        good = Analysis.markFor(was - mine) === null;
      }
    } else await sleep(ANIM_MS + 60);
    if (drill !== d) return;
    if (good) { d.state = 'right'; SFX.promote(); renderAll(); return; }
    d.state = 'wrong';
    SFX.illegal();
    renderAll();
    await sleep(700);
    if (drill !== d || d.state !== 'wrong') return;
    d.chess.undo();
    d.state = 'ask';
    syncPieces();
    renderAll();
    if (d.chess.fen() !== before) startDrill(d.at); // never expected; start the position afresh
  }
  function drillHTML() {
    const d = drill, played = game.chess.history({ verbose: true })[d.i].san;
    const last = d.at === d.list.length - 1;
    const btn = (id, text, main) => `<button class="btn ${main ? 'btn-primary' : 'btn-ghost'} btn-small" id="${id}">${text}</button>`;
    let text, buttons = '';
    if (d.state === 'right') {
      text = `<b class="good">${esc(d.tried)} is ${d.tried === d.bestSan ? 'the best move' : 'a good move'}.</b>${d.tried === d.bestSan ? '' : ` The best was ${esc(d.bestSan)}.`}`;
      buttons = btn('d-next', last ? 'Finish' : 'Next one', true);
    } else if (d.state === 'shown') {
      text = `The better move was <b>${esc(d.bestSan)}</b>.`;
      buttons = btn('d-next', last ? 'Finish' : 'Next one', true);
    } else {
      text = d.state === 'checking' ? `Checking ${esc(d.tried)}…`
        : d.tried ? `<b>${esc(d.tried)}</b> is not better. Look again.`
          : `${game.mode === 'friend' ? colorName(d.color) : 'You'} played <b>${esc(played)}</b> here. Find something better.`;
      buttons = btn('d-show', 'Show me') + btn('d-next', last ? 'Finish' : 'Skip');
    }
    return `<div class="drill"><div class="drill-n">Mistake ${d.at + 1} of ${d.list.length}</div><div>${text}</div><div class="drill-buttons">${buttons}</div></div>`;
  }
  function wireDrill() {
    if (!drill) return;
    if ($('d-next')) $('d-next').addEventListener('click', () => { SFX.click(); startDrill(drill.at + 1); });
    if ($('d-show')) $('d-show').addEventListener('click', () => {
      SFX.click();
      drill.chess = replay(drill.i); drill.state = 'shown';
      syncPieces(); renderAll();
    });
  }

  /* ================= MOVES ================= */
  function canHumanMove() {
    if (game && game.mode === 'lesson') return lessonOpen() && !spinning && $('promo').classList.contains('hidden');
    if (drill) return drill.state === 'ask' && !spinning && $('promo').classList.contains('hidden');
    return game && !game.result && !thinking && !spinning && viewPly === null && $('promo').classList.contains('hidden') &&
      (game.mode === 'friend' || game.chess.turn() === game.human);
  }

  function select(sq) {
    selected = sq;
    targets = sq ? playing().moves({ square: sq, verbose: true }).map((m) => m.to) : [];
    if (game) renderSquares();
  }

  function tryHumanMove(from, to) {
    const options = playing().moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (!options.length) {
      SFX.illegal();
      const el = pieceEls.get(from);
      if (el) { el.classList.remove('dragging'); place(el, from); }
      return false;
    }
    if (options.length > 1 && options[0].promotion) {
      showPromotion(from, to, options[0].color);
      return true;
    }
    applyMove({ from, to, promotion: options[0].promotion });
    return true;
  }

  function showPromotion(from, to, color) {
    const box = $('promo');
    const el = pieceEls.get(from);
    if (el) { el.classList.remove('dragging'); place(el, to); }
    box.innerHTML = `<div class="promo-box">${['q', 'r', 'b', 'n'].map((t) =>
      `<button data-t="${t}" title="${{ q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }[t]}" style="background-image:${pieceUrl(color + t.toUpperCase())}"></button>`).join('')}</div>`;
    box.classList.remove('hidden');
    box.onclick = (e) => {
      const b = e.target.closest('button');
      box.classList.add('hidden');
      box.onclick = null;
      if (!b) { if (el) place(el, from); select(null); return; } // tapped outside: cancel
      applyMove({ from, to, promotion: b.dataset.t });
    };
  }

  function applyMove(mv) {
    if (game.mode === 'lesson') { lessonMove(mv); return; }
    if (drill) { tryDrillMove(mv); return; }
    const mover = game.chess.turn();
    const wasRunning = clockRunning();
    let m;
    try { m = game.chess.move(mv); } catch (e) { syncPieces(); renderAll(); return; }
    // clocks: charge the time this move took, then add the increment
    if (game.clock) {
      const now = Date.now();
      if (wasRunning) {
        game.clock[mover] = Math.max(0, game.clock[mover] - (now - clockSince)) + game.clock.inc;
      }
      clockSince = now;
    }
    hint = null;
    selected = null; targets = [];
    if (m.captured) freshCapture = { ply: plies(), color: m.color, type: m.captured, t: Date.now() };
    animateMove(m);
    if (game.chess.inCheck() && !game.chess.isCheckmate()) shakeKing();
    if (game.chess.isCheckmate()) { /* the result sound plays with the message */ }
    else if (game.chess.inCheck()) SFX.check();
    else if (m.promotion) SFX.promote();
    else if (m.flags.includes('k') || m.flags.includes('q')) SFX.castle();
    else if (m.captured) SFX.capture();
    else SFX.move();
    game.result = checkResult();
    if (!game.result && game.mode === 'computer' && mover !== game.human) remark();
    save();
    renderAll();
    if (game.result) { requestEval(); announceResult(); return; }
    maybeComputerMove();
    requestEval();
    if (game.mode === 'friend' && game.opts.autoFlip) {
      const plyNow = plies(), g = game;
      setTimeout(() => {
        if (game !== g || plies() !== plyNow || viewPly !== null || game.orientation === game.chess.turn()) return;
        turnBoard(game.chess.turn());
      }, ANIM_MS + 200);
    }
  }

  /** The king in check gives a little shake once the attacking piece lands. */
  function shakeKing() {
    if (reducedMotion()) return;
    const sq = kingSquare(game.chess, game.chess.turn());
    setTimeout(() => {
      const el = sq && pieceEls.get(sq);
      if (!el || el.dataset.p[1] !== 'K') return;
      el.classList.add('shake');
      setTimeout(() => el.classList.remove('shake'), 650);
    }, ANIM_MS);
  }

  /** Turn the board around: it rotates half a turn while each piece turns
   *  the other way, so the pieces stay upright. Then it is redrawn. */
  function turnBoard(orientation) {
    if (!game || spinning) return;
    const finish = () => {
      spinning = false;
      $('board').classList.remove('spin');
      if (!game) return;
      game.orientation = orientation;
      buildSquares(); syncPieces(); renderAll();
      save();
    };
    if (reducedMotion()) { finish(); return; }
    spinning = true;
    select(null);
    $('board').classList.add('spin');
    setTimeout(finish, SPIN_MS);
  }

  /** Show the result after a short pause, so the last move and a toppling
   *  king can be seen first. */
  function announceResult() {
    const g = game;
    sayGoodbye();
    const wait = g.result && g.result.winner ? 1250 : 600;
    setTimeout(() => { if (game === g && g.result && !g.analysis) showResult(); }, wait);
  }

  function checkResult() {
    const c = game.chess;
    if (c.isCheckmate()) return { winner: other(c.turn()), reason: 'checkmate' };
    if (c.isStalemate()) return { reason: 'stalemate' };
    if (c.isInsufficientMaterial()) return { reason: 'insufficient' };
    if (c.isThreefoldRepetition()) return { reason: 'repetition' };
    if (c.isDrawByFiftyMoves()) return { reason: 'fifty' };
    return null;
  }

  async function maybeComputerMove() {
    if (!game || game.mode !== 'computer' || game.result || game.chess.turn() === game.human) return;
    const token = ++thinkToken;
    const fen = game.chess.fen();
    const me = game.chess.turn();
    thinking = true;
    renderAll();
    const started = Date.now();
    // With a clock, spend a sensible share of the time left.
    const maxMs = game.clock ? liveClock(me) / 30 + game.clock.inc * 0.8 : undefined;
    let mv;
    try {
      mv = bookMove() || await maiaMove(game.opp);
      if (!mv && game && token === thinkToken) {
        const moves = game.chess.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion || ''));
        mv = await engine.bestMove(fen, game.opp, { maxMs, start: game.startFen, moves });
      }
    }
    catch (e) {
      if (token !== thinkToken) return;
      thinking = false;
      renderAll();
      toast(`${foeName()} could not choose a move. Go back to the start screen and resume the game.`);
      return;
    }
    // Maia answers almost at once, which feels abrupt: pause like a person would.
    let minWait = foe() ? (600 + Math.random() * 900) * foe().pace
      : game && CE.opponentFor(game.opp).human ? 600 + Math.random() * 900 : 350;
    if (game && game.clock) minWait = Math.min(minWait, liveClock(me) / 40);
    const wait = minWait - (Date.now() - started);
    if (wait > 0) await sleep(wait);
    if (!game || token !== thinkToken || game.chess.fen() !== fen || game.result) return;
    thinking = false;
    if (!mv) { renderAll(); return; }
    applyMove(mv);
  }

  function cancelThinking() {
    thinkToken++;
    if (thinking) engine.cancel();
    thinking = false;
  }

  /* ================= POINTER INPUT ================= */
  const board = $('board');
  board.addEventListener('pointerdown', (e) => {
    if (!game || spinning || (e.button !== undefined && e.button !== 0)) return;
    if (viewPly !== null && !drill && !game.result && $('promo').classList.contains('hidden')) { goLive(); return; }
    const sq = squareFromPoint(e.clientX, e.clientY);
    if (sq && game.mode === 'lesson' && lessonTap(sq)) { e.preventDefault(); return; }
    if (!sq || !canHumanMove()) return;
    if (selected && targets.includes(sq)) { e.preventDefault(); tryHumanMove(selected, sq); return; }
    const p = playing().get(sq);
    if (p && p.color === playing().turn()) {
      e.preventDefault();
      const wasSelected = selected === sq;
      select(sq);
      const el = pieceEls.get(sq);
      drag = { from: sq, el, x: e.clientX, y: e.clientY, moved: false, wasSelected, id: e.pointerId };
      try { board.setPointerCapture(e.pointerId); } catch (err) { /* not supported */ }
      return;
    }
    select(null);
  });

  let hoverSq = null;
  function setHover(sq) {
    if (hoverSq === sq) return;
    const prev = hoverSq && $('squares').querySelector(`[data-sq="${hoverSq}"]`);
    if (prev) prev.classList.remove('hover');
    hoverSq = sq;
    const curr = sq && $('squares').querySelector(`[data-sq="${sq}"]`);
    if (curr) curr.classList.add('hover');
  }

  board.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id || !drag.el) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
    drag.moved = true;
    board.classList.add('grabbing');
    const r = board.getBoundingClientRect();
    const cell = r.width / 8;
    const col = (e.clientX - r.left) / cell - 0.5, row = (e.clientY - r.top) / cell - 0.5;
    drag.el.classList.add('dragging');
    setPos(drag.el, col * 100, row * 100);
    const sq = squareFromPoint(e.clientX, e.clientY);
    setHover(sq && targets.includes(sq) ? sq : null);
  });

  function endDrag(e, cancelled) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    board.classList.remove('grabbing');
    setHover(null);
    if (d.moved) {
      const sq = cancelled ? null : squareFromPoint(e.clientX, e.clientY);
      if (sq && sq !== d.from && targets.includes(sq)) { tryHumanMove(d.from, sq); return; }
      if (d.el) { d.el.classList.remove('dragging'); place(d.el, d.from); }
      if (sq && sq !== d.from) SFX.illegal();
    } else if (d.wasSelected) {
      select(null); // a second tap on the same piece puts it down
    }
  }
  board.addEventListener('pointerup', (e) => endDrag(e, false));
  board.addEventListener('pointercancel', (e) => endDrag(e, true));
  board.addEventListener('contextmenu', (e) => e.preventDefault());

  /* ================= BUTTONS ================= */
  $('undo-btn').addEventListener('click', () => {
    if (!game || humanMoves() === 0 || animating || spinning) return;
    SFX.click();
    cancelThinking();
    $('promo').classList.add('hidden');
    hint = null;
    viewPly = null;
    drill = null; game.analysis = null;
    if (game.mode === 'computer') {
      if (game.talk && Math.random() < 0.6) botSays(game.talk.say('takeback'));
      // Undo the computer's reply (if any) and then your last move.
      for (;;) {
        const m = game.chess.undo();
        if (!m || m.color === game.human) break;
      }
    } else game.chess.undo();
    game.result = null;
    if (game.clock) {
      // Clocks are not refunded, but a flagged side gets a few seconds back.
      for (const c of ['w', 'b']) game.clock[c] = Math.max(game.clock[c], 5000);
      clockSince = Date.now();
    }
    if (game.mode === 'friend' && game.opts.autoFlip) { game.orientation = game.chess.turn(); buildSquares(); }
    select(null);
    syncPieces();
    save();
    renderAll();
    requestEval();
    maybeComputerMove();
  });

  $('hint-btn').addEventListener('click', async () => {
    if (!game || hintBusy || engineOk !== true) return;
    SFX.click();
    const fen = game.chess.fen();
    hintBusy = true;
    renderButtons();
    let mv = null;
    try { mv = await engine.hint(fen); } catch (e) { /* engine trouble: no hint */ }
    hintBusy = false;
    if (!game || game.chess.fen() !== fen || !mv) { if (game) renderAll(); return; }
    const san = new Chess(fen).move(mv).san;
    hint = { from: mv.from, to: mv.to, san };
    if (game.talk && Math.random() < 0.6) botSays(game.talk.say('hint'));
    save();
    renderAll();
  });

  $('flip-btn').addEventListener('click', () => {
    if (!game) return;
    SFX.click();
    turnBoard(other(game.orientation));
  });

  $('draw-btn').addEventListener('click', async () => {
    if (!game || game.result || drawBusy) return;
    SFX.click();
    if (game.mode === 'friend') {
      const offerer = game.chess.turn();
      openModal(`
        <div class="trophy">🤝</div>
        <h2>Draw offered</h2>
        <div class="sub">${colorName(offerer)} offers a draw. ${colorName(other(offerer))}, do you accept?</div>
        <div class="modal-buttons">
          <button class="btn btn-ghost" id="m-decline">Decline</button>
          <button class="btn btn-primary" id="m-accept">Accept the draw</button>
        </div>`);
      $('m-decline').addEventListener('click', () => { closeModal(); toast('Draw declined. Play on.'); });
      $('m-accept').addEventListener('click', () => endByAgreement());
      return;
    }
    // The computer accepts only when it is not ahead, and not in the opening.
    if (plies() < 20) { toast(`${foeName()} declines. It is too early in the game for a draw.`); return; }
    // One offer every five moves, or asking would tell you what it thinks of its position.
    if (plies() - game.drawAsked < 10) { toast('You offered a draw a moment ago. Play on a little first.'); return; }
    game.drawAsked = plies();
    const fen = game.chess.fen();
    drawBusy = true; renderButtons();
    let s = null;
    try { s = await engine.evaluate(fen, 600); } catch (e) { /* treat as declined */ }
    drawBusy = false;
    if (!game || game.chess.fen() !== fen) { if (game) renderAll(); return; }
    // The score is for the side to move, which is you: the computer's view is the reverse.
    const compCp = !s ? 9999 : s.mate !== undefined ? (s.mate < 0 ? 9999 : -9999) : -s.cp;
    if (compCp <= 25) endByAgreement();
    else { renderButtons(); toast(`${foeName()} declines the draw.`); }
  });
  function endByAgreement() {
    closeModal();
    cancelThinking();
    game.result = { reason: 'agreement' };
    save();
    renderAll();
    announceResult();
  }

  $('resign-btn').addEventListener('click', () => {
    if (!game || game.result) return;
    SFX.click();
    const resigner = game.mode === 'computer' ? game.human : game.chess.turn();
    openModal(`
      <h2>Resign?</h2>
      <div class="sub">${game.mode === 'computer' ? (unratedReason() ? `${foeName()} wins this practice game.` : `${foeName()} wins, and it counts toward your rating.`) : `${colorName(resigner)} resigns and ${colorName(other(resigner))} wins.`}</div>
      <div class="modal-buttons">
        <button class="btn btn-ghost" id="m-keep">Keep playing</button>
        <button class="btn btn-danger" id="m-resign">Resign</button>
      </div>`);
    $('m-keep').addEventListener('click', closeModal);
    $('m-resign').addEventListener('click', () => {
      closeModal();
      cancelThinking();
      game.result = { winner: other(resigner), reason: 'resign' };
      save();
      renderAll();
      announceResult();
    });
  });

  $('rematch-btn').addEventListener('click', rematch);
  $('analyze-btn').addEventListener('click', () => { SFX.click(); runAnalysis(); });
  $('new-btn').addEventListener('click', () => { SFX.click(); toSetup(); });

  $('mute-btn').addEventListener('click', () => {
    SFX.setMuted(!SFX.isMuted());
    prefs.muted = devicePrefs.muted = SFX.isMuted();
    store(PREFS_KEY, devicePrefs);
    renderButtons();
  });

  $('copy-btn').addEventListener('click', async () => {
    if (!game) return;
    const c = new Chess(game.startFen);
    for (const m of game.chess.history({ verbose: true })) c.move(m.san);
    const O = CE.opponentFor(game.opp);
    const d = new Date();
    const names = game.mode === 'computer'
      ? { [game.human]: playerName(), [other(game.human)]: foe() ? `${foe().name} ${foe().kind} (${O.label})` : `${O.human && !maiaBroken ? 'Maia' : 'Stockfish'} (${O.name}, ${O.label})` }
      : { w: 'White', b: 'Black' };
    const r = game.result;
    const result = !r ? '*' : !r.winner ? '1/2-1/2' : r.winner === 'w' ? '1-0' : '0-1';
    c.setHeader('Event', 'Parlor Chess');
    c.setHeader('Date', `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`);
    c.setHeader('White', names.w);
    c.setHeader('Black', names.b);
    c.setHeader('Result', result);
    const opening = game.startFen === START_FEN && openingName(plies());
    if (opening) c.setHeader('Opening', opening);
    if (game.clock) c.setHeader('TimeControl', `${game.clock.base / 1000}+${game.clock.inc / 1000}`);
    if (game.startFen !== START_FEN) { c.setHeader('SetUp', '1'); c.setHeader('FEN', game.startFen); }
    let pgn = c.pgn();
    if (!/(1-0|0-1|1\/2-1\/2|\*)\s*$/.test(pgn)) pgn += ' ' + result;
    const ok = await copyText(pgn);
    toast(ok ? 'Moves copied. Paste them into any chess site to review the game.' : 'Could not copy on this browser.');
  });

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* fall back */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) { return false; }
  }

  /* ================= MODALS ================= */
  const SCREENS = ['setup-screen', 'game-screen', 'lessons-screen'];
  let focusBefore = null;
  function openModal(html) {
    if ($('modal-backdrop').classList.contains('hidden')) focusBefore = document.activeElement;
    $('modal').innerHTML = html;
    $('modal-backdrop').classList.remove('hidden');
    for (const id of SCREENS) $(id).inert = true; // keep the keyboard inside the dialog
    const first = $('modal').querySelector('.modal-buttons .btn-primary') || $('modal').querySelector('.modal-buttons .btn');
    if (first) first.focus({ preventScroll: true });
  }
  function closeModal() {
    if ($('modal-backdrop').classList.contains('hidden')) return;
    $('modal-backdrop').classList.add('hidden');
    for (const id of SCREENS) $(id).inert = false;
    if (focusBefore && focusBefore.isConnected) focusBefore.focus({ preventScroll: true });
  }
  $('modal-backdrop').addEventListener('click', (e) => { if (e.target.id === 'modal-backdrop') closeModal(); });

  function showResult() {
    if (!game || !game.result) return;
    const t = resultText(game.result);
    SFX[t.mood]();
    openModal(`
      <div class="trophy ${t.mood}">${foe() ? Faces.face(game.char) : t.icon}</div>
      <h2>${esc(t.title)}</h2>
      <div class="sub">${esc(t.detail)}</div>
      ${game.goodbye && prefs.chat ? `<div class="quote">${esc(game.goodbye)}</div>` : ''}
      ${game.newStar ? `<div class="star-line">${icon('star')} A gold star for beating ${esc(foeName())}!</div>` : ''}
      ${ratingLine()}
      <div class="modal-buttons">
        <button class="btn ${canGoOver() ? 'btn-ghost' : 'btn-primary'}" id="m-rematch" title="${game.mode === 'computer' ? 'Play again with colors swapped' : 'Play again'}">Rematch</button>
        ${canGoOver() ? '<button class="btn btn-primary" id="m-over">Go over the game</button>' : ''}
      </div>
      <button class="link-btn" id="m-look">Look at the board</button><button class="link-btn" id="m-new">Change settings</button>`);
    $('m-look').addEventListener('click', closeModal);
    if ($('m-over')) $('m-over').addEventListener('click', () => { SFX.click(); closeModal(); runAnalysis(); });
    $('m-rematch').addEventListener('click', rematch);
    $('m-new').addEventListener('click', () => { SFX.click(); toSetup(); });
    countUp();
    if (t.mood === 'win') confetti();
  }

  /** The new rating counts up (or down) from the old one. */
  function countUp() {
    const el = document.querySelector('#modal .rating-line b[data-from]');
    if (!el || reducedMotion()) return;
    const from = +el.dataset.from, to = +el.dataset.to, suffix = el.dataset.suffix || '';
    const t0 = performance.now(), dur = 900;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(from + (to - from) * e) + (k === 1 ? suffix : '');
      if (k < 1 && el.isConnected) requestAnimationFrame(step);
    };
    el.textContent = from;
    requestAnimationFrame(step);
  }

  /** A short burst of confetti in the board's colors, for a win. */
  function confetti() {
    if (reducedMotion()) return;
    const cv = document.createElement('canvas');
    cv.className = 'confetti';
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth, H = window.innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    document.body.appendChild(cv);
    const ctx = cv.getContext('2d');
    ctx.scale(dpr, dpr);
    const colors = ['#e8c34a', '#c9a227', '#f3ecd9', '#7fd493', '#3e6d4a', '#e88f8f', '#a9c8ee'];
    const bits = [];
    for (let i = 0; i < 150; i++) {
      const fromLeft = i % 2 === 0;
      bits.push({
        x: fromLeft ? -10 : W + 10, y: H * (0.45 + Math.random() * 0.4),
        // launched in from both sides, reaching further on a wider screen
        vx: (fromLeft ? 1 : -1) * (4 + Math.random() * 10) * Math.max(0.6, W / 1100), vy: -(7 + Math.random() * 10),
        w: 6 + Math.random() * 6, h: 3 + Math.random() * 4,
        a: Math.random() * Math.PI, va: (Math.random() - 0.5) * 0.35,
        c: colors[i % colors.length],
      });
    }
    const t0 = performance.now();
    const frame = (now) => {
      const el = now - t0;
      ctx.clearRect(0, 0, W, H);
      ctx.globalAlpha = el > 2400 ? Math.max(0, 1 - (el - 2400) / 600) : 1;
      for (const b of bits) {
        b.vy += 0.32; b.vx *= 0.985; b.vy *= 0.985;
        b.x += b.vx; b.y += b.vy; b.a += b.va;
        ctx.save();
        ctx.translate(b.x, b.y); ctx.rotate(b.a);
        ctx.scale(1, Math.abs(Math.cos(b.a * 1.7)) * 0.8 + 0.2); // a tumbling flutter
        ctx.fillStyle = b.c;
        ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
        ctx.restore();
      }
      if (el < 3000) requestAnimationFrame(frame); else cv.remove();
    };
    requestAnimationFrame(frame);
  }

  function ratingLine() {
    const n = game.ratingNote;
    if (!n || game.mode !== 'computer') return '';
    if (n.unrated) return `<div class="rating-line">Not rated, because ${esc(n.unrated)}.</div>`;
    const d = n.after - n.before;
    return `<div class="rating-line">${n.name ? esc(possessive(n.name)) : 'Your'} rating: ${n.before} → <b data-from="${n.before}" data-to="${n.after}" data-suffix="${n.provisional ? '?' : ''}">${n.after}${n.provisional ? '?' : ''}</b>
      <span class="${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '+' : '−'}${Math.abs(d)}</span></div>`;
  }

  let toastTimer = null;
  function toast(text) {
    const t = $('toast');
    t.textContent = text;
    t.classList.remove('hidden', 'leaving');
    // restart the slide-in for a new message
    t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      t.classList.add('leaving');
      toastTimer = setTimeout(() => t.classList.add('hidden'), 220);
    }, 3200);
  }

  document.addEventListener('keydown', (e) => {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === 'Escape') {
      if (!$('modal-backdrop').classList.contains('hidden')) closeModal();
      else if (game) select(null);
      return;
    }
    if (!game || !$('modal-backdrop').classList.contains('hidden')) return;
    const at = viewPly === null ? plies() : viewPly;
    if (e.key === 'ArrowLeft') { e.preventDefault(); view(at - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); if (viewPly !== null) view(viewPly + 1); }
    else if (e.key === 'Home') { e.preventDefault(); view(0); }
    else if (e.key === 'End') { e.preventDefault(); goLive(); }
  });

  renderSetup();
  // For testing in the browser console.
  window.PARLOR = { get game() { return game; }, get drill() { return drill; }, get view() { return viewPly; }, engine, maia, get maiaBroken() { return maiaBroken; }, startGame, startLesson, goTo: view };
})();

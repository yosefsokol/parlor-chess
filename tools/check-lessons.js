#!/usr/bin/env node
/*
 * Checks every position in js/lessons.js with Stockfish:
 *   node tools/check-lessons.js [lesson-id]
 * For each move to find: it is legal, it does what the step says, it is about
 * as good as the best move, and no other move that is as good would be called
 * wrong. Stars can all be reached. Replies are legal.
 */
'use strict';
const path = require('path');
global.window = {}; require('../vendor/chess.js/chess.js');
const { Chess } = global.window.ChessJS; delete global.window;
const { EngineClient } = require('../js/engine.js');
const { ALL } = require('../js/lessons.js');
const Analysis = require('../js/analysis.js');

function nodeWorker() {
  const file = path.join(__dirname, '../vendor/stockfish/stockfish-19-lite-single.js');
  delete require.cache[require.resolve(file)];
  const w = { onmessage: null }, e = require(file)();
  e.listener = (l) => w.onmessage && w.onmessage(l);
  w.postMessage = (c) => e.processCommand(c); w.terminate = () => {};
  return w;
}
const load = (fen) => new Chess(fen, { skipValidation: true });
const uci = (m) => m.from + m.to + (m.promotion || '');
const play = (c, u) => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const white = (fen, turn) => { const f = fen.split(' '); f[1] = turn; f[3] = '-'; return f.join(' '); };

/** Fewest moves to pick up all the stars and captures, moving only one side. */
function fewest(fen, stars, captures) {
  const turn = fen.split(' ')[1];
  let front = [{ fen, left: stars, caps: captures || 0, n: 0 }]; const seen = new Set();
  while (front.length) {
    const next = [];
    for (const s of front) for (const m of load(s.fen).moves({ verbose: true })) {
      const left = s.left.filter((x) => x !== m.to), caps = Math.max(0, s.caps - (m.captured ? 1 : 0));
      if (!left.length && !caps) return s.n + 1;
      const f = white(m.after, turn), key = f + left + caps;
      if (!seen.has(key)) { seen.add(key); next.push({ fen: f, left, caps, n: s.n + 1 }); }
    }
    if (front[0].n > 9) return null;
    front = next;
  }
  return null;
}

(async () => {
  const engine = new EngineClient({ createWorker: nodeWorker, Chess }); await engine.ready;
  let problems = 0, steps = 0;
  const say = (l, i, t) => { problems++; console.log(`${l.id} step ${i + 1}: ${t}`); };
  for (const l of ALL.filter((x) => !process.argv[2] || x.id === process.argv[2])) {
    let fens = null;
    for (const [i, s] of l.steps.entries()) {
      steps++;
      if (s.fen) fens = [s.fen];
      if (!fens) { say(l, i, 'no position'); continue; }
      if (s.stars) { const n = fewest(s.fen || fens[0], s.stars, s.captures); if (!n) say(l, i, 'stars cannot be reached'); else if (s.limit && n > s.limit) say(l, i, `needs ${n} moves`); else console.log(`  ${l.id} ${i + 1}: ${n} moves`); }
      for (const a of s.arrows || []) if (!/^[a-h][1-8][a-h][1-8]$/.test(a)) say(l, i, 'bad arrow ' + a);
      if (!s.find) { if (!s.good && (s.tap || s.stars || s.play)) say(l, i, 'nothing said on success'); if (s.stars || s.play) fens = null; continue; }
      const nextFens = [];
      for (const fen of fens) {
        const c = load(fen), legal = c.moves({ verbose: true }), known = new Set([...s.find, ...Object.keys(s.also || {})]);
        const can = (u) => legal.some((m) => uci(m) === u);
        const finds = s.find.filter(can);  // after a choice of moves, each line needs its own answer
        if (fens.length === 1 ? finds.length < s.find.length : !finds.length) say(l, i, `not legal: ${s.find.filter((u) => !can(u))}`);
        for (const u of [...Object.keys(s.also || {}), ...Object.keys(s.wrong || {})]) if (!can(u) && fens.length === 1) say(l, i, `${u} is not legal`);
        const open = s.open || l.open;
        const kings = /K/.test(fen.split(' ')[0]) && /k/.test(fen.split(' ')[0]);
        if (kings) {
          // judge every legal move by the winning chance it keeps
          const value = {};
          for (const m of legal) {
            const d = load(m.after);
            if (d.isCheckmate()) value[uci(m)] = 101;
            else if (d.isGameOver()) value[uci(m)] = 50;
            else { const e = await engine.analyze(m.after, 13); value[uci(m)] = 100 - Analysis.winChance(e); if (e.mate !== undefined && e.mate < 0) value[uci(m)] = 100.5; }
          }
          const best = Math.max(...Object.values(value));
          for (const u of finds) if (value[u] < best - 6 && !s.miss) say(l, i, `${u} keeps ${value[u].toFixed(0)}, the best keeps ${best.toFixed(0)}: ${Object.keys(value).filter((k) => value[k] === best)}`);
          if (s.mate) { for (const u of finds) if (value[u] !== 101) say(l, i, `${u} is not mate`); }
          else {
            const rejected = Object.keys(value).filter((k) => !known.has(k) && value[k] >= Math.min(...finds.map((u) => value[u])) - 3);
            if (rejected.length && !s.miss && !open) say(l, i, `also about as good (${Math.min(...finds.map((u) => value[u])).toFixed(0)}): ${rejected.map((k) => k + ' ' + value[k].toFixed(0)).join(', ')}`);
          }
          for (const u of Object.keys(s.wrong || {})) if (value[u] > best - 5) say(l, i, `called wrong but good: ${u} ${value[u].toFixed(0)}`);
        }
        for (const u of finds) {
          const d = load(fen); play(d, u);
          const r = typeof s.reply === 'object' ? s.reply[u] : s.reply;
          if (r) { try { play(d, r); } catch (e) { say(l, i, `reply ${r} to ${u} is not legal`); } }
          if (s.reply && !r) say(l, i, 'no reply to ' + u);
          nextFens.push(d.fen());
        }
      }
      if (!s.reply && !s.good) say(l, i, 'nothing said on success');
      fens = s.reply ? nextFens : null;
      if (!s.reply && l.steps[i + 1] && !l.steps[i + 1].fen) say(l, i + 1, 'needs its own position');
    }
  }
  console.log(`${steps} steps, ${problems} to look at`);
  process.exit(problems ? 1 : 0);
})();

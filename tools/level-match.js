#!/usr/bin/env node
/*
 * Plays the computer against itself at two levels, to check that a higher
 * level really beats a lower one. Uses the same engine and level settings as
 * the game.
 *
 *   node tools/level-match.js <levelA> <levelB> [games=20] [seed=1]
 *
 * A side can also be "sf1500" (Stockfish aiming at that rating, as the
 * rating-limited levels do) or "maia-1500" (that Maia network; "maia-1500@top"
 * always plays its likeliest move instead of choosing at random), to compare
 * settings that are not levels. Maia levels play their network, picking moves
 * as the game does. Colors alternate every game. Games longer than 300 half-moves count as
 * draws. Prints the score from levelB's side.
 */
'use strict';
const path = require('path');
// chess.js is wrapped for the browser and attaches itself to window. Give it
// one briefly, then remove it: the engine's loader treats a defined window as
// a browser and looks for its files the wrong way.
global.window = {};
require('../vendor/chess.js/chess.js');
const { Chess } = global.window.ChessJS;
delete global.window;
const fs = require('fs');
const { EngineClient, levelById, LEVELS } = require('../js/engine.js');
const Maia = require('../js/maia.js');

/** A level number, or "sfNNNN" / "maia-NNNN" for a setting outside the levels. */
function sideFor(arg) {
  let m = /^sf(\d{4})$/.exec(arg);
  if (m) {
    const id = 10000 + +m[1];
    if (!LEVELS.some((l) => l.id === id)) LEVELS.push({ id, est: +m[1], name: `Stockfish ${m[1]}`, rating: m[1], elo: +m[1] });
    return levelById(id);
  }
  m = /^(maia-\d{4})(@top)?$/.exec(arg);
  if (m) return { id: arg, name: `Maia ${m[1].slice(5)}${m[2] ? ' (likeliest move)' : ''}`, maia: m[1], top: !!m[2] };
  const L = levelById(+arg);
  if (L.id !== +arg) throw new Error('no such level: ' + arg);
  return L;
}
const nets = {};
function maiaNet(name) {
  if (!nets[name]) {
    const buf = fs.readFileSync(path.join(__dirname, '../vendor/maia', name + '.bin'));
    nets[name] = new Maia.MaiaNet(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  }
  return nets[name];
}

function nodeWorker() {
  // Each require() of the engine file shares one engine, so load a fresh copy
  // for each side of the match.
  const file = path.join(__dirname, '../vendor/stockfish/stockfish-19-lite-single.js');
  delete require.cache[require.resolve(file)];
  const factory = require(file);
  const w = { onmessage: null, engine: null };
  // The engine's Node build returns a handle at once and queues commands
  // until its wasm has loaded. Output arrives through .listener.
  const engine = factory();
  engine.listener = (line) => w.onmessage && w.onmessage(line);
  w.engine = engine;
  w.postMessage = (cmd) => engine.processCommand(cmd);
  w.terminate = () => { try { w.engine && w.engine.terminate && w.engine.terminate(); } catch (e) { /* ignore */ } };
  return w;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function main() {
  if (!process.argv[3]) { console.error('usage: level-match.js <levelA> <levelB> [games] [seed]'); process.exit(2); }
  const A = sideFor(process.argv[2]), B = sideFor(process.argv[3]);
  const games = +(process.argv[4] || 20);
  const rng = mulberry32(+(process.argv[5] || 1));
  const engA = new EngineClient({ createWorker: nodeWorker, Chess, rng });
  const engB = new EngineClient({ createWorker: nodeWorker, Chess, rng });
  await Promise.all([engA.ready, engB.ready]);
  let scoreB = 0;
  const results = [];
  for (let g = 0; g < games; g++) {
    const bIsWhite = g % 2 === 1;
    const chess = new Chess();
    await engA.newGame(); await engB.newGame();
    while (!chess.isGameOver() && chess.history().length < 300) {
      const whiteToMove = chess.turn() === 'w';
      const useB = whiteToMove === bIsWhite;
      const side = useB ? B : A;
      let m;
      if (side.maia) {
        const c = new Chess(); const fens = [c.fen()];
        for (const h of chess.history()) { c.move(h); fens.push(c.fen()); }
        const legal = chess.moves({ verbose: true });
        const out = maiaNet(side.maia).forward(Maia.encode(fens));
        const probs = Maia.moveProbabilities(out, legal, chess.turn());
        m = (side.top ? probs.reduce((x, y) => (y.p > x.p ? y : x)) : Maia.pickMove(probs, rng)).move;
      } else m = await (useB ? engB : engA).bestMove(chess.fen(), side.id);
      chess.move(m);
    }
    let r = 0.5;
    if (chess.isCheckmate()) r = (chess.turn() === 'w') === bIsWhite ? 0 : 1;
    scoreB += r;
    results.push(r === 1 ? 'W' : r === 0 ? 'L' : 'D');
    process.stderr.write(`game ${g + 1}: ${results.at(-1)} (${chess.history().length} plies)\n`);
  }
  const pct = scoreB / games;
  // Rating gap implied by the score, clamped away from 0% and 100%.
  const p = Math.min(Math.max(pct, 0.5 / games), 1 - 0.5 / games);
  const diff = Math.round(-400 * Math.log10(1 / p - 1));
  console.log(`${B.name} (${process.argv[3]}) vs ${A.name} (${process.argv[2]}): ` +
    `${scoreB}/${games} = ${(pct * 100).toFixed(0)}%  [${results.join('')}]  implied gap ≈ ${diff >= 0 ? '+' : ''}${diff}`);
  engA.terminate(); engB.terminate();
  process.exit(0);
}
main().catch(e => { console.error(e); process.exit(1); });

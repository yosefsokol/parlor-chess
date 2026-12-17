#!/usr/bin/env node
/*
 * Plays the computer against itself at two levels, to check that a higher
 * level really beats a lower one. Uses the same engine and level settings as
 * the game.
 *
 *   node tools/level-match.js <levelA> <levelB> [games=20] [seed=1]
 *
 * Colors alternate every game. Games longer than 300 half-moves count as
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
const { EngineClient, levelById } = require('../js/engine.js');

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
  const [a, b] = [+process.argv[2], +process.argv[3]];
  const games = +(process.argv[4] || 20);
  const rng = mulberry32(+(process.argv[5] || 1));
  if (!a || !b) { console.error('usage: level-match.js <levelA> <levelB> [games] [seed]'); process.exit(2); }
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
      const m = await (useB ? engB : engA).bestMove(chess.fen(), useB ? b : a);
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
  console.log(`${levelById(b).name} (level ${b}) vs ${levelById(a).name} (level ${a}): ` +
    `${scoreB}/${games} = ${(pct * 100).toFixed(0)}%  [${results.join('')}]  implied gap ≈ ${diff >= 0 ? '+' : ''}${diff}`);
  engA.terminate(); engB.terminate();
  process.exit(0);
}
main().catch(e => { console.error(e); process.exit(1); });

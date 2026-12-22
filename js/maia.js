/* Maia: chess networks trained to play like people of a given rating
   (CSSLab, University of Toronto; GPL-3.0). This file runs one in plain
   JavaScript, the way Leela Chess Zero (lc0) runs it with a single node and
   no search: describe the position as 112 planes of 8 x 8 numbers, run the
   network once, and read off a score for every move.

   The same file is used three ways:
   - in a Web Worker, where it only runs the network (see the bottom);
   - on the page, where it describes positions and picks moves (MaiaClient);
   - in Node, for the tools and tests. */
'use strict';
(function (root) {
  const EPS = 1e-5;          // lc0's batch-norm epsilon
  const OUT_PLANES = 80;     // the convolution policy head's output channels
  const START_KEY = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq';

  /* ================= THE NETWORK ================= */

  /** Reads a vendor/maia/*.bin file (see tools/convert-maia.py). */
  function readWeights(buf) {
    const dv = new DataView(buf);
    const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
    if (magic !== 'MAIA') throw new Error('not a Maia weights file');
    const hlen = dv.getUint32(4, true);
    const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hlen)));
    let off = 8 + hlen;
    const L = {};
    for (const l of header.layers) {
      const f = new Float32Array(l.n), range = l.max - l.min;
      for (let i = 0; i < l.n; i++) f[i] = dv.getUint16(off + 2 * i, true) / 65535 * range + l.min;
      L[l.name] = f;
      off += 2 * l.n;
    }
    if (off !== buf.byteLength) throw new Error('Maia weights file has the wrong length');
    return { header, L };
  }

  /** A convolution with its batch norm folded in, as lc0 does on loading. */
  function convLayer(L, name, cin, cout, k) {
    const w = Float32Array.from(L[name + '.weights']);
    if (w.length !== cin * cout * k * k) throw new Error(`${name}: unexpected size`);
    const b = L[name + '.biases'] ? Float32Array.from(L[name + '.biases']) : new Float32Array(cout);
    const means = L[name + '.bn_means'];
    if (means) {
      const sd = L[name + '.bn_stddivs'], g = L[name + '.bn_gammas'], be = L[name + '.bn_betas'];
      const per = cin * k * k;
      for (let o = 0; o < cout; o++) {
        const gamma = (g ? g[o] : 1) / Math.sqrt(sd[o] + EPS);
        const mean = means[o] - b[o];
        for (let i = 0; i < per; i++) w[o * per + i] *= gamma;
        b[o] = -gamma * mean + (be ? be[o] : 0);
      }
    }
    return { cin, cout, k, w, b };
  }

  class MaiaNet {
    constructor(buffer) {
      const { header, L } = readWeights(buffer);
      const F = header.filters;
      this.name = header.source;
      this.filters = F;
      this.input = convLayer(L, 'input', 112, F, 3);
      this.blocks = [];
      for (let i = 0; i < header.blocks; i++) {
        const p = 'res' + i;
        this.blocks.push({
          c1: convLayer(L, p + '.conv1', F, F, 3),
          c2: convLayer(L, p + '.conv2', F, F, 3),
          w1: L[p + '.se.w1'], b1: L[p + '.se.b1'], w2: L[p + '.se.w2'], b2: L[p + '.se.b2'],
          se: L[p + '.se.b1'].length,
        });
      }
      this.pol1 = convLayer(L, 'policy1', F, F, 3);
      this.pol = convLayer(L, 'policy', F, OUT_PLANES, 3);
      const most = Math.max(112, F, OUT_PLANES);
      this.pad = new Float32Array(most * 100); // inputs with a one-square border of zeros
      this.acc = new Float32Array(64);
    }

    /** out[o][sq] = b[o] + sum over c, ky, kx of w * in[c][neighbour]. */
    conv(layer, input, out, relu) {
      const { cin, cout, k, w, b } = layer;
      const pad = this.pad, acc = this.acc;
      if (k === 3) {
        pad.fill(0, 0, cin * 100);
        for (let c = 0; c < cin; c++) {
          for (let y = 0; y < 8; y++) {
            const src = c * 64 + y * 8, dst = c * 100 + (y + 1) * 10 + 1;
            for (let x = 0; x < 8; x++) pad[dst + x] = input[src + x];
          }
        }
      }
      const kk = k * k;
      for (let o = 0; o < cout; o++) {
        acc.fill(b[o]);
        for (let c = 0; c < cin; c++) {
          const wb = (o * cin + c) * kk;
          if (k === 1) {
            const wv = w[wb], src = c * 64;
            for (let s = 0; s < 64; s++) acc[s] += wv * input[src + s];
            continue;
          }
          for (let ky = 0; ky < 3; ky++) {
            for (let kx = 0; kx < 3; kx++) {
              const wv = w[wb + ky * 3 + kx];
              if (wv === 0) continue;
              const base = c * 100 + ky * 10 + kx;
              for (let y = 0; y < 8; y++) {
                const p = base + y * 10, a = y * 8;
                acc[a] += wv * pad[p]; acc[a + 1] += wv * pad[p + 1];
                acc[a + 2] += wv * pad[p + 2]; acc[a + 3] += wv * pad[p + 3];
                acc[a + 4] += wv * pad[p + 4]; acc[a + 5] += wv * pad[p + 5];
                acc[a + 6] += wv * pad[p + 6]; acc[a + 7] += wv * pad[p + 7];
              }
            }
          }
        }
        const dst = o * 64;
        if (relu) for (let s = 0; s < 64; s++) out[dst + s] = acc[s] > 0 ? acc[s] : 0;
        else for (let s = 0; s < 64; s++) out[dst + s] = acc[s];
      }
    }

    /** planes: Float32Array(112 * 64). Returns the raw policy output, 80 x 64. */
    forward(planes) {
      const F = this.filters;
      const x = new Float32Array(F * 64), t = new Float32Array(F * 64), u = new Float32Array(F * 64);
      this.conv(this.input, planes, x, true);
      const pooled = new Float32Array(F), s = new Float32Array(2 * F);
      for (const bl of this.blocks) {
        this.conv(bl.c1, x, t, true);
        this.conv(bl.c2, t, u, false);
        // squeeze and excite: a per-channel scale and shift learned from the channel averages
        for (let c = 0; c < F; c++) {
          let sum = 0;
          for (let q = 0; q < 64; q++) sum += u[c * 64 + q];
          pooled[c] = sum / 64;
        }
        const h = new Float32Array(bl.se);
        for (let j = 0; j < bl.se; j++) {
          let v = bl.b1[j];
          for (let c = 0; c < F; c++) v += bl.w1[j * F + c] * pooled[c];
          h[j] = v > 0 ? v : 0;
        }
        for (let o = 0; o < 2 * F; o++) {
          let v = bl.b2[o];
          for (let j = 0; j < bl.se; j++) v += bl.w2[o * bl.se + j] * h[j];
          s[o] = v;
        }
        for (let c = 0; c < F; c++) {
          const gamma = 1 / (1 + Math.exp(-s[c])), beta = s[F + c];
          for (let q = 0; q < 64; q++) {
            const i = c * 64 + q;
            const v = gamma * u[i] + beta + x[i];
            x[i] = v > 0 ? v : 0;
          }
        }
      }
      this.conv(this.pol1, x, t, true);
      const out = new Float32Array(OUT_PLANES * 64);
      this.conv(this.pol, t, out, false);
      return out;
    }
  }

  /* ================= DESCRIBING A POSITION ================= */

  function parseFen(fen) {
    const [placement, turn, castling, ep, half] = fen.trim().split(/\s+/);
    const board = new Array(64).fill(null); // index (rank - 1) * 8 + file
    let r = 7, f = 0;
    for (const ch of placement) {
      if (ch === '/') { r--; f = 0; } else if (/\d/.test(ch)) f += +ch; else { board[r * 8 + f] = ch; f++; }
    }
    return { board, turn, castling: castling || '-', ep: ep || '-', half: +half || 0, key: `${placement} ${turn} ${castling}` };
  }

  /** The board just before the double pawn step that the en passant square shows. */
  function undoDoubleStep(pos) {
    const b = pos.board.slice();
    const file = pos.ep.charCodeAt(0) - 97, rank = +pos.ep[1];
    if (rank === 3) { b[3 * 8 + file] = null; b[1 * 8 + file] = 'P'; }
    else if (rank === 6) { b[4 * 8 + file] = null; b[6 * 8 + file] = 'p'; }
    return b;
  }

  /**
   * The 112 input planes for the last of these positions (FEN strings, from the
   * game's start to now), as lc0 builds them for this network: up to eight
   * positions, newest first, 13 planes each (the side to move's six piece
   * kinds, the opponent's six, and "this position has occurred before"), then
   * castling rights, side to move, the fifty-move counter and a plane of ones.
   * Everything is seen from the side to move, so for Black the ranks are
   * mirrored. A game that began from a custom position repeats its first
   * position to fill the history, as lc0 does by default.
   */
  function encode(fens) {
    const P = fens.map(parseFen);
    const n = P.length, cur = P[n - 1], us = cur.turn, mirror = us === 'b';
    const planes = new Float32Array(112 * 64);
    const fill = (plane, v) => planes.fill(v, plane * 64, plane * 64 + 64);
    const fromStart = P[0].key === START_KEY;
    for (let i = 0; i < 8; i++) {
      const idx = n - 1 - i;
      if (idx < 0 && fromStart) break;
      const pos = P[Math.max(idx, 0)];
      const board = idx < 0 && pos.ep !== '-' ? undoDoubleStep(pos) : pos.board;
      for (let sq = 0; sq < 64; sq++) {
        const ch = board[sq];
        if (!ch) continue;
        const color = ch === ch.toUpperCase() ? 'w' : 'b';
        const kind = 'pnbrqk'.indexOf(ch.toLowerCase());
        const rank = sq >> 3, file = sq & 7;
        const row = mirror ? 7 - rank : rank;
        planes[(i * 13 + (color === us ? 0 : 6) + kind) * 64 + row * 8 + file] = 1;
      }
      if (idx > 0) {
        for (let j = 0; j < idx; j++) if (P[j].key === pos.key) { fill(i * 13 + 12, 1); break; }
      }
    }
    const c = cur.castling;
    const [ourQ, ourK, theirQ, theirK] = us === 'w' ? ['Q', 'K', 'q', 'k'] : ['q', 'k', 'Q', 'K'];
    if (c.includes(ourQ)) fill(104, 1);
    if (c.includes(ourK)) fill(105, 1);
    if (c.includes(theirQ)) fill(106, 1);
    if (c.includes(theirK)) fill(107, 1);
    if (us === 'b') fill(108, 1);
    fill(109, cur.half);
    fill(111, 1);
    return planes;
  }

  /* ================= READING THE ANSWER ================= */

  let moveIndex = null;
  function tables() {
    const T = root.MaiaTables || (typeof require === 'function' ? require('./maia-tables.js') : null);
    if (!moveIndex) { moveIndex = new Map(); T.MOVES.forEach((m, i) => moveIndex.set(m, i)); }
    return T;
  }

  /** A legal move (chess.js style: from, to, flags, promotion) in the network's own terms. */
  function nnMove(m, us) {
    let from = m.from, to = m.to;
    if (m.flags && m.flags.includes('k')) to = 'h' + from[1];      // lc0 writes castling as king takes rook
    else if (m.flags && m.flags.includes('q')) to = 'a' + from[1];
    if (us === 'b') { from = from[0] + (9 - +from[1]); to = to[0] + (9 - +to[1]); }
    return from + to + (m.promotion && m.promotion !== 'n' ? m.promotion : '');
  }

  /** Probability of each legal move: a softmax over the network's scores. */
  function moveProbabilities(out, moves, us, temperature = 1) {
    const T = tables();
    const scores = moves.map((m) => {
      const idx = moveIndex.get(nnMove(m, us));
      if (idx === undefined) throw new Error('move not in the network table: ' + nnMove(m, us));
      return out[T.OUT_INDEX[idx]] / temperature;
    });
    const top = Math.max(...scores);
    const e = scores.map((v) => Math.exp(v - top));
    const sum = e.reduce((a, b) => a + b, 0);
    return moves.map((m, i) => ({ move: m, p: e[i] / sum }));
  }

  /**
   * Pick a move the way a player at this level might: at random, in proportion
   * to how likely the network thinks each move is, leaving out the very
   * unlikely ones (under 2%). Always picking the single likeliest move would
   * play the same game every time.
   */
  function pickMove(probs, rng = Math.random, floor = 0.02) {
    let pool = probs.filter((x) => x.p >= floor);
    if (!pool.length) pool = [probs.reduce((a, b) => (b.p > a.p ? b : a))];
    const total = pool.reduce((a, b) => a + b.p, 0);
    let r = rng() * total;
    for (const x of pool) { r -= x.p; if (r <= 0) return x; }
    return pool[pool.length - 1];
  }

  /* ================= ON THE PAGE ================= */

  /**
   * Loads Maia models as they are needed and runs them in a Web Worker, so the
   * page stays smooth while they work. If workers are unavailable, they run on
   * the page instead.
   *   loadModel(name) -> Promise<ArrayBuffer>
   *   createWorker()  -> Worker, or null
   */
  class MaiaClient {
    constructor({ loadModel, createWorker }) {
      this.loadModel = loadModel;
      this.worker = null;
      try { this.worker = createWorker ? createWorker() : null; } catch (e) { this.worker = null; }
      this.local = {};          // networks on the page, when there is no worker
      this.models = new Map();  // name -> promise that it is loaded
      this.pending = new Map();
      this.nextId = 1;
      if (this.worker) {
        this.worker.onmessage = (e) => {
          const p = this.pending.get(e.data.id);
          if (!p) return;
          this.pending.delete(e.data.id);
          if (e.data.error) p.reject(new Error(e.data.error)); else p.resolve(e.data);
        };
        this.worker.onerror = (e) => {
          // A worker that cannot start: use the page from now on.
          this.worker = null; this.models.clear();
          for (const p of this.pending.values()) p.reject(new Error('Maia worker failed'));
          this.pending.clear();
          if (e && e.preventDefault) e.preventDefault();
        };
      }
    }
    call(msg, transfer) {
      return new Promise((resolve, reject) => {
        const id = this.nextId++;
        this.pending.set(id, { resolve, reject });
        this.worker.postMessage(Object.assign({ id }, msg), transfer || []);
      });
    }
    /** Resolves when this model is loaded. A failed load can be tried again. */
    ensure(name) {
      if (this.models.has(name)) return this.models.get(name);
      const promise = (async () => {
        const buf = await this.loadModel(name);
        if (this.worker) {
          try { await this.call({ type: 'load', name, buffer: buf }, [buf]); return; }
          catch (e) { this.worker = null; }
          this.local[name] = new MaiaNet(await this.loadModel(name));
        } else this.local[name] = new MaiaNet(buf);
      })();
      this.models.set(name, promise);
      promise.catch(() => this.models.delete(name));
      return promise;
    }
    /** Probabilities of the legal moves in the last of these positions. */
    async probabilities(name, fens, moves, temperature = 1) {
      await this.ensure(name);
      const planes = encode(fens);
      const out = this.worker
        ? (await this.call({ type: 'run', name, planes }, [planes.buffer])).out
        : this.local[name].forward(planes);
      return moveProbabilities(out, moves, parseFen(fens[fens.length - 1]).turn, temperature);
    }
    /** One move from a mix of settings, [{ net, temp, share }] (see js/engine.js). */
    async play(mix, fens, moves, rng = Math.random) {
      const s = chooseSetting(mix, rng);
      return pickMove(await this.probabilities(s.net, fens, moves, s.temp), rng, floorFor(s.temp)).move;
    }
  }

  function chooseSetting(mix, rng) {
    let r = rng();
    for (const s of mix) { r -= s.share; if (r <= 0) return s; }
    return mix[mix.length - 1];
  }
  /** Moves less likely than this are never played. Careless settings may play anything. */
  const floorFor = (temp) => Math.min(0.02, Math.max(0, 0.02 * (1.5 - temp) / 0.5));

  const API = { MaiaNet, readWeights, encode, parseFen, nnMove, moveProbabilities, pickMove, chooseSetting, floorFor, MaiaClient };

  /* ================= IN A WORKER ================= */
  const inWorker = typeof importScripts === 'function' && typeof document === 'undefined' && typeof module === 'undefined';
  if (inWorker) {
    const nets = {};
    self.onmessage = (e) => {
      const m = e.data;
      try {
        if (m.type === 'load') {
          nets[m.name] = new MaiaNet(m.buffer);
          self.postMessage({ id: m.id, ok: true });
        } else if (m.type === 'run') {
          if (!nets[m.name]) throw new Error('model not loaded: ' + m.name);
          const out = nets[m.name].forward(m.planes);
          self.postMessage({ id: m.id, out }, [out.buffer]);
        }
      } catch (err) {
        self.postMessage({ id: m.id, error: err && err.message ? err.message : String(err) });
      }
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.Maia = API;
})(typeof self !== 'undefined' ? self : this);

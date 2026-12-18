#!/usr/bin/env node
/*
 * Packs the whole game into ONE self-contained HTML file that can be emailed
 * or opened by double-clicking. No server or internet connection needed.
 *
 *   node tools/build-single-file.js
 *
 * Output: dist/parlor-chess.html (about 8 MB: the Maia networks are about
 * 5 MB of it, the Stockfish engine most of the rest)
 *
 * What it does:
 *   - inlines css/style.css with the two fonts embedded as base64
 *   - inlines every script in its original order
 *   - embeds the favicon
 *   - embeds the Stockfish engine as text the page turns into a background
 *     worker. A page opened as a file may not load the engine's .wasm file,
 *     so its bytes go inside the worker code, and the worker's one request
 *     for that file is answered from them.
 *   - embeds the three Maia networks (base64) and js/maia.js as text, so the
 *     human-style levels can run in a worker without loading any file
 *   - drops the web-app manifest and the service worker, which only work when
 *     the game is served from a website
 *
 * Run it again after changing anything in index.html, css/, js/, fonts/ or
 * vendor/.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'dist');
const OUT_FILE = path.join(OUT_DIR, 'parlor-chess.html');
const SF_JS = 'vendor/stockfish/stockfish-19-lite-single.js';
const SF_WASM = 'vendor/stockfish/stockfish-19-lite-single.wasm';

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const b64 = (rel) => fs.readFileSync(path.join(ROOT, rel)).toString('base64');
const dataUri = (rel, mime) => `data:${mime};base64,${b64(rel)}`;

function replaceOnce(html, pattern, replacement, label) {
  const matches = html.match(new RegExp(pattern.source, pattern.flags.replace('g', '') + 'g'));
  if (!matches || matches.length !== 1)
    throw new Error(`expected exactly one ${label}, found ${matches ? matches.length : 0}`);
  return html.replace(pattern, () => replacement);
}

function inlineCss(rel) {
  const cssDir = path.dirname(rel);
  return read(rel).replace(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g, (whole, ref) => {
    if (/^(data:|#|https?:)/.test(ref)) return whole;
    const mime = { '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' }[path.extname(ref)];
    if (!mime) throw new Error(`don't know how to embed ${ref} from ${rel}`);
    return `url('${dataUri(path.join(cssDir, ref), mime)}')`;
  });
}

function guardScript(src, rel) {
  if (/<\/script/i.test(src)) throw new Error(`${rel} contains "</script", cannot inline safely`);
  return src;
}

// The engine worker: a small prelude that answers the fetch for
// "embedded-stockfish.wasm" from bytes stored in the prelude, then the
// engine's own loader unchanged. js/engine.js starts the worker with that
// name after "#", which is where the loader looks for its wasm address.
function engineWorkerSource() {
  const prelude = `/* Parlor Chess single-file build: Stockfish's wasm, embedded. */
(function () {
  var B = "${b64(SF_WASM)}";
  var bytes = Uint8Array.from(atob(B), function (c) { return c.charCodeAt(0); });
  var realFetch = self.fetch && self.fetch.bind(self);
  self.fetch = function (url, opts) {
    if (String(url).indexOf('embedded-stockfish.wasm') > -1)
      return Promise.resolve(new Response(bytes, { status: 200, headers: { 'Content-Type': 'application/wasm' } }));
    return realFetch(url, opts);
  };
})();
`;
  return guardScript(prelude + read(SF_JS), SF_JS);
}

let html = read('index.html');

html = replaceOnce(html, /\s*<link rel="manifest"[^>]*>/, '', 'manifest link');
html = html.replace(/\s*<link rel="preload"[^>]*>/g, '');
html = replaceOnce(html, /\s*<!-- Offline support\.[\s\S]*?<\/script>/, '', 'service worker block');

const icon = dataUri('icons/icon-192.png', 'image/png');
html = replaceOnce(html, /<link rel="icon" href="[^"]*">/, `<link rel="icon" href="${icon}">`, 'icon link');
html = replaceOnce(html, /<link rel="apple-touch-icon" href="[^"]*">/, `<link rel="apple-touch-icon" href="${icon}">`, 'apple-touch-icon link');

html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, rel) =>
  `<style>/* ${rel} */\n${inlineCss(rel)}\n</style>`);

html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, rel) =>
  `<script>/* ${rel} */\n${guardScript(read(rel), rel)}\n</script>`);

// The engine source, Maia's worker code and its networks go before the
// scripts, as inert text.
const MAIA_MODELS = fs.readdirSync(path.join(ROOT, 'vendor/maia')).filter((f) => /^maia-\d+\.bin$/.test(f)).sort();
if (MAIA_MODELS.length !== 3) throw new Error('expected three Maia models in vendor/maia, found ' + MAIA_MODELS.length);
const maiaBlocks = MAIA_MODELS.map((f) =>
  `<script type="text/plain" id="model-${f.replace('.bin', '')}">${b64('vendor/maia/' + f)}</script>`).join('\n');
html = replaceOnce(html, /<script>\/\* vendor\/chess\.js/,
  `<script type="text/plain" id="stockfish-src">${engineWorkerSource()}</script>\n` +
  `<script type="text/plain" id="maia-src">${guardScript(read('js/maia.js'), 'js/maia.js')}</script>\n` +
  `${maiaBlocks}\n<script>/* vendor/chess.js`, 'first inlined script');

const leftover = html.match(/\s(?:src|href)="(?!data:|#|https?:)[^"]+"/g);
if (leftover) throw new Error('still references local files: ' + leftover.join(', '));

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT_FILE, html);
console.log(`wrote ${path.relative(ROOT, OUT_FILE)} (${(Buffer.byteLength(html) / 1024 / 1024).toFixed(1)} MB)`);

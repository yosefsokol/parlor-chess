/*
 * Service worker for Parlor Chess: precache everything on install, then serve
 * from the cache first. The game makes no network calls of its own, so once
 * installed it never needs the network again.
 *
 * IMPORTANT: raise CACHE_VERSION whenever any precached file changes, or
 * installed copies keep the old files.
 */
'use strict';

const CACHE_VERSION = 'v7';
const CACHE_NAME = `parlor-chess-${CACHE_VERSION}`;

const PRECACHE = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/pieces.js',
  './js/engine.js',
  './js/rating.js',
  './js/analysis.js',
  './js/openings.js',
  './js/sound.js',
  './js/faces.js',
  './js/characters.js',
  './js/chat.js',
  './js/lessons.js',
  './js/ui.js',
  './js/maia-tables.js',
  './js/maia.js',
  './vendor/chess.js/chess.js',
  './vendor/stockfish/stockfish-19-lite-single.js',
  './vendor/stockfish/stockfish-19-lite-single.wasm',
  './vendor/maia/maia-1100.bin',
  './vendor/maia/maia-1500.bin',
  './vendor/maia/maia-1900.bin',
  './fonts/inter-var.woff2',
  './fonts/playfair-var.woff2',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' skips the browser's own cache, which could otherwise mix
  // files from the last version into this one.
  // No skipWaiting: a new version takes over at the next launch, never mid-game.
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names
        .filter((n) => n.startsWith('parlor-chess-') && n !== CACHE_NAME)
        .map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    event.respondWith(caches.match('./index.html').then((hit) => hit || fetch(req)));
    return;
  }
  // ignoreSearch: the engine worker may be requested with a #fragment or query.
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res && res.status === 200 && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((c) => c.put(req, copy));
      }
      return res;
    }))
  );
});

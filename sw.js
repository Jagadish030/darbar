/* Offline cache: solo games work without internet once loaded */
const V = 'darbar-v6';
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll([
    './', 'index.html', 'config.js', 'manifest.webmanifest', 'css/app.css', 'css/table.css', 'css/cards.css',
    'js/lib/peerjs.min.js', 'js/core/util.js', 'js/core/store.js', 'js/core/audio.js', 'js/core/net.js', 'js/core/host.js',
    'js/games/melds.js', 'js/games/tricks.js', 'js/games/poker-eval.js', 'js/games/rummy13.js', 'js/games/poker.js', 'js/games/teenpatti.js',
    'js/games/courtpiece.js', 'js/games/twentynine.js', 'js/games/callbreak.js', 'js/games/judgement.js', 'js/games/bluff.js', 'js/games/gadha.js', 'js/games/sevens.js', 'js/games/bhabhi.js',
    'js/games/hearts.js', 'js/games/spades.js', 'js/games/gin.js', 'js/games/bridge.js', 'js/games/canasta.js', 'js/games/blackjack.js', 'js/games/solitaire.js', 'js/games/freecell.js',
    'js/ui/qr.js', 'js/ui/cardface.js', 'js/ui/table.js', 'js/ui/app.js',
    'fonts/bodoni-moda-latin-500-normal.woff2', 'fonts/bodoni-moda-latin-600-normal.woff2', 'fonts/bodoni-moda-latin-700-normal.woff2',
    'fonts/manrope-latin-400-normal.woff2', 'fonts/manrope-latin-500-normal.woff2', 'fonts/manrope-latin-600-normal.woff2', 'fonts/manrope-latin-700-normal.woff2', 'fonts/manrope-latin-800-normal.woff2',
    'icons/icon-192.png', 'icons/icon-512.png',
  ])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { const cp = r.clone(); caches.open(V).then((c) => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
});

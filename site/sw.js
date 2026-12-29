// Keeps a copy of the game on the phone, so it opens with a weak signal or
// none. scripts/build.mjs fills in the version and the lists of files.
const PREFIX = 'spot-the-bot-';
const GAME = PREFIX + 'game-__VERSION__';
/** The model runners are big and rarely change, so an update to the game keeps them. */
const RUNNERS = PREFIX + 'runners';
const FILES = ['__FILES__'];
const RUNNER_FILES = ['__RUNNER_FILES__'];
const PATIENCE_MS = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(GAME)
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(cleanUp().then(() => self.clients.claim()));
});

/** Other pages on this site have caches of their own; only old ones of this game go. */
async function cleanUp() {
  for (const name of await caches.keys()) {
    if (name.startsWith(PREFIX) && name !== GAME && name !== RUNNERS) await caches.delete(name);
  }
  const wanted = RUNNER_FILES.map((file) => new URL(file, self.location).href);
  const runners = await caches.open(RUNNERS);
  for (const request of await runners.keys()) if (!wanted.includes(request.url)) await runners.delete(request);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((request.mode === 'navigate' ? page(request) : asset(request)).then(isolated));
});

/** The page itself: the newest one if the network answers soon, the saved one if not. */
async function page(request) {
  const saved = await caches.open(GAME).then((cache) => cache.match('./index.html'));
  // Ask the site itself, not the browser's own cache, which can be ten minutes behind.
  const fresh = fetch(request, { cache: 'no-cache' });
  if (!saved) return fresh;
  const late = new Promise((resolve) => setTimeout(() => resolve(saved), PATIENCE_MS));
  return Promise.race([fresh.then((r) => (r.ok ? r : saved)).catch(() => saved), late]);
}

async function asset(request) {
  const saved = await caches.open(GAME).then((cache) => cache.match(request));
  if (saved) return saved;
  if (!RUNNER_FILES.some((file) => new URL(file, self.location).href === request.url)) return fetch(request);
  const runners = await caches.open(RUNNERS);
  const kept = await runners.match(request);
  if (kept) return kept;
  const fresh = await fetch(request);
  if (fresh.ok) await runners.put(request, fresh.clone()).catch(() => {});
  return fresh;
}

/**
 * Browsers only let a page use several processor cores at once when it comes
 * with these headers. GitHub Pages can't send them, so they're added here. It
 * makes the AI faster in browsers that can't run it on the graphics chip.
 */
function isolated(response) {
  if (response.type === 'opaque' || response.type === 'error' || response.redirected || response.status === 304) return response;
  const headers = new Headers(response.headers);
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
  headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

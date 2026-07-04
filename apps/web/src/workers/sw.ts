/*
 * Service Worker de MIR EdTech (fuente TypeScript).
 * Se compila/copia a /public/sw.js (mantener ambos sincronizados; ver ServiceWorkerRegistrar).
 *
 * - Precache del app shell.
 * - network-first para navegación (fallback a /offline).
 * - stale-while-revalidate para estáticos.
 * - Background Sync: dispara el replay de la cola offline al reconectar.
 */
export {};

// Evitamos redeclarar `self` (colisiona con lib.dom): lo tipamos vía cast.
const sw = self as unknown as ServiceWorkerGlobalScope & typeof globalThis;

const CACHE_VERSION = 'mir-v1';
const APP_SHELL = `${CACHE_VERSION}-shell`;
const RUNTIME = `${CACHE_VERSION}-runtime`;

/** Rutas del app shell que precacheamos para arranque offline. */
const SHELL_URLS = ['/', '/today', '/offline'];

sw.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(APP_SHELL)
      .then((cache) => cache.addAll(SHELL_URLS))
      .then(() => sw.skipWaiting()),
  );
});

sw.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => !key.startsWith(CACHE_VERSION)).map((key) => caches.delete(key)),
        ),
      )
      .then(() => sw.clients.claim()),
  );
});

sw.addEventListener('fetch', (event) => {
  const { request } = event;

  // Nunca cacheamos mutaciones ni el proxy de API (van por la cola offline).
  if (request.method !== 'GET' || request.url.includes('/api/')) {
    return;
  }

  // Navegación: network-first con fallback al shell offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(APP_SHELL);
        return (
          (await cache.match(request)) ?? (await cache.match('/offline')) ?? Response.error()
        );
      }),
    );
    return;
  }

  // Estáticos: stale-while-revalidate.
  event.respondWith(
    caches.open(RUNTIME).then(async (cache) => {
      const cached = await cache.match(request);
      const network = fetch(request)
        .then((response) => {
          if (response.ok) void cache.put(request, response.clone());
          return response;
        })
        .catch(() => cached ?? Response.error());
      return cached ?? network;
    }),
  );
});

/** Background Sync: notifica a los clientes para que hagan replay de la cola. */
sw.addEventListener('sync', (event) => {
  const syncEvent = event as ExtendableEvent & { tag: string };
  if (syncEvent.tag === 'mir-sync-mutations') {
    syncEvent.waitUntil(
      sw.clients.matchAll().then((clients) => {
        for (const client of clients) {
          client.postMessage({ type: 'REPLAY_QUEUE' });
        }
      }),
    );
  }
});

/*
 * The service worker of nexcanvas: what makes it an installable web app, built as nextime and nexnotes build theirs.
 *
 * nexcanvas has no offline mode. Boards are live (Yjs over a WebSocket under /api), and nothing of them, of the
 * account or of its files ever lies in this worker's cache. It keeps the shell only:
 *  - The build writes its own stamp and the list of its hashed files into this file (vite.config.ts, plugin
 *    "service-worker"), so every build is a new worker. Without a build (Vite's dev server) nothing is kept.
 *  - Pages (every navigation outside NEVER): the network first; the kept start page only without network, when the
 *    server is down (502, 503, 504) or after PAGE_WAIT. Only an answer the server marks as the start page
 *    (X-Nexcanvas-Shell: 1) is kept.
 *  - Built files under /assets/ (their names carry a hash and never change): the kept one first.
 *  - /api/... (the API, /api/v1, the live WebSocket, photos and files), /mcp, /oauth, /.well-known, this worker
 *    itself and every other address: never touched, never kept.
 * Only answers of the own origin, of type "basic", not redirected, 200, without "no-store", are kept. Older caches go
 * when a new worker takes over; the first worker takes over at once, a later one when the page says so ("Neu laden").
 */
'use strict'

const VERSION = '__NEXCANVAS_BUILD__'
const SHELL = /* __NEXCANVAS_SHELL__ */ []
const BUILT = !VERSION.startsWith('__')
const PREFIX = 'nexcanvas-shell-'
const CACHE = PREFIX + VERSION
/** The start page, the same for every address of the app. */
const START = '/index.html'
/** How long a page may take before the kept start page shows. */
const PAGE_WAIT = 4000
/** The server's mark on the start page: the one answer to a navigation that may be kept. */
const SHELL_HEADER = 'x-nexcanvas-shell'
/** Addresses never touched: the API (with /api/v1, the live connection and the media), the AI tools, the consent page
 * of programs and their metadata. */
const NEVER = ['/api', '/mcp', '/oauth', '/.well-known']
/** A proxy's answers while the server is down. */
const DOWN = [502, 503, 504]

// ---- What happens to a request -----------------------------------------------------------------------------------------

/** `page`, `asset`, or `network` (not touched here). */
function strategy(request, origin, built) {
  const url = new URL(request.url)
  if (url.origin !== origin) return 'network'
  if (request.method !== 'GET') return 'network'
  if (NEVER.some((path) => url.pathname === path || url.pathname.startsWith(path + '/'))) return 'network'
  if (!built || url.pathname === '/sw.js') return 'network'
  if (request.mode === 'navigate') return 'page'
  if (url.pathname.startsWith('/assets/')) return 'asset'
  return 'network'
}

/** Whether an answer may be kept: the own origin's, whole, not redirected, not forbidden to keep. A page only when the
 * server marked it as the start page; a built file never as a page (the start page the server gives for a missing
 * file). */
function keepable(response, kind) {
  if (!response || response.status !== 200 || response.type !== 'basic' || response.redirected) return false
  if (/no-store/i.test(response.headers.get('cache-control') || '')) return false
  const type = response.headers.get('content-type') || ''
  if (kind === 'page') return response.headers.get(SHELL_HEADER) === '1' && type.includes('text/html')
  return !type.includes('text/html')
}

async function keep(key, response, kind) {
  if (!keepable(response, kind)) return false
  const cache = await caches.open(CACHE)
  await cache.put(key, response)
  return true
}

/** Waits `ms`, then gives `value`. */
function after(ms, value) {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms))
}

async function page(request) {
  const kept = await caches.match(START)
  const network = fetch(request).then(async (response) => {
    await keep(START, response.clone(), 'page').catch(() => false)
    return response
  })
  if (!kept) return network
  const answer = network.then((response) => (DOWN.includes(response.status) ? kept : response)).catch(() => kept)
  return Promise.race([answer, after(PAGE_WAIT, kept)])
}

async function asset(request) {
  const kept = await caches.match(request)
  if (kept) return kept
  const response = await fetch(request)
  await keep(request, response.clone(), 'asset').catch(() => false)
  return response
}

// ---- Events ----------------------------------------------------------------------------------------------------------

self.addEventListener('fetch', (event) => {
  const how = strategy(event.request, self.location.origin, BUILT)
  if (how === 'network') return
  event.respondWith(how === 'page' ? page(event.request) : asset(event.request))
})

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      if (BUILT) {
        // One by one and checked like every other answer: a proxy that sends the sign-in of another site instead of
        // the start page leaves the cache empty, never wrong.
        await Promise.allSettled(
          [START, ...SHELL].map(async (path) => {
            const response = await fetch(new Request(path, { cache: 'reload' }))
            await keep(path, response, path === START ? 'page' : 'asset')
          }),
        )
      }
      // The first worker takes over at once; a new one waits until the page says "reload" (or every tab is closed),
      // so a board open while drawing never loses the files of its own build.
      if (!self.registration.active || !BUILT) await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      await Promise.all(names.filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name)))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('message', (event) => {
  const data = event.data || {}
  const port = event.ports && event.ports[0]
  if (data.type === 'nexcanvas-update') return void self.skipWaiting()
  // Which build this worker holds: the page takes it over silently when it is its own (a hard reload passed it by).
  if (data.type === 'nexcanvas-shell' && port) return void port.postMessage({ version: VERSION, shell: SHELL })
})

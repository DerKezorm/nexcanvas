/**
 * The service worker (`public/sw.js`) as it runs, in a small stand-in of a worker's world, as nextime tests its own:
 * what happens to a request, what may be kept, and that a new build waits for "Neu laden" while the first takes over at
 * once. nexcanvas has no offline mode: the worker keeps the start page and the hashed built files, and never touches
 * the API, the live connection, media, /mcp or /oauth. The file is read as it ships; the build's marks are filled in as
 * the build does (`vite.config.ts`).
 */
type Files = { readFileSync: (file: string, encoding: string) => string }
const fsName = 'node:fs'
const files = (await import(/* @vite-ignore */ fsName)) as Files
const SOURCE = files.readFileSync('public/sw.js', 'utf-8')
const CONFIG = files.readFileSync('vite.config.ts', 'utf-8')
const MANIFEST = JSON.parse(files.readFileSync('public/manifest.webmanifest', 'utf-8')) as Record<string, unknown>
const INDEX = files.readFileSync('index.html', 'utf-8')

const ORIGIN = 'https://nexcanvas.example.com'
const SHELL = ['/assets/index-abc.js', '/assets/index-abc.css']

type FakeResponse = { status: number; type: string; redirected: boolean; headers: Headers; body: string; clone: () => FakeResponse }

function answer(body: string, init: { status?: number; type?: string; redirected?: boolean; headers?: Record<string, string> } = {}): FakeResponse {
  return {
    status: init.status ?? 200,
    type: init.type ?? 'basic',
    redirected: init.redirected ?? false,
    headers: new Headers(init.headers ?? {}),
    body,
    clone(this: FakeResponse) {
      return { ...this }
    },
  }
}

const shell = (body = 'shell') => answer(body, { headers: { 'content-type': 'text/html; charset=utf-8', 'x-nexcanvas-shell': '1' } })
const script = (body = 'js') => answer(body, { headers: { 'content-type': 'text/javascript' } })

function keyOf(request: string | { url: string }, ignoreSearch = false): string {
  const url = new URL(typeof request === 'string' ? request : request.url, ORIGIN)
  if (ignoreSearch) url.search = ''
  return url.href
}

function fakeCaches() {
  const stores = new Map<string, Map<string, FakeResponse>>()
  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map())
    const store = stores.get(name)!
    return {
      put: async (request: string | { url: string }, response: FakeResponse) => void store.set(keyOf(request), response),
      keys: async () => [...store.keys()].map((url) => ({ url })),
      delete: async (request: { url: string }) => store.delete(keyOf(request)),
      match: async (request: string | { url: string }, options: { ignoreSearch?: boolean } = {}) => {
        for (const [key, value] of store) if (keyOf(key, options.ignoreSearch) === keyOf(request, options.ignoreSearch)) return value
        return undefined
      },
    }
  }
  return {
    stores,
    open,
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
    match: async (request: string | { url: string }, options: { ignoreSearch?: boolean } = {}) => {
      for (const name of stores.keys()) {
        const found = await (await open(name)).match(request, options)
        if (found) return found
      }
      return undefined
    },
    all: () => [...stores.values()].flatMap((store) => [...store.keys()]),
  }
}

type Listener = (event: Record<string, unknown>) => void

function load({ built = true, shellFiles = SHELL, version = 'b1', active = null as unknown } = {}) {
  let code = SOURCE
  if (built) code = code.replace("'__NEXCANVAS_BUILD__'", JSON.stringify(version)).replace('/* __NEXCANVAS_SHELL__ */ []', JSON.stringify(shellFiles))
  const listeners: Record<string, Listener> = {}
  const self = {
    addEventListener: (type: string, listener: Listener) => void (listeners[type] = listener),
    location: { origin: ORIGIN },
    registration: { active },
    skipWaiting: vi.fn(async () => undefined),
    clients: { claim: vi.fn(async () => undefined) },
  }
  const caches = fakeCaches()
  const fetch = vi.fn(async (_input?: unknown): Promise<FakeResponse> => {
    throw new TypeError('Failed to fetch')
  })
  const RequestLike = function (this: { url: string }, url: string) {
    this.url = new URL(url, ORIGIN).href
  } as unknown as typeof Request
  const api = new Function('self', 'caches', 'fetch', 'Request', code + '\nreturn { strategy, keepable, CACHE }')(self, caches, fetch, RequestLike) as {
    strategy: (request: { url: string; method: string; mode?: string }, origin: string, built: boolean) => string
    keepable: (response: FakeResponse | null, kind: string) => boolean
    CACHE: string
  }
  return { api, listeners, caches, fetch, self }
}

type World = ReturnType<typeof load>

const request = (path: string, init: { method?: string; mode?: string; origin?: string } = {}) => ({
  url: (init.origin ?? ORIGIN) + path,
  method: init.method ?? 'GET',
  mode: init.mode ?? 'cors',
})

function fetchEvent(world: World, req: Record<string, unknown>) {
  let answered: Promise<unknown> | null = null
  world.listeners.fetch({ request: req, respondWith: (promise: Promise<unknown>) => void (answered = Promise.resolve(promise)) })
  return answered as Promise<unknown> | null
}

async function lifecycle(world: World, type: 'install' | 'activate') {
  const waits: Promise<unknown>[] = []
  world.listeners[type]({ waitUntil: (promise: Promise<unknown>) => void waits.push(promise) })
  await Promise.all(waits)
}

async function message(world: World, data: Record<string, unknown>): Promise<unknown> {
  let reply: unknown = undefined
  world.listeners.message({ data, ports: [{ postMessage: (value: unknown) => void (reply = value) }] })
  return reply
}

describe('the installable web app', () => {
  it('the start page names the manifest and the symbol; the manifest makes it an app with its own symbols', () => {
    expect(INDEX).toContain('<link rel="manifest" href="/manifest.webmanifest" />')
    expect(INDEX).toContain('rel="apple-touch-icon" href="/icons/apple-touch-icon.png')
    expect(INDEX).toContain('name="apple-mobile-web-app-capable" content="yes"')
    expect(MANIFEST.display).toBe('standalone')
    expect(MANIFEST.name).toBe('nexcanvas')
    expect(MANIFEST.start_url).toBe('/')
    // nexcanvas' own page background (styles/index.css, the dark side), as the start page's theme-color.
    expect(MANIFEST.theme_color).toBe('#0b0b0f')
    expect(INDEX).toContain(`<meta name="theme-color" content="${MANIFEST.theme_color as string}" />`)
    const icons = MANIFEST.icons as { src: string; sizes: string; purpose: string }[]
    expect(icons.map((icon) => `${icon.sizes} ${icon.purpose}`).sort()).toEqual(['192x192 any', '192x192 maskable', '512x512 any', '512x512 maskable'])
    for (const path of [...icons.map((icon) => icon.src), '/icons/apple-touch-icon.png']) {
      expect(files.readFileSync(`public${path.split('?')[0]}`, 'binary').startsWith('\x89PNG'), path).toBe(true)
    }
    // The build writes its marks into the worker, and the worker carries both marks.
    expect(CONFIG).toContain('serviceWorker()')
    expect(SOURCE).toContain("'__NEXCANVAS_BUILD__'")
    expect(SOURCE).toContain('/* __NEXCANVAS_SHELL__ */ []')
  })

  it('pages and built files are the worker\'s; the API, the live board, media, /mcp, /oauth and other sites never', () => {
    const { api } = load()
    const at = (path: string, init?: Parameters<typeof request>[1]) => api.strategy(request(path, init), ORIGIN, true)
    expect(at('/', { mode: 'navigate' })).toBe('page')
    expect(at('/b/12', { mode: 'navigate' })).toBe('page')
    expect(at('/settings/connections', { mode: 'navigate' })).toBe('page')
    expect(at('/assets/index-abc.js')).toBe('asset')
    expect(at('/assets/pdfjs-xyz.js')).toBe('asset')
    for (const path of [
      '/api/boards',
      '/api/boards/12/live',
      '/api/media/7',
      '/api/v1/boards',
      '/api/v1/boards/1/picture.svg',
      '/api/mcp',
      '/api',
      '/mcp/requests/3',
      '/oauth/authorize',
      '/.well-known/oauth-authorization-server',
      '/sw.js',
      '/manifest.webmanifest',
      '/logo.svg',
      '/theme.js',
      '/icons/icon-192.png',
      '/pdfjs/cmaps/UniJIS-UCS2-H.bcmap',
    ])
      expect(at(path), path).toBe('network')
    // Opened as pages, they are not the app's start page either.
    for (const path of ['/api/media/7', '/api/v1/boards', '/oauth/authorize?client_id=x', '/mcp/requests/3']) expect(at(path, { mode: 'navigate' }), path).toBe('network')
    expect(at('/b/12', { mode: 'navigate', origin: 'https://other.example' })).toBe('network')
    expect(at('/api/boards', { method: 'POST' })).toBe('network')
    // Without a build (the dev server) nothing is touched.
    expect(load({ built: false }).api.strategy(request('/b/12', { mode: 'navigate' }), ORIGIN, false)).toBe('network')
  })

  it('only whole answers of the own origin are kept, a page only with the mark of the start page', () => {
    const { api } = load()
    expect(api.keepable(shell(), 'page')).toBe(true)
    expect(api.keepable(answer('<h1>x</h1>', { headers: { 'content-type': 'text/html' } }), 'page')).toBe(false)
    expect(api.keepable({ ...shell(), redirected: true }, 'page')).toBe(false)
    expect(api.keepable({ ...shell(), type: 'opaque' }, 'page')).toBe(false)
    expect(api.keepable(answer('x', { status: 503, headers: { 'x-nexcanvas-shell': '1', 'content-type': 'text/html' } }), 'page')).toBe(false)
    expect(api.keepable(answer('{}', { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }), 'asset')).toBe(false)
    expect(api.keepable(script(), 'asset')).toBe(true)
    // The start page the server gives for a missing file is never kept as that file.
    expect(api.keepable(shell(), 'asset')).toBe(false)
  })

  it('install keeps the start page and the hashed files only; a page comes from the server, the kept one without it', async () => {
    const world = load()
    world.fetch.mockImplementation(async (input: unknown) => {
      const path = new URL(typeof input === 'string' ? input : (input as { url: string }).url, ORIGIN).pathname
      return path === '/index.html' ? shell('old build') : script()
    })
    await lifecycle(world, 'install')
    expect(world.caches.all().sort()).toEqual([`${ORIGIN}/assets/index-abc.css`, `${ORIGIN}/assets/index-abc.js`, `${ORIGIN}/index.html`])
    // With the network: the server's page (here a new build).
    world.fetch.mockImplementation(async () => shell('new build'))
    expect(((await fetchEvent(world, request('/b/12', { mode: 'navigate' }))) as FakeResponse).body).toBe('new build')
    // Without: the kept one.
    world.fetch.mockImplementation(async () => {
      throw new TypeError('Failed to fetch')
    })
    expect(((await fetchEvent(world, request('/b/12', { mode: 'navigate' }))) as FakeResponse).body).toBe('new build')
    // The server down behind a proxy: the kept one too.
    world.fetch.mockImplementation(async () => answer('bad gateway', { status: 502, headers: { 'content-type': 'text/html' } }))
    expect(((await fetchEvent(world, request('/', { mode: 'navigate' }))) as FakeResponse).body).toBe('new build')
    // What the worker leaves alone, it does not answer at all, and nothing of it lands in the cache.
    world.fetch.mockImplementation(async () => answer('{"boards": []}', { headers: { 'content-type': 'application/json' } }))
    expect(fetchEvent(world, request('/api/boards'))).toBeNull()
    expect(fetchEvent(world, request('/api/media/7', { mode: 'navigate' }))).toBeNull()
    expect(world.caches.all().filter((url) => !url.includes('/assets/') && !url.endsWith('/index.html'))).toEqual([])
  })

  it('the first worker takes over at once, a new build waits for "Neu laden"; old caches go', async () => {
    const first = load({ version: 'b1' })
    await lifecycle(first, 'install')
    expect(first.self.skipWaiting).toHaveBeenCalledTimes(1)
    const next = load({ version: 'b2', active: {} })
    next.caches.stores.set('nexcanvas-shell-b1', new Map())
    next.caches.stores.set('other-cache', new Map())
    await lifecycle(next, 'install')
    expect(next.self.skipWaiting).not.toHaveBeenCalled()
    await message(next, { type: 'nexcanvas-update' })
    expect(next.self.skipWaiting).toHaveBeenCalledTimes(1)
    await lifecycle(next, 'activate')
    expect([...next.caches.stores.keys()]).not.toContain('nexcanvas-shell-b1')
    expect([...next.caches.stores.keys()]).toContain('other-cache')
    expect(await message(next, { type: 'nexcanvas-shell' })).toEqual({ version: 'b2', shell: SHELL })
  })
})

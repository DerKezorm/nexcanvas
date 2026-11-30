import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { extname } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Where the proxy points. It can be redirected via NEXCANVAS_API.
const apiTarget = process.env.NEXCANVAS_API || 'http://127.0.0.1:8500'

/** The tab's icon with its checksum in the address. A browser keeps a tab icon per address and does not ask again,
 * so an icon that changed under the same address stayed old in the tab. */
function iconWithChecksum(): Plugin {
  return {
    name: 'icon-with-checksum',
    transformIndexHtml(html) {
      const sum = createHash('sha256').update(readFileSync(new URL('./public/logo.svg', import.meta.url))).digest('hex').slice(0, 12)
      return html.replace('href="/logo.svg"', `href="/logo.svg?v=${sum}"`)
    },
  }
}

/** What pdf.js reads besides the PDF: the character maps of Chinese, Japanese and Korean fonts (without them their
 * words stay blank), the 14 standard fonts a PDF may name without carrying them, the decoders of JPEG 2000 and
 * JBIG2 pictures and of colour profiles, and the CMYK profile. Served under /pdfjs/, in the build and in development.
 * Not quickjs: a PDF's scripts never run here. */
const PDFJS_DATA: Record<string, (name: string) => boolean> = {
  cmaps: () => true,
  standard_fonts: () => true,
  wasm: (name) => !name.startsWith('quickjs'),
  iccs: () => true,
}
const PDFJS_TYPES: Record<string, string> = { '.wasm': 'application/wasm', '.js': 'text/javascript', '.ttf': 'font/ttf', '.icc': 'application/vnd.iccprofile' }

function pdfjsData(): Plugin {
  const folder = (part: string) => new URL(`./node_modules/pdfjs-dist/${part}/`, import.meta.url)
  const files = (part: string) => readdirSync(folder(part)).filter(PDFJS_DATA[part])
  return {
    name: 'pdfjs-data',
    configureServer(server) {
      server.middlewares.use('/pdfjs', (request, response, next) => {
        const [part, name, ...rest] = (request.url ?? '').split('?')[0].split('/').filter(Boolean)
        if (rest.length || !part || !name || !(part in PDFJS_DATA) || !files(part).includes(name)) return next()
        response.setHeader('Content-Type', PDFJS_TYPES[extname(name)] ?? 'application/octet-stream')
        response.end(readFileSync(new URL(name, folder(part))))
      })
    },
    generateBundle() {
      for (const part of Object.keys(PDFJS_DATA)) {
        for (const name of files(part)) {
          this.emitFile({ type: 'asset', fileName: `pdfjs/${part}/${name}`, source: readFileSync(new URL(name, folder(part))) })
        }
      }
    },
  }
}

/** The built files the start page names itself (its script, its styles, the chunks it preloads): the shell the
 * service worker keeps (`public/sw.js`), as nextime's. Nothing else: no icons, no manifest, no data of pdf.js. */
export function namedAssets(html: string): string[] {
  const found = new Set<string>()
  for (const match of html.matchAll(/(?:src|href)="(\/assets\/[^"?#]+)"/g)) found.add(match[1])
  return [...found].sort()
}

/** The service worker learns its build: a stamp from the start page and the worker itself, and the files of the shell
 * (`public/sw.js`). A new build is a new worker, and its cache has a name of its own. */
function serviceWorker(): Plugin {
  let outDir = 'dist'
  return {
    name: 'service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir
    },
    writeBundle() {
      const root = new URL('./', import.meta.url)
      const dist = new URL(outDir.replace(/\\/g, '/') + '/', root)
      const html = readFileSync(new URL('index.html', dist), 'utf8')
      const worker = readFileSync(new URL('sw.js', dist), 'utf8')
      const shell = namedAssets(html)
      const stamp = createHash('sha256').update(html).update(worker).update(shell.join('\n')).digest('hex').slice(0, 16)
      const written = worker.replace("'__NEXCANVAS_BUILD__'", JSON.stringify(stamp)).replace('/* __NEXCANVAS_SHELL__ */ []', JSON.stringify(shell))
      if (written === worker) throw new Error('sw.js: the marks for the build are missing')
      writeFileSync(new URL('sw.js', dist), written)
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), iconWithChecksum(), pdfjsData(), serviceWorker()],
  build: {
    rollupOptions: {
      output: {
        // Libraries change rarely. In their own file, they stay cached in the browser after an update.
        // pdf.js and the picture export load only when a PDF lies on the board or someone exports.
        manualChunks(id) {
          if (id.includes('node_modules/pdfjs-dist')) return 'pdfjs'
          if (id.includes('node_modules/html-to-image')) return 'export'
          if (id.includes('node_modules')) return 'vendor'
          return undefined
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    css: false,
    // e2e/ is Playwright's (`npm run e2e`), not vitest's.
    exclude: ['node_modules/**', 'dist/**', 'e2e/**'],
  },
  server: {
    // Fixed port: if it is taken, Vite aborts instead of silently falling back to another one.
    port: 5500,
    strictPort: true,
    proxy: {
      // ws: the live connection of a board runs through the same address.
      '/api': { target: apiTarget, changeOrigin: false, ws: true },
    },
  },
  preview: {
    port: 5500,
    strictPort: true,
  },
})

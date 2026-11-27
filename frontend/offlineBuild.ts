import { createHash } from 'node:crypto'
import type { Plugin } from 'vite'

export function offlineBuild(): Plugin {
  return {
    name: 'wathiqa-offline-shell',
    apply: 'build',
    generateBundle(_options, bundle) {
      const shell = 'index.html'
      const assets = [
        shell,
        ...Object.keys(bundle)
          .filter((name) => name.startsWith('assets/'))
          .sort(),
      ]
      const version = createHash('sha256').update(assets.join('\n')).digest('hex').slice(0, 16)
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `
const SCOPE = self.registration.scope
const PREFIX = 'wathiqa-shell-' + SCOPE + '-'
const CACHE = PREFIX + ${JSON.stringify(version)}
const SHELL = new URL('index.html', SCOPE).href
const ASSETS = ${JSON.stringify(assets)}.map((asset) => new URL(asset, SCOPE).href)

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(
    ASSETS.map((asset) => new Request(asset, { cache: 'reload' })),
  )))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then(async (keys) => {
    await Promise.all(keys.filter((key) => key.startsWith(PREFIX) && key !== CACHE).map((key) => caches.delete(key)))
    await self.clients.claim()
  }))
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || !request.url.startsWith(SCOPE)) return
  const url = new URL(request.url)
  const api = new URL('api/', SCOPE)
  if (url.pathname.startsWith(api.pathname)) return
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.open(CACHE)).match(SHELL)))
  } else if (ASSETS.includes(url.href)) {
    event.respondWith(caches.open(CACHE).then(async (cache) => (await cache.match(url.href, { ignoreVary: true })) || fetch(request)))
  }
})
`,
      })
    },
  }
}

const CACHE_NAME = 'mousers-offline-v1'

function scopedUrl(path = '') {
  return new URL(path, self.registration.scope).toString()
}

async function cacheAppShell() {
  const cache = await caches.open(CACHE_NAME)
  const homeUrl = scopedUrl()
  const response = await fetch(homeUrl, { cache: 'reload' })
  if (!response.ok) throw new Error(`App shell returned ${response.status}`)

  await cache.put(homeUrl, response.clone())
  await cache.put(scopedUrl('index.html'), response.clone())

  const html = await response.text()
  const paths = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
    .map((match) => new URL(match[1], homeUrl))
    .filter((url) => url.origin === self.location.origin)
    .map((url) => url.toString())

  await cache.addAll([
    ...new Set(paths),
    scopedUrl('manifest.webmanifest'),
    scopedUrl('icons/icon.svg'),
  ])
}

self.addEventListener('install', (event) => {
  event.waitUntil(cacheAppShell().then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok) (await caches.open(CACHE_NAME)).put(scopedUrl(), response.clone())
          return response
        })
        .catch(async () => (
          await caches.match(scopedUrl())
          ?? await caches.match(scopedUrl('index.html'))
          ?? Response.error()
        )),
    )
    return
  }

  event.respondWith(
    caches.match(request).then((cached) => cached ?? fetch(request).then(async (response) => {
      if (response.ok) (await caches.open(CACHE_NAME)).put(request, response.clone())
      return response
    })),
  )
})

export function registerPwa(baseUrl = import.meta.env.BASE_URL): void {
  if (!('serviceWorker' in navigator)) return

  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(`${baseUrl}sw.js`).catch(() => {
      // Installation support must not block play in unsupported environments.
    })
  }, { once: true })
}

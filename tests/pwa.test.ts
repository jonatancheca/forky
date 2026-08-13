import { describe, expect, it, vi } from 'vitest'
import { registerPwa } from '../src/pwa'

describe('PWA registration', () => {
  it('registers the service worker after the page loads', () => {
    const register = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { register },
    })

    registerPwa('/game/')
    window.dispatchEvent(new Event('load'))

    expect(register).toHaveBeenCalledWith('/game/sw.js')
  })
})

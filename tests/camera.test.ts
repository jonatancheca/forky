import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BrowserCamera } from '../src/camera'

describe('BrowserCamera', () => {
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  })

  it('opens the preferred rear camera and releases every track', async () => {
    const stop = vi.fn()
    const stream = {
      getTracks: () => [{ stop }],
      getVideoTracks: () => [{ getSettings: () => ({ deviceId: 'rear' }) }],
    } as unknown as MediaStream
    const mediaDevices = {
      getUserMedia: vi.fn().mockResolvedValue(stream),
      enumerateDevices: vi.fn().mockResolvedValue([
        { kind: 'videoinput', deviceId: 'rear' },
        { kind: 'videoinput', deviceId: 'front' },
      ]),
    } as unknown as MediaDevices
    const camera = new BrowserCamera(mediaDevices)
    const video = document.createElement('video')

    await camera.start(video)

    expect(mediaDevices.getUserMedia).toHaveBeenCalledWith({
      audio: false,
      video: { facingMode: { ideal: 'environment' } },
    })
    expect(camera.hasMultipleCameras).toBe(true)
    expect(video.srcObject).toBe(stream)

    camera.stop()
    expect(stop).toHaveBeenCalledOnce()
  })

  it('propagates denied permissions', async () => {
    const denied = new DOMException('Denied', 'NotAllowedError')
    const mediaDevices = {
      getUserMedia: vi.fn().mockRejectedValue(denied),
      enumerateDevices: vi.fn(),
    } as unknown as MediaDevices

    await expect(new BrowserCamera(mediaDevices).start(document.createElement('video')))
      .rejects.toBe(denied)
  })

  it('rejects capture until video dimensions are ready', () => {
    const camera = new BrowserCamera({} as MediaDevices)
    expect(() => camera.capture(document.createElement('video')))
      .toThrow('La cámara todavía no está lista')
  })
})

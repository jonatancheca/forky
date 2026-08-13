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
      .toThrow('La càmera encara no està preparada')
  })

  it('returns the naturally enhanced JPEG', () => {
    const pixels = new Uint8ClampedArray([
      200, 50, 50, 255,
      250, 250, 250, 255,
    ])
    const context = {
      drawImage: vi.fn(),
      getImageData: vi.fn().mockReturnValue({ data: pixels, width: 2, height: 1 }),
      putImageData: vi.fn(),
    }
    const canvas = {
      width: 0,
      height: 0,
      getContext: vi.fn().mockReturnValue(context),
      toDataURL: vi.fn()
        .mockReturnValueOnce('data:image/jpeg;base64,original')
        .mockReturnValueOnce('data:image/jpeg;base64,enhanced'),
    } as unknown as HTMLCanvasElement
    const video = document.createElement('video')
    Object.defineProperties(video, {
      videoWidth: { value: 2 },
      videoHeight: { value: 1 },
    })

    const result = new BrowserCamera({} as MediaDevices, () => canvas).capture(video)

    expect(result).toBe('data:image/jpeg;base64,enhanced')
    expect(context.putImageData).toHaveBeenCalledOnce()
    expect([...pixels.slice(0, 3)]).toEqual([217, 45, 45])
  })

  it('returns the original JPEG when natural processing fails', () => {
    const context = {
      drawImage: vi.fn(),
      getImageData: vi.fn(() => { throw new DOMException('Tainted') }),
      putImageData: vi.fn(),
    }
    const canvas = {
      width: 0,
      height: 0,
      getContext: vi.fn().mockReturnValue(context),
      toDataURL: vi.fn().mockReturnValue('data:image/jpeg;base64,original'),
    } as unknown as HTMLCanvasElement
    const video = document.createElement('video')
    Object.defineProperties(video, {
      videoWidth: { value: 2 },
      videoHeight: { value: 1 },
    })

    const result = new BrowserCamera({} as MediaDevices, () => canvas).capture(video)

    expect(result).toBe('data:image/jpeg;base64,original')
    expect(context.putImageData).not.toHaveBeenCalled()
  })
})

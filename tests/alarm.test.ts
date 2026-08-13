import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WebAudioAlarm } from '../src/alarm'

class FakeOscillator {
  type = 'sine'
  frequency = { value: 0 }
  connect = vi.fn()
  disconnect = vi.fn()
  start = vi.fn()
  stop = vi.fn()
  addEventListener = vi.fn()
}

class FakeGain {
  gain = {
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  }
  connect = vi.fn()
  disconnect = vi.fn()
}

describe('WebAudioAlarm', () => {
  const oscillators: FakeOscillator[] = []
  const context = {
    state: 'running',
    currentTime: 0,
    destination: {},
    createOscillator: vi.fn(() => {
      const oscillator = new FakeOscillator()
      oscillators.push(oscillator)
      return oscillator
    }),
    createGain: vi.fn(() => new FakeGain()),
    resume: vi.fn().mockResolvedValue(undefined),
  }

  beforeEach(() => {
    vi.useFakeTimers()
    oscillators.length = 0
    context.createOscillator.mockClear()
    context.createGain.mockClear()
    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      value: vi.fn(() => context),
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('plays one short beep', async () => {
    const alarm = new WebAudioAlarm()
    await alarm.prime()

    alarm.beep()

    expect(oscillators).toHaveLength(1)
    expect(oscillators[0].frequency.value).toBe(1046)
    expect(oscillators[0].start).toHaveBeenCalledWith(0)
    expect(oscillators[0].stop).toHaveBeenCalledWith(0.09)
  })

  it('loops the alarm until stopped', async () => {
    const alarm = new WebAudioAlarm()
    await alarm.prime()

    alarm.play()
    expect(oscillators).toHaveLength(6)

    vi.advanceTimersByTime(2040)
    expect(oscillators).toHaveLength(12)

    alarm.stop()
    vi.advanceTimersByTime(4080)
    expect(oscillators).toHaveLength(12)
  })
})

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { WebAudioRunnerSounds, type RunnerSoundEffect } from '../src/runnerSound'

class FakeOscillator {
  type: OscillatorType = 'sine'
  frequency = {
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  }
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

describe('WebAudioRunnerSounds', () => {
  const oscillators: FakeOscillator[] = []
  const context = {
    state: 'running',
    currentTime: 3,
    destination: {},
    createOscillator: vi.fn(() => {
      const oscillator = new FakeOscillator()
      oscillators.push(oscillator)
      return oscillator
    }),
    createGain: vi.fn(() => new FakeGain()),
    resume: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
  }

  beforeEach(() => {
    oscillators.length = 0
    vi.clearAllMocks()
    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      value: vi.fn(() => context),
    })
  })

  it('creates a distinct sound pattern for every runner event', async () => {
    const sounds = new WebAudioRunnerSounds()
    await sounds.prime()
    const effects: RunnerSoundEffect[] = ['collision', 'cupcake', 'death', 'crouch', 'lane', 'life']
    const createdPerEffect: number[] = []

    effects.forEach((effect) => {
      const before = oscillators.length
      sounds.play(effect)
      createdPerEffect.push(oscillators.length - before)
    })

    expect(createdPerEffect).toEqual([1, 3, 4, 1, 1, 3])
    expect(oscillators.map((oscillator) => oscillator.type))
      .toEqual(['square', 'sine', 'sine', 'triangle', 'triangle', 'triangle', 'triangle', 'sawtooth', 'sawtooth', 'triangle', 'sine', 'sine', 'sine'])
  })

  it('stops active nodes and closes its context on dispose', async () => {
    const sounds = new WebAudioRunnerSounds()
    await sounds.prime()
    sounds.play('cupcake')

    sounds.dispose()

    expect(oscillators.every((oscillator) => oscillator.stop.mock.calls.length >= 2)).toBe(true)
    expect(context.close).toHaveBeenCalledOnce()
  })
})

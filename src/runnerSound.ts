export type RunnerSoundEffect = 'collision' | 'cupcake' | 'death' | 'crouch' | 'lane' | 'life'

export interface RunnerSounds {
  prime(): Promise<void>
  play(effect: RunnerSoundEffect): void
  dispose(): void
}

type ExtendedWindow = Window & typeof globalThis & {
  webkitAudioContext?: typeof AudioContext
}

interface Tone {
  frequency: number
  endFrequency?: number
  startsAt: number
  duration: number
  volume: number
  type: OscillatorType
}

const EFFECTS: Record<RunnerSoundEffect, readonly Tone[]> = {
  collision: [
    { frequency: 130, endFrequency: 54, startsAt: 0, duration: 0.2, volume: 0.2, type: 'square' },
  ],
  cupcake: [
    { frequency: 523, startsAt: 0, duration: 0.08, volume: 0.11, type: 'sine' },
    { frequency: 659, startsAt: 0.06, duration: 0.09, volume: 0.12, type: 'sine' },
    { frequency: 1047, startsAt: 0.13, duration: 0.13, volume: 0.12, type: 'triangle' },
  ],
  death: [
    { frequency: 392, startsAt: 0.22, duration: 0.16, volume: 0.15, type: 'triangle' },
    { frequency: 294, startsAt: 0.37, duration: 0.16, volume: 0.16, type: 'triangle' },
    { frequency: 196, startsAt: 0.52, duration: 0.2, volume: 0.17, type: 'triangle' },
    { frequency: 98, startsAt: 0.7, duration: 0.34, volume: 0.2, type: 'sawtooth' },
  ],
  crouch: [
    { frequency: 260, endFrequency: 105, startsAt: 0, duration: 0.14, volume: 0.1, type: 'sawtooth' },
  ],
  lane: [
    { frequency: 290, endFrequency: 440, startsAt: 0, duration: 0.08, volume: 0.08, type: 'triangle' },
  ],
  life: [
    { frequency: 523, startsAt: 0, duration: 0.1, volume: 0.12, type: 'sine' },
    { frequency: 659, startsAt: 0.09, duration: 0.1, volume: 0.13, type: 'sine' },
    { frequency: 784, startsAt: 0.18, duration: 0.18, volume: 0.14, type: 'sine' },
  ],
}

export class WebAudioRunnerSounds implements RunnerSounds {
  private context: AudioContext | null = null
  private oscillators = new Set<OscillatorNode>()
  private gains = new Set<GainNode>()

  async prime(): Promise<void> {
    const AudioContextConstructor = window.AudioContext ?? (window as ExtendedWindow).webkitAudioContext
    if (!AudioContextConstructor) return
    this.context ??= new AudioContextConstructor()
    if (this.context.state === 'suspended') await this.context.resume()
  }

  play(effect: RunnerSoundEffect): void {
    if (!this.context) return
    if (this.context.state === 'suspended') {
      void this.context.resume().then(() => this.schedule(effect))
      return
    }
    this.schedule(effect)
  }

  dispose(): void {
    this.oscillators.forEach((oscillator) => {
      try {
        oscillator.stop()
      } catch {
        // Node already ended.
      }
      oscillator.disconnect()
    })
    this.gains.forEach((gain) => gain.disconnect())
    this.oscillators.clear()
    this.gains.clear()
    if (this.context && this.context.state !== 'closed') {
      void this.context.close().catch(() => {
        // Context may already be closing.
      })
    }
    this.context = null
  }

  private schedule(effect: RunnerSoundEffect): void {
    if (!this.context) return
    const now = this.context.currentTime
    EFFECTS[effect].forEach((tone) => this.scheduleTone(tone, now))
  }

  private scheduleTone(tone: Tone, now: number): void {
    if (!this.context) return
    const begins = now + tone.startsAt
    const ends = begins + tone.duration
    const oscillator = this.context.createOscillator()
    const gain = this.context.createGain()

    oscillator.type = tone.type
    oscillator.frequency.setValueAtTime(tone.frequency, begins)
    if (tone.endFrequency) oscillator.frequency.exponentialRampToValueAtTime(tone.endFrequency, ends)
    gain.gain.setValueAtTime(0.0001, begins)
    gain.gain.exponentialRampToValueAtTime(tone.volume, begins + Math.min(0.015, tone.duration / 3))
    gain.gain.exponentialRampToValueAtTime(0.0001, ends)
    oscillator.connect(gain)
    gain.connect(this.context.destination)
    oscillator.start(begins)
    oscillator.stop(ends)
    this.oscillators.add(oscillator)
    this.gains.add(gain)
    oscillator.addEventListener('ended', () => {
      oscillator.disconnect()
      gain.disconnect()
      this.oscillators.delete(oscillator)
      this.gains.delete(gain)
    }, { once: true })
  }
}

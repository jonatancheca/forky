export interface AlarmLike {
  prime(): Promise<void>
  play(): void
  stop(): void
}

type ExtendedWindow = Window & typeof globalThis & {
  webkitAudioContext?: typeof AudioContext
}

export class WebAudioAlarm implements AlarmLike {
  private context: AudioContext | null = null
  private oscillators: OscillatorNode[] = []
  private gains: GainNode[] = []

  async prime(): Promise<void> {
    const AudioContextConstructor =
      window.AudioContext ?? (window as ExtendedWindow).webkitAudioContext

    if (!AudioContextConstructor) return
    this.context ??= new AudioContextConstructor()

    if (this.context.state === 'suspended') {
      await this.context.resume()
    }
  }

  play(): void {
    if (!this.context) return
    this.stopNodes()

    const startAt = this.context.currentTime
    const frequencies = [880, 660, 880, 660, 880, 660]

    frequencies.forEach((frequency, index) => {
      const oscillator = this.context!.createOscillator()
      const gain = this.context!.createGain()
      const begins = startAt + index * 0.34
      const ends = begins + 0.22

      oscillator.type = 'square'
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0.0001, begins)
      gain.gain.exponentialRampToValueAtTime(0.24, begins + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, ends)
      oscillator.connect(gain)
      gain.connect(this.context!.destination)
      oscillator.start(begins)
      oscillator.stop(ends)
      this.oscillators.push(oscillator)
      this.gains.push(gain)
    })
  }

  stop(): void {
    this.stopNodes()
  }

  private stopNodes(): void {
    this.oscillators.forEach((oscillator) => {
      try {
        oscillator.stop()
      } catch {
        // Node already ended.
      }
      oscillator.disconnect()
    })
    this.gains.forEach((gain) => gain.disconnect())
    this.oscillators = []
    this.gains = []
  }
}

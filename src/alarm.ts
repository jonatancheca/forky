export interface AlarmLike {
  prime(): Promise<void>
  beep(): void
  play(): void
  stop(): void
}

type ExtendedWindow = Window & typeof globalThis & {
  webkitAudioContext?: typeof AudioContext
}

export class WebAudioAlarm implements AlarmLike {
  private context: AudioContext | null = null
  private oscillators = new Set<OscillatorNode>()
  private gains = new Set<GainNode>()
  private loopTimer: number | null = null
  private looping = false

  async prime(): Promise<void> {
    const AudioContextConstructor =
      window.AudioContext ?? (window as ExtendedWindow).webkitAudioContext

    if (!AudioContextConstructor) return
    this.context ??= new AudioContextConstructor()

    if (this.context.state === 'suspended') {
      await this.context.resume()
    }
  }

  beep(): void {
    if (!this.context) return
    this.scheduleTone(1046, this.context.currentTime, 0.09, 0.13)
  }

  play(): void {
    if (!this.context) return
    this.stop()
    this.looping = true
    this.scheduleAlarmCycle()
  }

  stop(): void {
    this.looping = false
    if (this.loopTimer !== null) {
      window.clearTimeout(this.loopTimer)
      this.loopTimer = null
    }
    this.stopNodes()
  }

  private scheduleAlarmCycle(): void {
    if (!this.context || !this.looping) return

    const startAt = this.context.currentTime
    const frequencies = [880, 660, 880, 660, 880, 660]

    frequencies.forEach((frequency, index) => {
      this.scheduleTone(frequency, startAt + index * 0.34, 0.22, 0.24)
    })

    this.loopTimer = window.setTimeout(() => this.scheduleAlarmCycle(), 2040)
  }

  private scheduleTone(frequency: number, begins: number, duration: number, volume: number): void {
    if (!this.context) return

    const oscillator = this.context.createOscillator()
    const gain = this.context.createGain()
    const ends = begins + duration

    oscillator.type = 'square'
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0.0001, begins)
    gain.gain.exponentialRampToValueAtTime(volume, begins + 0.02)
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
    this.oscillators.clear()
    this.gains.clear()
  }
}

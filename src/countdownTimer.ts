export type Clock = () => number

export interface CountdownTimerLike {
  start(seconds: number, onTick: (seconds: number) => void, onFinish: () => void): void
  skip(): void
  stop(): void
}

export class CountdownTimer implements CountdownTimerLike {
  private intervalId: number | null = null
  private endAt = 0
  private updateCountdown: (() => void) | null = null

  constructor(private readonly clock: Clock = () => performance.now()) {}

  start(seconds: number, onTick: (seconds: number) => void, onFinish: () => void): void {
    this.stop()
    this.endAt = this.clock() + seconds * 1000
    let previous = -1

    const update = () => {
      const remaining = Math.max(0, Math.ceil((this.endAt - this.clock()) / 1000))

      if (remaining !== previous) {
        previous = remaining
        onTick(remaining)
      }

      if (remaining === 0) {
        this.stop()
        onFinish()
      }
    }

    this.updateCountdown = update
    update()
    if (previous > 0) {
      this.intervalId = window.setInterval(update, 100)
    }
  }

  skip(): void {
    if (!this.updateCountdown) return
    this.endAt -= 1000
    this.updateCountdown()
  }

  stop(): void {
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId)
      this.intervalId = null
    }
    this.updateCountdown = null
  }
}

export type Clock = () => number

export interface CountdownTimerLike {
  start(seconds: number, onTick: (seconds: number) => void, onFinish: () => void): void
  stop(): void
}

export class CountdownTimer implements CountdownTimerLike {
  private intervalId: number | null = null

  constructor(private readonly clock: Clock = () => performance.now()) {}

  start(seconds: number, onTick: (seconds: number) => void, onFinish: () => void): void {
    this.stop()
    const endAt = this.clock() + seconds * 1000
    let previous = -1

    const update = () => {
      const remaining = Math.max(0, Math.ceil((endAt - this.clock()) / 1000))

      if (remaining !== previous) {
        previous = remaining
        onTick(remaining)
      }

      if (remaining === 0) {
        this.stop()
        onFinish()
      }
    }

    update()
    if (previous > 0) {
      this.intervalId = window.setInterval(update, 100)
    }
  }

  stop(): void {
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId)
      this.intervalId = null
    }
  }
}

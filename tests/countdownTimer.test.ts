import { afterEach, describe, expect, it, vi } from 'vitest'
import { CountdownTimer } from '../src/countdownTimer'

describe('CountdownTimer', () => {
  afterEach(() => vi.useRealTimers())

  it('uses an absolute deadline and catches up after a delayed interval', () => {
    vi.useFakeTimers()
    let now = 1_000
    const ticks: number[] = []
    const finish = vi.fn()
    const timer = new CountdownTimer(() => now)

    timer.start(10, (value) => ticks.push(value), finish)
    expect(ticks).toEqual([10])

    now = 6_500
    vi.advanceTimersByTime(100)
    expect(ticks).toEqual([10, 5])

    now = 11_000
    vi.advanceTimersByTime(100)
    expect(ticks).toEqual([10, 5, 0])
    expect(finish).toHaveBeenCalledOnce()
  })

  it('skips one displayed number per call and can finish early', () => {
    vi.useFakeTimers()
    const ticks: number[] = []
    const finish = vi.fn()
    const timer = new CountdownTimer(() => 1_000)

    timer.start(2, (value) => ticks.push(value), finish)
    timer.skip()
    timer.skip()

    expect(ticks).toEqual([2, 1, 0])
    expect(finish).toHaveBeenCalledOnce()
  })
})

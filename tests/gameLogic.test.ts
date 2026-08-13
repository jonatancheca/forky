import { describe, expect, it } from 'vitest'
import { detectOutcome, detectResult, randomCountdown } from '../src/gameLogic'

describe('game logic', () => {
  it('uses a strict 60% threshold for the fork', () => {
    expect(detectResult(() => 0)).toBe('fork')
    expect(detectResult(() => 0.599999)).toBe('fork')
    expect(detectResult(() => 0.6)).toBe('mouser')
    expect(detectResult(() => 0.999999)).toBe('mouser')
  })

  it('returns the integer percentage from the same detection draw', () => {
    expect(detectOutcome(() => 0.599999)).toEqual({ result: 'fork', percentage: 59 })
    expect(detectOutcome(() => 0.6)).toEqual({ result: 'mouser', percentage: 60 })
  })

  it('maps the random source to every inclusive timer boundary', () => {
    expect(randomCountdown(() => 0)).toBe(10)
    expect(randomCountdown(() => 0.999999)).toBe(60)
  })
})

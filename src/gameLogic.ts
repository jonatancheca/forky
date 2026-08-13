export type GameState =
  | 'menu'
  | 'camera'
  | 'captured'
  | 'result'
  | 'countdown'
  | 'finished'
  | 'runner'

export type DetectionResult = 'fork' | 'mouser'

export type RandomSource = () => number

export interface DetectionOutcome {
  result: DetectionResult
  percentage: number
}

export function detectOutcome(random: RandomSource = Math.random): DetectionOutcome {
  const value = random()

  return {
    result: value < 0.6 ? 'fork' : 'mouser',
    percentage: Math.floor(value * 100),
  }
}

export function detectResult(random: RandomSource = Math.random): DetectionResult {
  return detectOutcome(random).result
}

export function randomCountdown(random: RandomSource = Math.random): number {
  return Math.floor(random() * 51) + 10
}

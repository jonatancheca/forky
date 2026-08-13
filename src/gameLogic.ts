export type GameState =
  | 'menu'
  | 'camera'
  | 'captured'
  | 'result'
  | 'countdown'
  | 'finished'

export type DetectionResult = 'fork' | 'mouser'

export type RandomSource = () => number

export function detectResult(random: RandomSource = Math.random): DetectionResult {
  return random() < 0.6 ? 'fork' : 'mouser'
}

export function randomCountdown(random: RandomSource = Math.random): number {
  return Math.floor(random() * 51) + 10
}

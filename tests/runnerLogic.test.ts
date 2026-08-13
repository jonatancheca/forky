import { describe, expect, it } from 'vitest'
import {
  MAX_LIVES,
  BASE_RUNNER_SPEED,
  RunnerRowGenerator,
  RunnerSession,
  RUNNER_RECORDS_KEY,
  VISIBLE_ROW_COUNT,
  interpretRunnerGesture,
  readRunnerRecords,
  updateRunnerRecords,
  runnerSpeedAt,
} from '../src/runnerLogic'

describe('RunnerSession', () => {
  it('starts centered and moves at most one lane per command', () => {
    const session = new RunnerSession()

    expect(session.snapshot.lane).toBe(1)
    expect(session.moveToward(2)).toBe(2)
    expect(session.moveToward(0)).toBe(1)
    expect(session.moveToward(0)).toBe(0)
    expect(session.moveBy(-1)).toBe(0)
  })

  it('keeps jump and crouch mutually exclusive', () => {
    const session = new RunnerSession()

    expect(session.jump()).toBe(true)
    expect(session.crouch()).toBe(false)
    for (let index = 0; index < 10; index += 1) session.tick(0.1)
    expect(session.snapshot.action).toBe('none')
    expect(session.crouch()).toBe(true)
  })

  it('uses a life, removes one third rounded up and grants invulnerability', () => {
    const session = new RunnerSession()
    session.collect('heart')
    for (let index = 0; index < 5; index += 1) session.collect('cupcake')

    expect(session.collide()).toBe('survived')
    expect(session.snapshot).toMatchObject({ lives: 0, cupcakes: 3, invulnerableFor: 2 })
    expect(session.collide()).toBe('ignored')
    session.tick(0.1)
    expect(session.snapshot.invulnerableFor).toBeCloseTo(1.9)
  })

  it('ends immediately without a collected life and caps lives at three', () => {
    const session = new RunnerSession()
    for (let index = 0; index < 5; index += 1) session.collect('heart')
    expect(session.snapshot.lives).toBe(MAX_LIVES)

    const emptySession = new RunnerSession()
    expect(emptySession.collide()).toBe('game-over')
    expect(emptySession.snapshot.phase).toBe('game-over')
  })

  it('collects cupcakes without a maximum', () => {
    const session = new RunnerSession()
    for (let index = 0; index < 10_000; index += 1) session.collect('cupcake')
    expect(session.snapshot.cupcakes).toBe(10_000)
  })
})

describe('runner speed', () => {
  it('increases ten percent every thirty seconds up to double speed', () => {
    expect(runnerSpeedAt(0)).toBe(BASE_RUNNER_SPEED)
    expect(runnerSpeedAt(29.999)).toBe(BASE_RUNNER_SPEED)
    expect(runnerSpeedAt(30)).toBeCloseTo(BASE_RUNNER_SPEED * 1.1)
    expect(runnerSpeedAt(60)).toBeCloseTo(BASE_RUNNER_SPEED * 1.2)
    expect(runnerSpeedAt(270)).toBeCloseTo(BASE_RUNNER_SPEED * 1.9)
    expect(runnerSpeedAt(300)).toBe(BASE_RUNNER_SPEED * 2)
    expect(runnerSpeedAt(900)).toBe(BASE_RUNNER_SPEED * 2)
  })
})

describe('runner gestures', () => {
  it('separates vertical actions from lane taps', () => {
    expect(interpretRunnerGesture({ x: 50, y: 100 }, { x: 54, y: 30 }, 300)).toEqual({ type: 'jump' })
    expect(interpretRunnerGesture({ x: 50, y: 30 }, { x: 48, y: 100 }, 300)).toEqual({ type: 'crouch' })
    expect(interpretRunnerGesture({ x: 10, y: 10 }, { x: 270, y: 12 }, 300)).toEqual({ type: 'none' })
    expect(interpretRunnerGesture({ x: 270, y: 100 }, { x: 271, y: 101 }, 300)).toEqual({ type: 'lane', lane: 2 })
  })
})

describe('RunnerRowGenerator', () => {
  it('keeps the first four rows obstacle-free and collectible', () => {
    const generator = new RunnerRowGenerator(() => 0.5)

    for (let index = 0; index < VISIBLE_ROW_COUNT; index += 1) {
      const row = generator.next(index, 0)
      expect(row.slots.every((slot) => slot.obstacle === null)).toBe(true)
      expect(row.pickup?.kind).toBe('cupcake')
    }
  })

  it('never creates an unreachable row even with hostile random values', () => {
    const generator = new RunnerRowGenerator(() => 0.999)

    for (let index = 0; index < 100; index += 1) {
      const row = generator.next(60 + index, 0)
      expect(row.slots.some((slot) => slot.obstacle !== 'blocker')).toBe(true)
    }
  })

  it('only creates rare hearts after thirty seconds when life is available', () => {
    const values = [0.5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    const generator = new RunnerRowGenerator(() => values.shift() ?? 0)
    for (let index = 0; index < VISIBLE_ROW_COUNT; index += 1) generator.next(index, 0)

    expect(generator.next(29, 0).pickup?.kind).not.toBe('heart')
    expect(generator.next(30, MAX_LIVES).pickup?.kind).not.toBe('heart')
    expect(generator.next(30, 0).pickup?.kind).toBe('heart')
  })
})

describe('runner records', () => {
  it('stores only the best distance record', () => {
    const values = new Map<string, string>()
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    }

    expect(updateRunnerRecords(storage, 92.8)).toEqual({ bestDistance: 92 })
    expect(updateRunnerRecords(storage, 60)).toEqual({ bestDistance: 92 })
    expect(readRunnerRecords(storage)).toEqual({ bestDistance: 92 })
    expect(values.has(RUNNER_RECORDS_KEY)).toBe(true)
  })
})

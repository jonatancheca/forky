export const LANE_COUNT = 3
export const VISIBLE_ROW_COUNT = 4
export const MAX_LIVES = 3
export const INVULNERABILITY_SECONDS = 2
export const JUMP_DURATION_SECONDS = 0.86
export const CROUCH_DURATION_SECONDS = 0.72
export const RUNNER_RECORDS_KEY = 'mousers.runner.records.v1'
export const BASE_RUNNER_SPEED = 6
export const SPEED_STEP_SECONDS = 30
export const SPEED_STEP_RATIO = 0.1
export const MAX_SPEED_RATIO = 2

export type Lane = 0 | 1 | 2
export type RunnerPhase = 'running' | 'paused' | 'game-over'
export type RunnerAction = 'none' | 'jumping' | 'crouching'
export type ObstacleKind = 'hurdle' | 'overhead' | 'blocker'
export type PickupKind = 'cupcake' | 'heart'
export type CollisionResult = 'ignored' | 'survived' | 'game-over'
export type RandomSource = () => number

export interface RunnerSnapshot {
  phase: RunnerPhase
  lane: Lane
  action: RunnerAction
  distance: number
  cupcakes: number
  lives: number
  invulnerableFor: number
  speed: number
  jumpHeight: number
}

export interface RunnerRecords {
  bestDistance: number
}

export interface RunnerPoint {
  x: number
  y: number
}

export type RunnerInputCommand =
  | { type: 'lane'; lane: Lane }
  | { type: 'jump' }
  | { type: 'crouch' }
  | { type: 'none' }

export interface RunnerRowSlot {
  lane: Lane
  obstacle: ObstacleKind | null
}

export interface RunnerPickup {
  kind: PickupKind
  lane: Lane
}

export interface RunnerRowDefinition {
  index: number
  slots: [RunnerRowSlot, RunnerRowSlot, RunnerRowSlot]
  pickup: RunnerPickup | null
}

const LANES: readonly Lane[] = [0, 1, 2]

function clampLane(value: number): Lane {
  return Math.max(0, Math.min(LANE_COUNT - 1, value)) as Lane
}

export class RunnerSession {
  private phase: RunnerPhase = 'running'
  private lane: Lane = 1
  private action: RunnerAction = 'none'
  private actionElapsed = 0
  private elapsed = 0
  private distance = 0
  private cupcakes = 0
  private lives = 0
  private invulnerableFor = 0

  get snapshot(): RunnerSnapshot {
    const speed = runnerSpeedAt(this.elapsed)
    let jumpHeight = 0

    if (this.action === 'jumping') {
      const progress = Math.min(1, this.actionElapsed / JUMP_DURATION_SECONDS)
      jumpHeight = Math.sin(progress * Math.PI) * 1.55
    }

    return {
      phase: this.phase,
      lane: this.lane,
      action: this.action,
      distance: this.distance,
      cupcakes: this.cupcakes,
      lives: this.lives,
      invulnerableFor: this.invulnerableFor,
      speed,
      jumpHeight,
    }
  }

  tick(deltaSeconds: number): void {
    if (this.phase !== 'running') return

    const delta = Math.max(0, Math.min(deltaSeconds, 0.1))
    this.distance += runnerSpeedAt(this.elapsed) * delta
    this.elapsed += delta
    this.invulnerableFor = Math.max(0, this.invulnerableFor - delta)

    if (this.action === 'none') return

    this.actionElapsed += delta
    const duration = this.action === 'jumping'
      ? JUMP_DURATION_SECONDS
      : CROUCH_DURATION_SECONDS

    if (this.actionElapsed >= duration) {
      this.action = 'none'
      this.actionElapsed = 0
    }
  }

  moveToward(targetLane: Lane): Lane {
    if (this.phase !== 'running') return this.lane

    const direction = Math.sign(targetLane - this.lane)
    this.lane = clampLane(this.lane + direction)
    return this.lane
  }

  moveBy(direction: -1 | 1): Lane {
    return this.moveToward(clampLane(this.lane + direction))
  }

  jump(): boolean {
    if (this.phase !== 'running' || this.action !== 'none') return false
    this.action = 'jumping'
    this.actionElapsed = 0
    return true
  }

  crouch(): boolean {
    if (this.phase !== 'running' || this.action !== 'none') return false
    this.action = 'crouching'
    this.actionElapsed = 0
    return true
  }

  collect(kind: PickupKind): void {
    if (this.phase !== 'running') return
    if (kind === 'cupcake') this.cupcakes += 1
    else this.lives = Math.min(MAX_LIVES, this.lives + 1)
  }

  collide(): CollisionResult {
    if (this.phase !== 'running' || this.invulnerableFor > 0) return 'ignored'

    if (this.lives > 0) {
      this.lives -= 1
      this.cupcakes -= Math.ceil(this.cupcakes / 3)
      this.invulnerableFor = INVULNERABILITY_SECONDS
      return 'survived'
    }

    this.phase = 'game-over'
    return 'game-over'
  }

  pause(): void {
    if (this.phase === 'running') this.phase = 'paused'
  }

  resume(): void {
    if (this.phase === 'paused') this.phase = 'running'
  }
}

export function runnerSpeedAt(elapsedSeconds: number): number {
  const completedSteps = Math.floor(Math.max(0, elapsedSeconds) / SPEED_STEP_SECONDS)
  const ratio = Math.min(MAX_SPEED_RATIO, 1 + completedSteps * SPEED_STEP_RATIO)
  return BASE_RUNNER_SPEED * ratio
}

export class RunnerRowGenerator {
  private rowIndex = 0
  private lastHeartAt = Number.NEGATIVE_INFINITY
  private reachableLanes: Lane[] = [1]

  constructor(private readonly random: RandomSource = Math.random) {}

  next(elapsedSeconds: number, lives: number, heartActive = false): RunnerRowDefinition {
    const index = this.rowIndex++
    const slots = LANES.map((lane) => ({ lane, obstacle: null })) as RunnerRowDefinition['slots']

    if (index >= VISIBLE_ROW_COUNT) {
      const obstacleCount = this.random() < 0.36 ? 1 : 2
      const availableLanes: Lane[] = [...LANES]

      for (let obstacleIndex = 0; obstacleIndex < obstacleCount; obstacleIndex += 1) {
        const position = Math.min(availableLanes.length - 1, Math.floor(this.random() * availableLanes.length))
        const lane = availableLanes.splice(position, 1)[0]
        slots[lane].obstacle = this.randomObstacle()
      }

      this.ensureReachable(slots)
    }

    const nextReachable = this.connectedSafeLanes(slots)
    this.reachableLanes = nextReachable.length > 0 ? nextReachable : [1]

    let pickup: RunnerPickup | null = null
    const heartAllowed = index >= VISIBLE_ROW_COUNT
      && lives < MAX_LIVES
      && !heartActive
      && elapsedSeconds >= 30
      && elapsedSeconds - this.lastHeartAt >= 30

    if (heartAllowed && this.random() < 0.01) {
      pickup = { kind: 'heart', lane: this.pickReachableLane() }
      this.lastHeartAt = elapsedSeconds
    } else if (index < VISIBLE_ROW_COUNT || this.random() < 0.62) {
      pickup = { kind: 'cupcake', lane: this.pickReachableLane() }
    }

    return { index, slots, pickup }
  }

  private ensureReachable(slots: RunnerRowDefinition['slots']): void {
    if (this.connectedSafeLanes(slots).length > 0) return

    const bridge = LANES.find((lane) => this.reachableLanes.some((previous) => Math.abs(previous - lane) <= 1)) ?? 1
    slots[bridge].obstacle = 'hurdle'
  }

  private connectedSafeLanes(slots: RunnerRowDefinition['slots']): Lane[] {
    return LANES.filter((lane) => (
      slots[lane].obstacle !== 'blocker'
      && this.reachableLanes.some((previous) => Math.abs(previous - lane) <= 1)
    ))
  }

  private pickReachableLane(): Lane {
    const position = Math.min(
      this.reachableLanes.length - 1,
      Math.floor(this.random() * this.reachableLanes.length),
    )
    return this.reachableLanes[Math.max(0, position)] ?? 1
  }

  private randomObstacle(): ObstacleKind {
    const value = this.random()
    if (value < 0.36) return 'hurdle'
    if (value < 0.7) return 'overhead'
    return 'blocker'
  }
}

export function interpretRunnerGesture(
  start: RunnerPoint,
  end: RunnerPoint,
  surfaceWidth: number,
  threshold = 42,
): RunnerInputCommand {
  const deltaX = end.x - start.x
  const deltaY = end.y - start.y

  if (Math.abs(deltaY) >= threshold && Math.abs(deltaY) > Math.abs(deltaX) * 1.15) {
    return { type: deltaY < 0 ? 'jump' : 'crouch' }
  }

  if (Math.hypot(deltaX, deltaY) > threshold || surfaceWidth <= 0) return { type: 'none' }
  const lane = clampLane(Math.floor((end.x / surfaceWidth) * LANE_COUNT))
  return { type: 'lane', lane }
}

export function readRunnerRecords(storage: Pick<Storage, 'getItem'> = localStorage): RunnerRecords {
  const empty = { bestDistance: 0 }

  try {
    const raw = storage.getItem(RUNNER_RECORDS_KEY)
    if (!raw) return empty
    const value = JSON.parse(raw) as Partial<RunnerRecords>
    return {
      bestDistance: Number.isFinite(value.bestDistance) ? Math.max(0, Math.floor(value.bestDistance!)) : 0,
    }
  } catch {
    return empty
  }
}

export function updateRunnerRecords(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  distance: number,
): RunnerRecords {
  const previous = readRunnerRecords(storage)
  const records = {
    bestDistance: Math.max(previous.bestDistance, Math.floor(distance)),
  }

  try {
    storage.setItem(RUNNER_RECORDS_KEY, JSON.stringify(records))
  } catch {
    // Private browsing or a full quota must not block the game-over screen.
  }

  return records
}

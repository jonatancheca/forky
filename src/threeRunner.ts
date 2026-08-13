import * as THREE from 'three'
import {
  RunnerRowGenerator,
  RunnerSession,
  VISIBLE_ROW_COUNT,
  interpretRunnerGesture,
  readRunnerRecords,
  updateRunnerRecords,
  type Lane,
  type ObstacleKind,
  type RandomSource,
  type RunnerPickup,
  type RunnerRowDefinition,
} from './runnerLogic'
import { WebAudioRunnerSounds, type RunnerSoundEffect, type RunnerSounds } from './runnerSound'

export interface RunnerGame {
  dispose(): void
}

export interface RunnerGameOptions {
  onExit(): void
  random?: RandomSource
  storage?: Pick<Storage, 'getItem' | 'setItem'>
  sounds?: RunnerSounds
}

export type RunnerGameFactory = (host: HTMLElement, options: RunnerGameOptions) => RunnerGame

const LANE_X: Record<Lane, number> = { 0: -2.75, 1: 0, 2: 2.75 }
const PLAYER_Z = 4
const ROW_GAP = 7
const COLLISION_Z = 0.5

interface ActiveRow {
  group: THREE.Group
  definition: RunnerRowDefinition
  resolved: boolean
  pickupCollected: boolean
}

interface RunnerUi {
  pauseButton: HTMLButtonElement
  resumeButton: HTMLButtonElement
  pauseMenuButton: HTMLButtonElement
  retryButton: HTMLButtonElement
  gameOverMenuButton: HTMLButtonElement
  tutorial: HTMLElement
  pausePanel: HTMLElement
  gameOverPanel: HTMLElement
  distance: HTMLElement
  cupcakes: HTMLElement
  lives: HTMLElement
  finalDistance: HTMLElement
  finalCupcakes: HTMLElement
  bestDistance: HTMLElement
}

interface PointerStart {
  id: number
  x: number
  y: number
}

export class ThreeRunner implements RunnerGame {
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(56, 1, 0.1, 90)
  private readonly clockNow: () => number
  private readonly random: RandomSource
  private readonly storage: Pick<Storage, 'getItem' | 'setItem'>
  private readonly sounds: RunnerSounds
  private readonly ui: RunnerUi
  private readonly player: THREE.Group
  private readonly roadMarkers: THREE.Object3D[] = []
  private readonly geometries = new Set<THREE.BufferGeometry>()
  private readonly materials = new Set<THREE.Material>()
  private readonly activeRows: ActiveRow[] = []
  private readonly obstacleBox: THREE.BoxGeometry
  private readonly hurdleMaterial: THREE.MeshStandardMaterial
  private readonly overheadMaterial: THREE.MeshStandardMaterial
  private readonly blockerMaterial: THREE.MeshStandardMaterial
  private readonly cupcakeWrapperGeometry: THREE.CylinderGeometry
  private readonly cupcakeFrostingGeometry: THREE.SphereGeometry
  private readonly cupcakeCherryGeometry: THREE.SphereGeometry
  private readonly cupcakeWrapperMaterial: THREE.MeshStandardMaterial
  private readonly cupcakeFrostingMaterial: THREE.MeshStandardMaterial
  private readonly cupcakeCherryMaterial: THREE.MeshStandardMaterial
  private readonly heartGeometry: THREE.ExtrudeGeometry
  private readonly heartMaterial: THREE.MeshStandardMaterial
  private readonly resize = () => this.resizeRenderer()
  private readonly visibilityChange = () => this.handleVisibilityChange()
  private readonly keydown = (event: KeyboardEvent) => this.handleKeydown(event)
  private readonly pointerDown = (event: PointerEvent) => this.handlePointerDown(event)
  private readonly pointerUp = (event: PointerEvent) => this.handlePointerUp(event)
  private readonly pointerCancel = () => { this.pointerStart = null }
  private session = new RunnerSession()
  private generator: RunnerRowGenerator
  private animationFrame = 0
  private lastFrameAt = 0
  private runElapsed = 0
  private pointerStart: PointerStart | null = null
  private disposed = false

  constructor(
    private readonly host: HTMLElement,
    private readonly options: RunnerGameOptions,
    clockNow: () => number = () => performance.now(),
  ) {
    this.clockNow = clockNow
    this.random = options.random ?? Math.random
    this.storage = options.storage ?? localStorage
    this.sounds = options.sounds ?? new WebAudioRunnerSounds()
    void this.sounds.prime().catch(() => {
      // Runner remains playable when browser audio is unavailable.
    })
    this.generator = new RunnerRowGenerator(this.random)
    this.ui = this.createUi()

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.domElement.className = 'runner-canvas'
    this.renderer.domElement.setAttribute('aria-label', 'Joc de córrer amb tres pistes')
    this.renderer.domElement.setAttribute('role', 'application')
    this.host.prepend(this.renderer.domElement)

    this.scene.background = new THREE.Color('#77ddd4')
    this.scene.fog = new THREE.Fog('#77ddd4', 24, 58)
    this.camera.position.set(0, 6.4, 11.5)
    this.camera.lookAt(0, 0.9, -8)

    this.obstacleBox = this.ownGeometry(new THREE.BoxGeometry(1, 1, 1))
    this.hurdleMaterial = this.ownMaterial(new THREE.MeshStandardMaterial({ color: '#ef5b6c', roughness: 0.52 }))
    this.overheadMaterial = this.ownMaterial(new THREE.MeshStandardMaterial({ color: '#8d67d8', roughness: 0.45 }))
    this.blockerMaterial = this.ownMaterial(new THREE.MeshStandardMaterial({ color: '#318fc2', roughness: 0.48 }))
    this.cupcakeWrapperGeometry = this.ownGeometry(new THREE.CylinderGeometry(0.34, 0.25, 0.42, 12))
    this.cupcakeFrostingGeometry = this.ownGeometry(new THREE.SphereGeometry(0.32, 14, 10))
    this.cupcakeCherryGeometry = this.ownGeometry(new THREE.SphereGeometry(0.09, 10, 8))
    this.cupcakeWrapperMaterial = this.ownMaterial(new THREE.MeshStandardMaterial({ color: '#72c7ea', roughness: 0.72 }))
    this.cupcakeFrostingMaterial = this.ownMaterial(new THREE.MeshStandardMaterial({
      color: '#ff8fb1',
      emissive: '#7a173b',
      emissiveIntensity: 0.18,
      roughness: 0.4,
    }))
    this.cupcakeCherryMaterial = this.ownMaterial(new THREE.MeshStandardMaterial({
      color: '#e52950',
      emissive: '#631022',
      emissiveIntensity: 0.2,
      roughness: 0.32,
    }))
    this.heartGeometry = this.ownGeometry(this.createHeartGeometry())
    this.heartMaterial = this.ownMaterial(new THREE.MeshStandardMaterial({
      color: '#f23f62',
      emissive: '#721225',
      emissiveIntensity: 0.35,
      roughness: 0.32,
    }))

    this.buildLights()
    this.buildTrack()
    this.player = this.buildFork()
    this.scene.add(this.player)
    this.bindEvents()
    this.resetRun()
    this.resizeRenderer()
    this.lastFrameAt = this.clockNow()
    this.animate()
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    cancelAnimationFrame(this.animationFrame)
    window.removeEventListener('resize', this.resize)
    window.removeEventListener('keydown', this.keydown)
    document.removeEventListener('visibilitychange', this.visibilityChange)
    this.renderer.domElement.removeEventListener('pointerdown', this.pointerDown)
    this.renderer.domElement.removeEventListener('pointerup', this.pointerUp)
    this.renderer.domElement.removeEventListener('pointercancel', this.pointerCancel)

    this.geometries.forEach((geometry) => geometry.dispose())
    this.materials.forEach((material) => material.dispose())
    this.sounds.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.host.replaceChildren()
  }

  private createUi(): RunnerUi {
    const records = readRunnerRecords(this.storage)
    const shell = document.createElement('div')
    shell.className = 'runner-ui'
    shell.innerHTML = `
      <header class="runner-hud" aria-label="Estat de la partida">
        <div class="runner-stat" aria-label="Vides"><span aria-hidden="true">♥</span><strong data-runner-lives>0</strong></div>
        <div class="runner-stat runner-cupcake-stat" aria-label="Cupcakes"><span aria-hidden="true">🧁</span><strong data-runner-cupcakes>0</strong></div>
        <div class="runner-stat runner-distance-stat"><strong data-runner-distance>0 m</strong></div>
        <button class="runner-icon-button" type="button" data-runner-pause aria-label="Pausa">Ⅱ</button>
      </header>
      <p class="runner-tutorial" data-runner-tutorial>Llisca ↑ o ↓ · toca una pista</p>
      <section class="runner-overlay" data-runner-pause-panel hidden aria-labelledby="runner-pause-title">
        <div class="runner-panel">
          <p class="eyebrow">Partida pausada</p>
          <h1 id="runner-pause-title">Pausa</h1>
          <button class="primary-button" type="button" data-runner-resume>Continua</button>
          <button class="secondary-button" type="button" data-runner-pause-menu>Menú</button>
        </div>
      </section>
      <section class="runner-overlay" data-runner-game-over hidden aria-labelledby="runner-game-over-title">
        <div class="runner-panel">
          <p class="eyebrow">Fi de la cursa</p>
          <h1 id="runner-game-over-title">Has xocat!</h1>
          <div class="runner-results">
            <p><span>Distància</span><strong data-runner-final-distance>0 m</strong></p>
            <p><span>Cupcakes</span><strong data-runner-final-cupcakes>0</strong></p>
            <p><span>Rècord</span><strong data-runner-best-distance>${records.bestDistance} m</strong></p>
          </div>
          <button class="primary-button" type="button" data-runner-retry>Torna-hi</button>
          <button class="secondary-button" type="button" data-runner-game-over-menu>Menú</button>
        </div>
      </section>
    `
    this.host.append(shell)

    return {
      pauseButton: this.required<HTMLButtonElement>(shell, '[data-runner-pause]'),
      resumeButton: this.required<HTMLButtonElement>(shell, '[data-runner-resume]'),
      pauseMenuButton: this.required<HTMLButtonElement>(shell, '[data-runner-pause-menu]'),
      retryButton: this.required<HTMLButtonElement>(shell, '[data-runner-retry]'),
      gameOverMenuButton: this.required<HTMLButtonElement>(shell, '[data-runner-game-over-menu]'),
      tutorial: this.required(shell, '[data-runner-tutorial]'),
      pausePanel: this.required(shell, '[data-runner-pause-panel]'),
      gameOverPanel: this.required(shell, '[data-runner-game-over]'),
      distance: this.required(shell, '[data-runner-distance]'),
      cupcakes: this.required(shell, '[data-runner-cupcakes]'),
      lives: this.required(shell, '[data-runner-lives]'),
      finalDistance: this.required(shell, '[data-runner-final-distance]'),
      finalCupcakes: this.required(shell, '[data-runner-final-cupcakes]'),
      bestDistance: this.required(shell, '[data-runner-best-distance]'),
    }
  }

  private buildLights(): void {
    this.scene.add(new THREE.HemisphereLight('#fff7d0', '#277a85', 2.3))
    const sunlight = new THREE.DirectionalLight('#fff4c7', 3.6)
    sunlight.position.set(-7, 13, 8)
    sunlight.castShadow = true
    sunlight.shadow.mapSize.set(1024, 1024)
    sunlight.shadow.camera.left = -10
    sunlight.shadow.camera.right = 10
    sunlight.shadow.camera.top = 12
    sunlight.shadow.camera.bottom = -12
    this.scene.add(sunlight)
  }

  private buildTrack(): void {
    const laneGeometry = this.ownGeometry(new THREE.PlaneGeometry(2.48, 58))
    const laneMaterials = [
      this.ownMaterial(new THREE.MeshStandardMaterial({ color: '#fff3b0', roughness: 0.88 })),
      this.ownMaterial(new THREE.MeshStandardMaterial({ color: '#ffe38a', roughness: 0.88 })),
      this.ownMaterial(new THREE.MeshStandardMaterial({ color: '#fff3b0', roughness: 0.88 })),
    ]

    ;([0, 1, 2] as Lane[]).forEach((lane) => {
      const road = new THREE.Mesh(laneGeometry, laneMaterials[lane])
      road.rotation.x = -Math.PI / 2
      road.position.set(LANE_X[lane], -0.03, -12)
      road.receiveShadow = true
      this.scene.add(road)
    })

    const railGeometry = this.ownGeometry(new THREE.BoxGeometry(0.16, 0.1, 58))
    const railMaterial = this.ownMaterial(new THREE.MeshStandardMaterial({ color: '#17213a', roughness: 0.65 }))
    ;[-4.05, -1.38, 1.38, 4.05].forEach((x) => {
      const rail = new THREE.Mesh(railGeometry, railMaterial)
      rail.position.set(x, 0.02, -12)
      rail.receiveShadow = true
      this.scene.add(rail)
    })

    const markerGeometry = this.ownGeometry(new THREE.BoxGeometry(0.12, 0.025, 1.25))
    const markerMaterial = this.ownMaterial(new THREE.MeshBasicMaterial({ color: '#ffffff' }))
    for (let z = -38; z <= 8; z += 3.6) {
      ;[-1.38, 1.38].forEach((x) => {
        const marker = new THREE.Mesh(markerGeometry, markerMaterial)
        marker.position.set(x, 0.04, z)
        this.roadMarkers.push(marker)
        this.scene.add(marker)
      })
    }

    const sideGeometry = this.ownGeometry(new THREE.PlaneGeometry(28, 58))
    const sideMaterial = this.ownMaterial(new THREE.MeshStandardMaterial({ color: '#36bfb9', roughness: 1 }))
    const side = new THREE.Mesh(sideGeometry, sideMaterial)
    side.rotation.x = -Math.PI / 2
    side.position.set(0, -0.08, -12)
    side.receiveShadow = true
    this.scene.add(side)

    // Re-add roads above the wide ground after side ground creation.
    this.scene.children.filter((child) => child instanceof THREE.Mesh && child.geometry === laneGeometry)
      .forEach((road) => road.renderOrder = 1)
  }

  private buildFork(): THREE.Group {
    const fork = new THREE.Group()
    const metal = this.ownMaterial(new THREE.MeshStandardMaterial({
      color: '#dce7ea',
      metalness: 0.9,
      roughness: 0.2,
    }))
    const darkMetal = this.ownMaterial(new THREE.MeshStandardMaterial({
      color: '#73808c',
      metalness: 0.82,
      roughness: 0.25,
    }))
    const capsule = this.ownGeometry(new THREE.CapsuleGeometry(0.18, 1.05, 6, 12))
    const handle = new THREE.Mesh(capsule, metal)
    handle.position.y = 0.7
    handle.castShadow = true
    fork.add(handle)

    const shoulderGeometry = this.ownGeometry(new THREE.SphereGeometry(0.52, 18, 12))
    const shoulder = new THREE.Mesh(shoulderGeometry, metal)
    shoulder.scale.set(1, 0.58, 0.42)
    shoulder.position.y = 1.42
    shoulder.castShadow = true
    fork.add(shoulder)

    const tineGeometry = this.ownGeometry(new THREE.CapsuleGeometry(0.075, 0.58, 5, 9))
    ;[-0.34, -0.115, 0.115, 0.34].forEach((x) => {
      const tine = new THREE.Mesh(tineGeometry, metal)
      tine.position.set(x, 1.86, 0)
      tine.castShadow = true
      fork.add(tine)
    })

    const backRidgeGeometry = this.ownGeometry(new THREE.CapsuleGeometry(0.055, 0.85, 4, 8))
    const backRidge = new THREE.Mesh(backRidgeGeometry, darkMetal)
    backRidge.position.set(0, 0.72, 0.18)
    fork.add(backRidge)

    fork.position.set(0, 0.08, PLAYER_Z)
    fork.scale.setScalar(0.9)
    return fork
  }

  private resetRun(): void {
    this.activeRows.forEach((row) => this.scene.remove(row.group))
    this.activeRows.length = 0
    this.session = new RunnerSession()
    this.generator = new RunnerRowGenerator(this.random)
    this.runElapsed = 0
    this.player.position.set(0, 0.08, PLAYER_Z)
    this.player.rotation.set(0, 0, 0)
    this.player.scale.setScalar(0.9)
    this.player.visible = true

    for (let index = 0; index < VISIBLE_ROW_COUNT; index += 1) {
      this.spawnRow(PLAYER_Z - ROW_GAP * (index + 1))
    }

    this.ui.pausePanel.hidden = true
    this.ui.gameOverPanel.hidden = true
    this.ui.tutorial.hidden = false
    this.ui.pauseButton.disabled = false
    this.updateHud()
    this.lastFrameAt = this.clockNow()
  }

  private spawnRow(z: number): void {
    const snapshot = this.session.snapshot
    const heartActive = this.activeRows.some((row) => row.definition.pickup?.kind === 'heart' && !row.pickupCollected)
    const definition = this.generator.next(this.runElapsed, snapshot.lives, heartActive)
    const group = this.buildRow(definition)
    group.position.z = z
    this.scene.add(group)
    this.activeRows.push({ group, definition, resolved: false, pickupCollected: false })
  }

  private buildRow(definition: RunnerRowDefinition): THREE.Group {
    const group = new THREE.Group()

    definition.slots.forEach((slot) => {
      if (!slot.obstacle) return
      const obstacle = this.buildObstacle(slot.obstacle)
      obstacle.position.x = LANE_X[slot.lane]
      group.add(obstacle)
    })

    if (definition.pickup) {
      const pickup = this.buildPickup(definition.pickup)
      pickup.name = 'runner-pickup'
      pickup.position.x = LANE_X[definition.pickup.lane]
      group.add(pickup)
    }

    return group
  }

  private buildObstacle(kind: ObstacleKind): THREE.Group {
    const group = new THREE.Group()
    let mesh: THREE.Mesh

    if (kind === 'hurdle') {
      mesh = new THREE.Mesh(this.obstacleBox, this.hurdleMaterial)
      mesh.scale.set(1.45, 0.62, 0.55)
      mesh.position.y = 0.31
    } else if (kind === 'overhead') {
      mesh = new THREE.Mesh(this.obstacleBox, this.overheadMaterial)
      mesh.scale.set(1.58, 0.42, 0.58)
      mesh.position.y = 1.48
    } else {
      mesh = new THREE.Mesh(this.obstacleBox, this.blockerMaterial)
      mesh.scale.set(1.55, 1.82, 0.68)
      mesh.position.y = 0.91
    }

    mesh.castShadow = true
    mesh.receiveShadow = true
    group.add(mesh)
    return group
  }

  private buildPickup(pickup: RunnerPickup): THREE.Object3D {
    if (pickup.kind === 'cupcake') {
      const cupcake = new THREE.Group()
      const wrapper = new THREE.Mesh(this.cupcakeWrapperGeometry, this.cupcakeWrapperMaterial)
      wrapper.position.y = 0.21
      wrapper.castShadow = true

      const frosting = new THREE.Mesh(this.cupcakeFrostingGeometry, this.cupcakeFrostingMaterial)
      frosting.position.y = 0.52
      frosting.scale.set(1, 0.72, 1)
      frosting.castShadow = true

      const cherry = new THREE.Mesh(this.cupcakeCherryGeometry, this.cupcakeCherryMaterial)
      cherry.position.y = 0.8
      cherry.castShadow = true

      cupcake.add(wrapper, frosting, cherry)
      cupcake.position.y = 0.48
      cupcake.scale.setScalar(1.18)
      return cupcake
    }

    const heart = new THREE.Mesh(this.heartGeometry, this.heartMaterial)
    heart.position.y = 0.92
    heart.scale.setScalar(0.72)
    heart.castShadow = true
    return heart
  }

  private createHeartGeometry(): THREE.ExtrudeGeometry {
    const shape = new THREE.Shape()
    shape.moveTo(0, -0.42)
    shape.bezierCurveTo(-0.62, -0.02, -0.68, 0.5, -0.3, 0.58)
    shape.bezierCurveTo(-0.06, 0.63, 0, 0.43, 0, 0.31)
    shape.bezierCurveTo(0, 0.43, 0.06, 0.63, 0.3, 0.58)
    shape.bezierCurveTo(0.68, 0.5, 0.62, -0.02, 0, -0.42)
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.04 })
    geometry.center()
    return geometry
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.resize)
    window.addEventListener('keydown', this.keydown)
    document.addEventListener('visibilitychange', this.visibilityChange)
    this.renderer.domElement.addEventListener('pointerdown', this.pointerDown)
    this.renderer.domElement.addEventListener('pointerup', this.pointerUp)
    this.renderer.domElement.addEventListener('pointercancel', this.pointerCancel)
    this.ui.pauseButton.addEventListener('click', () => this.pause())
    this.ui.resumeButton.addEventListener('click', () => this.resume())
    this.ui.pauseMenuButton.addEventListener('click', this.options.onExit)
    this.ui.gameOverMenuButton.addEventListener('click', this.options.onExit)
    this.ui.retryButton.addEventListener('click', () => this.resetRun())
  }

  private handlePointerDown(event: PointerEvent): void {
    if (this.session.snapshot.phase !== 'running') return
    this.pointerStart = { id: event.pointerId, x: event.clientX, y: event.clientY }
    this.renderer.domElement.setPointerCapture?.(event.pointerId)
  }

  private handlePointerUp(event: PointerEvent): void {
    const start = this.pointerStart
    this.pointerStart = null
    if (!start || start.id !== event.pointerId || this.session.snapshot.phase !== 'running') return

    const rect = this.renderer.domElement.getBoundingClientRect()
    const command = interpretRunnerGesture(
      { x: start.x - rect.left, y: start.y - rect.top },
      { x: event.clientX - rect.left, y: event.clientY - rect.top },
      rect.width,
    )
    this.host.dataset.lastInput = command.type
    if (command.type === 'jump') this.session.jump()
    else if (command.type === 'crouch') this.crouch()
    else if (command.type === 'lane') this.moveToward(command.lane)
  }

  private handleKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.session.snapshot.phase === 'running') {
      this.pause()
      return
    }
    if (this.session.snapshot.phase !== 'running') return

    if (event.key === 'ArrowLeft') this.moveBy(-1)
    else if (event.key === 'ArrowRight') this.moveBy(1)
    else if (event.key === 'ArrowUp' || event.key === ' ') this.session.jump()
    else if (event.key === 'ArrowDown') this.crouch()
    else return
    event.preventDefault()
  }

  private handleVisibilityChange(): void {
    if (document.hidden && this.session.snapshot.phase === 'running') this.pause()
  }

  private pause(): void {
    this.session.pause()
    this.ui.pausePanel.hidden = false
    this.ui.pauseButton.disabled = true
  }

  private resume(): void {
    this.session.resume()
    this.ui.pausePanel.hidden = true
    this.ui.pauseButton.disabled = false
    this.lastFrameAt = this.clockNow()
  }

  private animate = (): void => {
    if (this.disposed) return
    const now = this.clockNow()
    const delta = Math.min((now - this.lastFrameAt) / 1000, 0.1)
    this.lastFrameAt = now

    if (this.session.snapshot.phase === 'running') this.update(delta)
    this.renderer.render(this.scene, this.camera)
    this.animationFrame = requestAnimationFrame(this.animate)
  }

  private update(delta: number): void {
    this.session.tick(delta)
    this.runElapsed += delta
    const snapshot = this.session.snapshot
    if (this.runElapsed > 4) this.ui.tutorial.hidden = true

    const targetX = LANE_X[snapshot.lane]
    const laneEase = 1 - Math.exp(-14 * delta)
    this.player.position.x += (targetX - this.player.position.x) * laneEase
    this.player.position.y = 0.08 + snapshot.jumpHeight + Math.sin(this.runElapsed * 11) * 0.035
    const crouchScale = snapshot.action === 'crouching' ? 0.45 : 0.9
    this.player.scale.y += (crouchScale - this.player.scale.y) * (1 - Math.exp(-18 * delta))
    this.player.scale.x = 0.9
    this.player.scale.z = 0.9
    this.player.rotation.x = snapshot.action === 'crouching' ? -0.32 : 0
    this.player.rotation.z = (targetX - this.player.position.x) * -0.08 + Math.sin(this.runElapsed * 7) * 0.025
    this.player.visible = snapshot.invulnerableFor <= 0 || Math.floor(snapshot.invulnerableFor * 12) % 2 === 0

    this.roadMarkers.forEach((marker) => {
      marker.position.z += snapshot.speed * delta
      if (marker.position.z > 9) marker.position.z -= 50.4
    })

    this.activeRows.forEach((row) => {
      row.group.position.z += snapshot.speed * delta
      row.group.getObjectByName('runner-pickup')?.rotateY(delta * 5.5)
      if (!row.resolved && row.group.position.z >= PLAYER_Z - COLLISION_Z) this.resolveRow(row)
    })

    const passed = this.activeRows.filter((row) => row.group.position.z > PLAYER_Z + 2)
    passed.forEach((row) => {
      const furthestZ = Math.min(...this.activeRows.map((candidate) => candidate.group.position.z))
      this.scene.remove(row.group)
      this.activeRows.splice(this.activeRows.indexOf(row), 1)
      this.spawnRow(furthestZ - ROW_GAP)
    })

    this.updateHud()
  }

  private resolveRow(row: ActiveRow): void {
    row.resolved = true
    const playerX = this.player.position.x
    const pickup = row.definition.pickup
    if (pickup && Math.abs(playerX - LANE_X[pickup.lane]) < 0.78) {
      this.session.collect(pickup.kind)
      this.playSound(pickup.kind === 'cupcake' ? 'cupcake' : 'life')
      row.pickupCollected = true
      const pickupObject = row.group.getObjectByName('runner-pickup')
      if (pickupObject) pickupObject.visible = false
    }

    const obstacle = row.definition.slots.find((slot) => (
      slot.obstacle && Math.abs(playerX - LANE_X[slot.lane]) < 0.78
    ))?.obstacle
    if (!obstacle || this.avoids(obstacle)) return

    const collision = this.session.collide()
    if (collision !== 'ignored') this.playSound('collision')
    if (collision === 'game-over') {
      this.playSound('death')
      this.finishRun()
    }
  }

  private avoids(obstacle: ObstacleKind): boolean {
    const snapshot = this.session.snapshot
    if (obstacle === 'hurdle') return snapshot.jumpHeight > 0.72
    if (obstacle === 'overhead') return snapshot.action === 'crouching'
    return false
  }

  private finishRun(): void {
    const snapshot = this.session.snapshot
    const records = updateRunnerRecords(this.storage, snapshot.distance)
    this.ui.finalDistance.textContent = `${Math.floor(snapshot.distance)} m`
    this.ui.finalCupcakes.textContent = String(snapshot.cupcakes)
    this.ui.bestDistance.textContent = `${records.bestDistance} m`
    this.ui.gameOverPanel.hidden = false
    this.ui.pauseButton.disabled = true
    this.player.visible = true
  }

  private updateHud(): void {
    const snapshot = this.session.snapshot
    this.host.dataset.lane = String(snapshot.lane)
    this.host.dataset.runnerAction = snapshot.action
    this.host.dataset.runnerPhase = snapshot.phase
    this.ui.distance.textContent = `${Math.floor(snapshot.distance)} m`
    this.ui.cupcakes.textContent = String(snapshot.cupcakes)
    this.ui.lives.textContent = String(snapshot.lives)
  }

  private resizeRenderer(): void {
    const width = this.host.clientWidth || window.innerWidth
    const height = this.host.clientHeight || window.innerHeight
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / Math.max(1, height)
    const portraitAdjustment = Math.max(0, Math.min(1, (0.72 - this.camera.aspect) / 0.3))
    this.camera.position.set(0, 6.4 + portraitAdjustment * 1.4, 11.5 + portraitAdjustment * 6.6)
    this.camera.lookAt(0, 0.9, -8)
    this.camera.updateProjectionMatrix()
  }

  private moveToward(lane: Lane): void {
    const before = this.session.snapshot.lane
    const after = this.session.moveToward(lane)
    if (after !== before) this.playSound('lane')
  }

  private moveBy(direction: -1 | 1): void {
    const before = this.session.snapshot.lane
    const after = this.session.moveBy(direction)
    if (after !== before) this.playSound('lane')
  }

  private crouch(): void {
    if (this.session.crouch()) this.playSound('crouch')
  }

  private playSound(effect: RunnerSoundEffect): void {
    this.host.dataset.lastSound = effect
    this.sounds.play(effect)
  }

  private required<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
    const element = root.querySelector<T>(selector)
    if (!element) throw new Error(`Falta l'element del runner: ${selector}`)
    return element
  }

  private ownGeometry<T extends THREE.BufferGeometry>(geometry: T): T {
    this.geometries.add(geometry)
    return geometry
  }

  private ownMaterial<T extends THREE.Material>(material: T): T {
    this.materials.add(material)
    return material
  }
}

export const createRunnerGame: RunnerGameFactory = (host, options) => new ThreeRunner(host, options)

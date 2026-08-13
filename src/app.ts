import forkImage from './assets/fork.png'
import mouserImage from './assets/mouser.png'
import { WebAudioAlarm, type AlarmLike } from './alarm'
import { BrowserCamera, type CameraLike } from './camera'
import { CountdownTimer, type CountdownTimerLike } from './countdownTimer'
import { detectOutcome, randomCountdown, type DetectionResult, type GameState, type RandomSource } from './gameLogic'
import { createCountdownVisual, type CountdownVisual } from './threeCountdown'
import { createRunnerGame, type RunnerGame, type RunnerGameFactory } from './threeRunner'

interface AppDependencies {
  random: RandomSource
  camera: CameraLike
  timer: CountdownTimerLike
  alarm: AlarmLike
  makeVisual: (host: HTMLElement) => CountdownVisual
  makeRunner: RunnerGameFactory
}

const defaultDependencies = (): AppDependencies => ({
  random: Math.random,
  camera: new BrowserCamera(),
  timer: new CountdownTimer(),
  alarm: new WebAudioAlarm(),
  makeVisual: createCountdownVisual,
  makeRunner: createRunnerGame,
})

export class MousersApp {
  private state: GameState = 'menu'
  private capturedPhoto = ''
  private result: DetectionResult | null = null
  private detectionPercentage: number | null = null
  private cameraError = ''
  private visual: CountdownVisual | null = null
  private runner: RunnerGame | null = null
  private readonly dependencies: AppDependencies

  constructor(
    private readonly root: HTMLElement,
    dependencies: Partial<AppDependencies> = {},
  ) {
    this.dependencies = { ...defaultDependencies(), ...dependencies }
  }

  mount(): void {
    this.render()
  }

  destroy(): void {
    this.cleanup()
    this.root.replaceChildren()
  }

  private render(): void {
    this.root.dataset.state = this.state

    switch (this.state) {
      case 'menu':
        this.renderMenu()
        break
      case 'camera':
        this.renderCamera()
        break
      case 'captured':
        this.renderCaptured()
        break
      case 'result':
        this.renderResult()
        break
      case 'countdown':
      case 'finished':
        this.renderCountdown()
        break
      case 'runner':
        this.renderRunner()
        break
    }
  }

  private renderMenu(): void {
    this.root.innerHTML = `
      <main class="screen menu-screen">
        <div class="confetti confetti-one" aria-hidden="true"></div>
        <div class="confetti confetti-two" aria-hidden="true"></div>
        <section class="menu-card" aria-labelledby="game-title">
          <p class="eyebrow">Joc sorpresa</p>
          <h1 id="game-title">Forquilla<br><span>o Mouser?</span></h1>
          <p class="intro">Enfoca una forquilla, fes una foto i descobreix què apareix.</p>
          <button class="primary-button hero-button" data-action="open-camera">Fes una foto a una forquilla</button>
          <p class="camera-note">Necessitarem permís per utilitzar la càmera.</p>
          <button class="secondary-button runner-menu-button" data-action="open-runner">Juga a Forquilla Runner</button>
        </section>
      </main>
    `

    this.button('open-camera').addEventListener('click', () => void this.openCamera())
    this.button('open-runner').addEventListener('click', () => {
      this.state = 'runner'
      this.render()
    })
  }

  private renderRunner(): void {
    this.root.innerHTML = `
      <main class="runner-screen">
        <div class="runner-host" data-runner-host></div>
      </main>
    `

    const host = this.root.querySelector<HTMLElement>('[data-runner-host]')
    if (!host) return

    try {
      this.runner = this.dependencies.makeRunner(host, { onExit: () => this.reset() })
    } catch {
      this.root.innerHTML = `
        <main class="screen runner-error-screen">
          <section class="error-card" role="alert">
            <strong>No podem iniciar el joc 3D</strong>
            <p>Comprova que el navegador permet WebGL.</p>
            <button class="primary-button" data-action="runner-error-back">Torna al menú</button>
          </section>
        </main>
      `
      this.button('runner-error-back').addEventListener('click', () => this.reset())
    }
  }

  private renderCamera(): void {
    this.root.innerHTML = `
      <main class="screen camera-screen">
        <header class="top-bar">
          <button class="text-button" data-action="back">Torna</button>
          <h1>Enquadra la forquilla</h1>
          <span class="top-spacer" aria-hidden="true"></span>
        </header>
        ${this.cameraError
          ? `<section class="error-card" role="alert">
              <strong>No podem obrir la càmera</strong>
              <p>${this.escapeHtml(this.cameraError)}</p>
              <button class="primary-button" data-action="error-back">Torna al menú</button>
            </section>`
          : `<section class="camera-view" aria-label="Vista de la càmera">
              <video autoplay muted playsinline></video>
              <div class="camera-guide" aria-hidden="true"><span></span></div>
            </section>
            <div class="camera-actions">
              <button class="secondary-button switch-camera" data-action="switch" hidden>Canvia de càmera</button>
              <button class="shutter-button" data-action="capture" aria-label="Fes una foto"><span></span></button>
            </div>`}
      </main>
    `

    this.button('back').addEventListener('click', () => this.reset())

    if (this.cameraError) {
      this.button('error-back').addEventListener('click', () => this.reset())
      return
    }

    this.button('capture').addEventListener('click', () => this.capturePhoto())
    this.button('switch').addEventListener('click', () => void this.switchCamera())
  }

  private renderCaptured(): void {
    this.root.innerHTML = `
      <main class="screen photo-screen">
        <div class="content-card">
          <p class="eyebrow">Foto preparada</p>
          <h1>Què serà?</h1>
          <img class="captured-photo" src="${this.capturedPhoto}" alt="Foto capturada amb millora natural" />
          <button class="primary-button" data-action="detect">Detectar</button>
        </div>
      </main>
    `

    this.button('detect').addEventListener('click', () => {
      const outcome = detectOutcome(this.dependencies.random)
      this.result = outcome.result
      this.detectionPercentage = outcome.percentage
      this.state = 'result'
      this.render()
    })
  }

  private renderResult(): void {
    const isFork = this.result === 'fork'
    const image = isFork ? forkImage : mouserImage
    const title = isFork ? 'És una forquilla!' : 'És una Mouser!'
    const detail = isFork ? 'Aquesta vegada has tingut sort.' : 'Ves amb compte! Activa el compte enrere.'

    this.root.innerHTML = `
      <main class="screen result-screen ${isFork ? 'fork-result' : 'mouser-result'}">
        <section class="result-card" aria-labelledby="result-title">
          <p class="eyebrow">Resultat</p>
          <h1 id="result-title">${title}</h1>
          <p class="result-detail">${detail}</p>
          <p class="result-percentage">Valor aleatori: ${this.detectionPercentage}%</p>
          <img class="result-image" src="${image}" alt="${isFork ? 'Dibuix d\'una forquilla' : 'Dibuix d\'una Mouser'}" />
          <button class="primary-button" data-action="${isFork ? 'close' : 'timer'}">
            ${isFork ? 'Tanca' : 'Temporitzador'}
          </button>
        </section>
      </main>
    `

    this.button(isFork ? 'close' : 'timer').addEventListener('click', () => {
      if (isFork) this.reset()
      else this.startCountdown()
    })
  }

  private renderCountdown(): void {
    this.root.innerHTML = `
      <main class="screen countdown-screen">
        <section class="countdown-content" aria-labelledby="countdown-title">
          <p class="eyebrow">Mouser detectada</p>
          <h1 id="countdown-title">Corre!</h1>
          <img class="result-image countdown-image" src="${mouserImage}" alt="Dibuix d'una Mouser" />
        </section>
        <div class="countdown-overlay" data-countdown-host></div>
        <p class="sr-only" aria-live="assertive" data-live-countdown></p>
        <div class="finish-panel" data-finish-panel hidden>
          <strong>S'ha acabat el temps!</strong>
          <button class="primary-button" data-action="close">Tanca</button>
        </div>
      </main>
    `
  }

  private async openCamera(): Promise<void> {
    this.cameraError = ''
    this.state = 'camera'
    this.render()
    const video = this.root.querySelector<HTMLVideoElement>('video')
    if (!video) return

    try {
      await this.dependencies.camera.start(video)
      if (this.state !== 'camera') {
        this.dependencies.camera.stop()
        return
      }
      this.button('switch').hidden = !this.dependencies.camera.hasMultipleCameras
    } catch (error) {
      if (this.state !== 'camera') return
      this.cameraError = this.cameraErrorMessage(error)
      this.dependencies.camera.stop()
      this.render()
    }
  }

  private async switchCamera(): Promise<void> {
    const video = this.root.querySelector<HTMLVideoElement>('video')
    const button = this.button('switch')
    if (!video) return
    button.disabled = true

    try {
      await this.dependencies.camera.switch(video)
    } catch (error) {
      this.cameraError = this.cameraErrorMessage(error)
      this.dependencies.camera.stop()
      this.render()
    } finally {
      button.disabled = false
    }
  }

  private capturePhoto(): void {
    const video = this.root.querySelector<HTMLVideoElement>('video')
    if (!video) return

    try {
      this.capturedPhoto = this.dependencies.camera.capture(video)
      this.dependencies.camera.stop()
      this.state = 'captured'
      this.render()
    } catch (error) {
      this.cameraError = this.cameraErrorMessage(error)
      this.dependencies.camera.stop()
      this.render()
    }
  }

  private startCountdown(): void {
    void this.dependencies.alarm.prime().catch(() => {
      // Countdown still works when browser audio is unavailable.
    })
    const duration = randomCountdown(this.dependencies.random)
    this.state = 'countdown'
    this.render()

    const host = this.root.querySelector<HTMLElement>('[data-countdown-host]')
    const live = this.root.querySelector<HTMLElement>('[data-live-countdown]')
    if (!host || !live) return

    this.visual = this.dependencies.makeVisual(host)
    this.root.querySelector<HTMLElement>('.countdown-screen')?.addEventListener('click', () => {
      if (this.state === 'countdown') this.dependencies.timer.skip()
    })
    this.dependencies.timer.start(
      duration,
      (remaining) => {
        this.visual?.setNumber(remaining)
        live.textContent = remaining === 0 ? 'Zero' : `${remaining} segons`
        if (remaining > 0) this.dependencies.alarm.beep()
      },
      () => this.finishCountdown(),
    )
  }

  private finishCountdown(): void {
    this.state = 'finished'
    this.root.dataset.state = this.state
    const finishPanel = this.root.querySelector<HTMLElement>('[data-finish-panel]')
    if (finishPanel) finishPanel.hidden = false
    this.dependencies.alarm.play()
    this.button('close').addEventListener('click', () => this.reset())
  }

  private reset(): void {
    this.cleanup()
    this.state = 'menu'
    this.result = null
    this.detectionPercentage = null
    this.capturedPhoto = ''
    this.cameraError = ''
    this.render()
  }

  private cleanup(): void {
    this.dependencies.camera.stop()
    this.dependencies.timer.stop()
    this.dependencies.alarm.stop()
    this.visual?.dispose()
    this.visual = null
    this.runner?.dispose()
    this.runner = null
  }

  private button(action: string): HTMLButtonElement {
    const button = this.root.querySelector<HTMLButtonElement>(`[data-action="${action}"]`)
    if (!button) throw new Error(`No s'ha trobat l'acció ${action}.`)
    return button
  }

  private cameraErrorMessage(error: unknown): string {
    if (error instanceof DOMException && error.name === 'NotAllowedError') {
      return 'Permís denegat. Activa la càmera a la configuració del navegador.'
    }
    return error instanceof Error ? error.message : "S'ha produït un error amb la càmera."
  }

  private escapeHtml(value: string): string {
    const element = document.createElement('div')
    element.textContent = value
    return element.innerHTML
  }
}

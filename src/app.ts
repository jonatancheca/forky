import forkImage from './assets/fork.png'
import mouserImage from './assets/mouser.png'
import { WebAudioAlarm, type AlarmLike } from './alarm'
import { BrowserCamera, type CameraLike } from './camera'
import { CountdownTimer, type CountdownTimerLike } from './countdownTimer'
import { detectResult, randomCountdown, type DetectionResult, type GameState, type RandomSource } from './gameLogic'
import { createCountdownVisual, type CountdownVisual } from './threeCountdown'

interface AppDependencies {
  random: RandomSource
  camera: CameraLike
  timer: CountdownTimerLike
  alarm: AlarmLike
  makeVisual: (host: HTMLElement) => CountdownVisual
}

const defaultDependencies = (): AppDependencies => ({
  random: Math.random,
  camera: new BrowserCamera(),
  timer: new CountdownTimer(),
  alarm: new WebAudioAlarm(),
  makeVisual: createCountdownVisual,
})

export class MousersApp {
  private state: GameState = 'menu'
  private capturedPhoto = ''
  private result: DetectionResult | null = null
  private cameraError = ''
  private visual: CountdownVisual | null = null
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
    }
  }

  private renderMenu(): void {
    this.root.innerHTML = `
      <main class="screen menu-screen">
        <div class="confetti confetti-one" aria-hidden="true"></div>
        <div class="confetti confetti-two" aria-hidden="true"></div>
        <section class="menu-card" aria-labelledby="game-title">
          <p class="eyebrow">Juego sorpresa</p>
          <h1 id="game-title">¿Tenedor<br><span>o Mouser?</span></h1>
          <p class="intro">Enfoca un tenedor, haz la foto y descubre qué aparece.</p>
          <button class="primary-button hero-button" data-action="open-camera">Hacer foto a tenedor</button>
          <p class="camera-note">Necesitaremos permiso para usar la cámara.</p>
        </section>
      </main>
    `

    this.button('open-camera').addEventListener('click', () => void this.openCamera())
  }

  private renderCamera(): void {
    this.root.innerHTML = `
      <main class="screen camera-screen">
        <header class="top-bar">
          <button class="text-button" data-action="back">Volver</button>
          <h1>Encuadra el tenedor</h1>
          <span class="top-spacer" aria-hidden="true"></span>
        </header>
        ${this.cameraError
          ? `<section class="error-card" role="alert">
              <strong>No podemos abrir la cámara</strong>
              <p>${this.escapeHtml(this.cameraError)}</p>
              <button class="primary-button" data-action="error-back">Volver al menú</button>
            </section>`
          : `<section class="camera-view" aria-label="Vista de cámara">
              <video autoplay muted playsinline></video>
              <div class="camera-guide" aria-hidden="true"><span></span></div>
            </section>
            <div class="camera-actions">
              <button class="secondary-button switch-camera" data-action="switch" hidden>Cambiar cámara</button>
              <button class="shutter-button" data-action="capture" aria-label="Hacer foto"><span></span></button>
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
          <h1>¿Qué será?</h1>
          <img class="captured-photo" src="${this.capturedPhoto}" alt="Foto capturada" />
          <button class="primary-button" data-action="detect">Detectar</button>
        </div>
      </main>
    `

    this.button('detect').addEventListener('click', () => {
      this.result = detectResult(this.dependencies.random)
      this.state = 'result'
      this.render()
    })
  }

  private renderResult(): void {
    const isFork = this.result === 'fork'
    const image = isFork ? forkImage : mouserImage
    const title = isFork ? '¡Es un tenedor!' : '¡Es una Mouser!'
    const detail = isFork ? 'Esta vez has tenido suerte.' : '¡Cuidado! Activa la cuenta atrás.'

    this.root.innerHTML = `
      <main class="screen result-screen ${isFork ? 'fork-result' : 'mouser-result'}">
        <section class="result-card" aria-labelledby="result-title">
          <p class="eyebrow">Resultado</p>
          <h1 id="result-title">${title}</h1>
          <p class="result-detail">${detail}</p>
          <img class="result-image" src="${image}" alt="${isFork ? 'Tenedor de dibujo' : 'Mouser de dibujo'}" />
          <button class="primary-button" data-action="${isFork ? 'close' : 'timer'}">
            ${isFork ? 'Cerrar' : 'Temporizador'}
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
          <h1 id="countdown-title">¡Corre!</h1>
          <img class="result-image countdown-image" src="${mouserImage}" alt="Mouser de dibujo" />
        </section>
        <div class="countdown-overlay" data-countdown-host></div>
        <p class="sr-only" aria-live="assertive" data-live-countdown></p>
        <div class="finish-panel" data-finish-panel hidden>
          <strong>¡Tiempo!</strong>
          <button class="primary-button" data-action="close">Cerrar</button>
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
    this.dependencies.timer.start(
      duration,
      (remaining) => {
        this.visual?.setNumber(remaining)
        live.textContent = remaining === 0 ? 'Cero' : `${remaining} segundos`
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
  }

  private button(action: string): HTMLButtonElement {
    const button = this.root.querySelector<HTMLButtonElement>(`[data-action="${action}"]`)
    if (!button) throw new Error(`No se encontró la acción ${action}.`)
    return button
  }

  private cameraErrorMessage(error: unknown): string {
    if (error instanceof DOMException && error.name === 'NotAllowedError') {
      return 'Permiso denegado. Activa la cámara en los ajustes del navegador.'
    }
    return error instanceof Error ? error.message : 'Ha ocurrido un error con la cámara.'
  }

  private escapeHtml(value: string): string {
    const element = document.createElement('div')
    element.textContent = value
    return element.innerHTML
  }
}

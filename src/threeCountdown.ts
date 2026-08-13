import * as THREE from 'three'

export interface CountdownVisual {
  setNumber(number: number): void
  dispose(): void
}

export class ThreeCountdown implements CountdownVisual {
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10)
  private readonly sprite: THREE.Sprite
  private animationFrame = 0
  private numberChangedAt = performance.now()
  private readonly resize = () => this.resizeRenderer()

  constructor(private readonly host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.domElement.className = 'countdown-canvas'
    this.renderer.domElement.setAttribute('aria-hidden', 'true')
    this.host.append(this.renderer.domElement)

    this.camera.position.z = 2
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      transparent: true,
      depthTest: false,
    }))
    this.sprite.scale.set(1.7, 1.7, 1)
    this.scene.add(this.sprite)

    this.resizeRenderer()
    window.addEventListener('resize', this.resize)
    this.animate()
  }

  setNumber(number: number): void {
    const material = this.sprite.material as THREE.SpriteMaterial
    material.map?.dispose()
    material.map = this.createNumberTexture(number)
    material.needsUpdate = true
    this.numberChangedAt = performance.now()
  }

  dispose(): void {
    cancelAnimationFrame(this.animationFrame)
    window.removeEventListener('resize', this.resize)
    const material = this.sprite.material as THREE.SpriteMaterial
    material.map?.dispose()
    material.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  private createNumberTexture(number: number): THREE.CanvasTexture {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 1024
    const context = canvas.getContext('2d')!
    const label = String(number)
    const fontSize = label.length > 1 ? 650 : 790

    context.clearRect(0, 0, canvas.width, canvas.height)
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.font = `900 ${fontSize}px Arial Rounded MT Bold, Arial, sans-serif`
    context.lineJoin = 'round'
    context.shadowColor = 'rgba(24, 28, 51, 0.55)'
    context.shadowBlur = 35
    context.shadowOffsetY = 24
    context.lineWidth = 38
    context.strokeStyle = '#17213a'
    context.strokeText(label, 512, 500)
    context.shadowColor = 'transparent'
    context.fillStyle = '#ffffff'
    context.fillText(label, 512, 500)

    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.needsUpdate = true
    return texture
  }

  private animate = (): void => {
    const elapsed = Math.min((performance.now() - this.numberChangedAt) / 520, 1)
    const entrance = 1 - Math.pow(1 - elapsed, 3)
    const bounce = elapsed < 0.72
      ? 0.52 + entrance * 0.6
      : 1.12 - ((elapsed - 0.72) / 0.28) * 0.12
    const material = this.sprite.material as THREE.SpriteMaterial

    this.sprite.scale.setScalar(1.7 * bounce)
    material.opacity = Math.min(1, elapsed * 5)
    this.renderer.render(this.scene, this.camera)
    this.animationFrame = requestAnimationFrame(this.animate)
  }

  private resizeRenderer(): void {
    this.renderer.setSize(this.host.clientWidth || window.innerWidth, this.host.clientHeight || window.innerHeight, false)
  }
}

export class DomCountdown implements CountdownVisual {
  private readonly element = document.createElement('div')

  constructor(host: HTMLElement) {
    this.element.className = 'dom-countdown'
    this.element.setAttribute('aria-hidden', 'true')
    host.append(this.element)
  }

  setNumber(number: number): void {
    this.element.textContent = String(number)
    this.element.animate(
      [
        { transform: 'scale(.52)', opacity: 0 },
        { transform: 'scale(1.12)', opacity: 1, offset: 0.72 },
        { transform: 'scale(1)', opacity: 1 },
      ],
      { duration: 520, easing: 'ease-out' },
    )
  }

  dispose(): void {
    this.element.remove()
  }
}

export function createCountdownVisual(host: HTMLElement): CountdownVisual {
  try {
    return new ThreeCountdown(host)
  } catch {
    return new DomCountdown(host)
  }
}

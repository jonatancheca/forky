import { applyComicFilter } from './comicFilter'

export interface CameraLike {
  readonly hasMultipleCameras: boolean
  start(video: HTMLVideoElement): Promise<void>
  switch(video: HTMLVideoElement): Promise<void>
  capture(video: HTMLVideoElement): string
  stop(): void
}

type CameraMediaDevices = Pick<MediaDevices, 'getUserMedia' | 'enumerateDevices'>

export class BrowserCamera implements CameraLike {
  private stream: MediaStream | null = null
  private deviceIds: string[] = []
  private activeDeviceIndex = 0

  constructor(
    private readonly mediaDevices: CameraMediaDevices = navigator.mediaDevices,
    private readonly makeCanvas: () => HTMLCanvasElement = () => document.createElement('canvas'),
  ) {}

  get hasMultipleCameras(): boolean {
    return this.deviceIds.length > 1
  }

  async start(video: HTMLVideoElement): Promise<void> {
    if (!this.mediaDevices?.getUserMedia) {
      throw new Error('Aquest navegador no permet utilitzar la càmera.')
    }

    await this.open(video, {
      audio: false,
      video: { facingMode: { ideal: 'environment' } },
    })

    const devices = await this.mediaDevices.enumerateDevices()
    this.deviceIds = devices
      .filter((device) => device.kind === 'videoinput' && device.deviceId)
      .map((device) => device.deviceId)

    const activeId = this.stream?.getVideoTracks()[0]?.getSettings().deviceId
    const activeIndex = activeId ? this.deviceIds.indexOf(activeId) : -1
    this.activeDeviceIndex = activeIndex >= 0 ? activeIndex : 0
  }

  async switch(video: HTMLVideoElement): Promise<void> {
    if (!this.hasMultipleCameras) return

    this.activeDeviceIndex = (this.activeDeviceIndex + 1) % this.deviceIds.length
    const deviceId = this.deviceIds[this.activeDeviceIndex]

    await this.open(video, {
      audio: false,
      video: { deviceId: { exact: deviceId } },
    })
  }

  capture(video: HTMLVideoElement): string {
    if (!video.videoWidth || !video.videoHeight) {
      throw new Error('La càmera encara no està preparada. Torna-ho a provar.')
    }

    const canvas = this.makeCanvas()
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const context = canvas.getContext('2d')

    if (!context) {
      throw new Error("No s'ha pogut preparar la foto.")
    }

    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    const originalPhoto = canvas.toDataURL('image/jpeg', 0.9)

    try {
      const imageData = context.getImageData(0, 0, canvas.width, canvas.height)
      applyComicFilter(imageData.data, imageData.width, imageData.height)
      context.putImageData(imageData, 0, 0)
      return canvas.toDataURL('image/jpeg', 0.9)
    } catch {
      return originalPhoto
    }
  }

  stop(): void {
    this.stream?.getTracks().forEach((track) => track.stop())
    this.stream = null
  }

  private async open(video: HTMLVideoElement, constraints: MediaStreamConstraints): Promise<void> {
    this.stop()
    const stream = await this.mediaDevices.getUserMedia(constraints)
    this.stream = stream
    video.srcObject = stream
    video.setAttribute('playsinline', '')
    video.muted = true
    await video.play()
  }
}

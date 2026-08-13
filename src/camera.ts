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

  constructor(private readonly mediaDevices: CameraMediaDevices = navigator.mediaDevices) {}

  get hasMultipleCameras(): boolean {
    return this.deviceIds.length > 1
  }

  async start(video: HTMLVideoElement): Promise<void> {
    if (!this.mediaDevices?.getUserMedia) {
      throw new Error('Este navegador no permite usar la cámara.')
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
      throw new Error('La cámara todavía no está lista. Prueba otra vez.')
    }

    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const context = canvas.getContext('2d')

    if (!context) {
      throw new Error('No se ha podido preparar la foto.')
    }

    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.9)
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

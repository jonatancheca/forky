import { describe, expect, it, vi } from 'vitest'
import type { AlarmLike } from '../src/alarm'
import type { CameraLike } from '../src/camera'
import type { CountdownTimerLike } from '../src/countdownTimer'
import type { CountdownVisual } from '../src/threeCountdown'
import { MousersApp } from '../src/app'

function click(root: HTMLElement, action: string): void {
  root.querySelector<HTMLButtonElement>(`[data-action="${action}"]`)!.click()
}

function makeHarness(randomValues: number[]) {
  const root = document.createElement('div')
  document.body.replaceChildren(root)
  const camera: CameraLike = {
    hasMultipleCameras: false,
    start: vi.fn().mockResolvedValue(undefined),
    switch: vi.fn().mockResolvedValue(undefined),
    capture: vi.fn().mockReturnValue('data:image/jpeg;base64,photo'),
    stop: vi.fn(),
  }
  const alarm: AlarmLike = {
    prime: vi.fn().mockResolvedValue(undefined),
    play: vi.fn(),
    stop: vi.fn(),
  }
  const timer: CountdownTimerLike = {
    start: vi.fn(),
    stop: vi.fn(),
  }
  const visual: CountdownVisual = {
    setNumber: vi.fn(),
    dispose: vi.fn(),
  }
  const random = vi.fn(() => randomValues.shift() ?? 0)
  const app = new MousersApp(root, {
    random,
    camera,
    alarm,
    timer,
    makeVisual: () => visual,
  })
  app.mount()
  return { root, app, camera, alarm, timer, visual }
}

async function reachDetection(root: HTMLElement): Promise<void> {
  click(root, 'open-camera')
  await Promise.resolve()
  click(root, 'capture')
  click(root, 'detect')
}

describe('MousersApp', () => {
  it('runs the fork path and closes back to menu', async () => {
    const { root, camera } = makeHarness([0.59])
    await reachDetection(root)

    expect(root.textContent).toContain('¡Es un tenedor!')
    expect(root.querySelector('img')?.alt).toBe('Tenedor de dibujo')
    click(root, 'close')
    expect(root.textContent).toContain('Hacer foto a tenedor')
    expect(camera.stop).toHaveBeenCalled()
  })

  it('runs the Mouser countdown, alarm and cleanup path', async () => {
    const { root, timer, alarm, visual } = makeHarness([0.6, 0])
    await reachDetection(root)
    expect(root.textContent).toContain('¡Es una Mouser!')

    click(root, 'timer')
    expect(timer.start).toHaveBeenCalledWith(10, expect.any(Function), expect.any(Function))
    const [, onTick, onFinish] = vi.mocked(timer.start).mock.calls[0]
    onTick(10)
    expect(visual.setNumber).toHaveBeenCalledWith(10)

    onTick(0)
    onFinish()
    expect(alarm.play).toHaveBeenCalledOnce()
    expect(root.textContent).toContain('¡Tiempo!')

    click(root, 'close')
    expect(visual.dispose).toHaveBeenCalledOnce()
    expect(alarm.stop).toHaveBeenCalled()
    expect(root.textContent).toContain('Hacer foto a tenedor')
  })

  it('shows a clear camera permission error', async () => {
    const { root, camera } = makeHarness([0])
    vi.mocked(camera.start).mockRejectedValueOnce(new DOMException('Denied', 'NotAllowedError'))

    click(root, 'open-camera')
    await Promise.resolve()
    await Promise.resolve()

    expect(root.getAttribute('data-state')).toBe('camera')
    expect(root.textContent).toContain('Permiso denegado')
    expect(root.textContent).toContain('Volver al menú')
  })
})

import { describe, expect, it, vi } from 'vitest'
import type { AlarmLike } from '../src/alarm'
import type { CameraLike } from '../src/camera'
import type { CountdownTimerLike } from '../src/countdownTimer'
import type { CountdownVisual } from '../src/threeCountdown'
import type { RunnerGame, RunnerGameOptions } from '../src/threeRunner'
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
    beep: vi.fn(),
    play: vi.fn(),
    stop: vi.fn(),
  }
  const timer: CountdownTimerLike = {
    start: vi.fn(),
    skip: vi.fn(),
    stop: vi.fn(),
  }
  const visual: CountdownVisual = {
    setNumber: vi.fn(),
    dispose: vi.fn(),
  }
  const runner: RunnerGame = {
    dispose: vi.fn(),
  }
  const makeRunner = vi.fn((_host: HTMLElement, _options: RunnerGameOptions) => runner)
  const random = vi.fn(() => randomValues.shift() ?? 0)
  const app = new MousersApp(root, {
    random,
    camera,
    alarm,
    timer,
    makeVisual: () => visual,
    makeRunner,
  })
  app.mount()
  return { root, app, camera, alarm, timer, visual, runner, makeRunner }
}

async function reachDetection(root: HTMLElement): Promise<void> {
  click(root, 'open-camera')
  await Promise.resolve()
  click(root, 'capture')
  click(root, 'detect')
}

describe('MousersApp', () => {
  it('opens the runner from the final menu button and disposes it on exit', () => {
    const { root, makeRunner, runner } = makeHarness([])
    const menuButtons = [...root.querySelectorAll<HTMLButtonElement>('button')]
    expect(menuButtons.at(-1)?.dataset.action).toBe('open-runner')

    click(root, 'open-runner')
    expect(root.getAttribute('data-state')).toBe('runner')
    expect(makeRunner).toHaveBeenCalledOnce()

    const options = vi.mocked(makeRunner).mock.calls[0][1]
    options.onExit()
    expect(runner.dispose).toHaveBeenCalledOnce()
    expect(root.textContent).toContain('Juga a Forquilla Runner')
  })

  it('runs the fork path and closes back to menu', async () => {
    const { root, camera } = makeHarness([0.59])
    await reachDetection(root)

    expect(root.textContent).toContain('És una forquilla!')
    expect(root.textContent).toContain('Valor aleatori: 59%')
    expect(root.querySelector('img')?.alt).toBe("Dibuix d'una forquilla")
    click(root, 'close')
    expect(root.textContent).toContain('Fes una foto a una forquilla')
    expect(camera.stop).toHaveBeenCalled()
  })

  it('runs the Mouser countdown, alarm and cleanup path', async () => {
    const { root, timer, alarm, visual } = makeHarness([0.6, 0])
    await reachDetection(root)
    expect(root.textContent).toContain('És una Mouser!')
    expect(root.textContent).toContain('Valor aleatori: 60%')

    click(root, 'timer')
    expect(timer.start).toHaveBeenCalledWith(10, expect.any(Function), expect.any(Function))
    root.querySelector<HTMLElement>('.countdown-screen')!.click()
    expect(timer.skip).toHaveBeenCalledOnce()
    const [, onTick, onFinish] = vi.mocked(timer.start).mock.calls[0]
    onTick(10)
    expect(visual.setNumber).toHaveBeenCalledWith(10)
    expect(alarm.beep).toHaveBeenCalledOnce()

    onTick(0)
    expect(alarm.beep).toHaveBeenCalledOnce()
    onFinish()
    expect(alarm.play).toHaveBeenCalledOnce()
    expect(root.textContent).toContain("S'ha acabat el temps!")

    click(root, 'close')
    expect(visual.dispose).toHaveBeenCalledOnce()
    expect(alarm.stop).toHaveBeenCalled()
    expect(root.textContent).toContain('Fes una foto a una forquilla')
  })

  it('shows a clear camera permission error', async () => {
    const { root, camera } = makeHarness([0])
    vi.mocked(camera.start).mockRejectedValueOnce(new DOMException('Denied', 'NotAllowedError'))

    click(root, 'open-camera')
    await Promise.resolve()
    await Promise.resolve()

    expect(root.getAttribute('data-state')).toBe('camera')
    expect(root.textContent).toContain('Permís denegat')
    expect(root.textContent).toContain('Torna al menú')
  })
})

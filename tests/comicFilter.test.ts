import { describe, expect, it } from 'vitest'
import { applyComicFilter } from '../src/comicFilter'

describe('applyComicFilter', () => {
  it('posterizes colors while preserving alpha', () => {
    const pixels = new Uint8ClampedArray([100, 150, 200, 123])

    applyComicFilter(pixels, 1, 1)

    expect([...pixels]).toEqual([64, 128, 255, 123])
  })

  it('draws dark outlines over strong color edges', () => {
    const pixels = new Uint8ClampedArray([
      200, 50, 50, 255,
      250, 250, 250, 255,
    ])

    applyComicFilter(pixels, 2, 1)

    expect([...pixels.slice(0, 4)]).toEqual([18, 25, 38, 255])
  })
})

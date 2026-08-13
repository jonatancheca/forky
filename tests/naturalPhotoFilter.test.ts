import { describe, expect, it } from 'vitest'
import { applyNaturalPhotoFilter } from '../src/naturalPhotoFilter'

describe('applyNaturalPhotoFilter', () => {
  it('gently enhances colors while preserving alpha', () => {
    const pixels = new Uint8ClampedArray([100, 150, 200, 123])

    applyNaturalPhotoFilter(pixels)

    expect([...pixels]).toEqual([98, 155, 213, 123])
  })

  it('clamps enhanced channels to the valid range', () => {
    const pixels = new Uint8ClampedArray([
      255, 255, 255, 255,
      0, 0, 0, 255,
    ])

    applyNaturalPhotoFilter(pixels)

    expect([...pixels]).toEqual([
      255, 255, 255, 255,
      0, 0, 0, 255,
    ])
  })
})

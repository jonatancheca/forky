const OUTLINE_COLOR = [18, 25, 38] as const
const EDGE_THRESHOLD = 52
const POSTER_STEP = 64

function luminance(data: Uint8ClampedArray, offset: number): number {
  return data[offset] * 0.299 + data[offset + 1] * 0.587 + data[offset + 2] * 0.114
}

function posterize(value: number): number {
  const clamped = Math.max(0, Math.min(255, value))
  return Math.min(255, Math.round(clamped / POSTER_STEP) * POSTER_STEP)
}

export function applyComicFilter(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): void {
  const source = new Uint8ClampedArray(data)

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4
      const currentLuminance = luminance(source, offset)
      const rightOffset = x + 1 < width ? offset + 4 : offset
      const belowOffset = y + 1 < height ? offset + width * 4 : offset
      const edgeStrength = Math.max(
        Math.abs(currentLuminance - luminance(source, rightOffset)),
        Math.abs(currentLuminance - luminance(source, belowOffset)),
      )

      if (edgeStrength >= EDGE_THRESHOLD) {
        data[offset] = OUTLINE_COLOR[0]
        data[offset + 1] = OUTLINE_COLOR[1]
        data[offset + 2] = OUTLINE_COLOR[2]
        continue
      }

      const red = source[offset]
      const green = source[offset + 1]
      const blue = source[offset + 2]
      const average = (red + green + blue) / 3

      data[offset] = posterize((average + (red - average) * 1.35 - 128) * 1.15 + 128)
      data[offset + 1] = posterize((average + (green - average) * 1.35 - 128) * 1.15 + 128)
      data[offset + 2] = posterize((average + (blue - average) * 1.35 - 128) * 1.15 + 128)
    }
  }
}

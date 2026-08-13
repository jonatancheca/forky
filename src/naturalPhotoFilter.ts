const BRIGHTNESS_OFFSET = 4
const CONTRAST = 1.06
const SATURATION = 1.08

function enhanceChannel(value: number, average: number): number {
  const saturated = average + (value - average) * SATURATION
  const contrasted = (saturated - 128) * CONTRAST + 128 + BRIGHTNESS_OFFSET

  return Math.round(Math.max(0, Math.min(255, contrasted)))
}

export function applyNaturalPhotoFilter(data: Uint8ClampedArray): void {
  for (let offset = 0; offset < data.length; offset += 4) {
    const red = data[offset]
    const green = data[offset + 1]
    const blue = data[offset + 2]
    const average = (red + green + blue) / 3

    data[offset] = enhanceChannel(red, average)
    data[offset + 1] = enhanceChannel(green, average)
    data[offset + 2] = enhanceChannel(blue, average)
  }
}

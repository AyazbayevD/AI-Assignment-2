import type { Metrics, Pixels, RGB, Target } from './types'

export const MAX_PIXEL_SCORE = 1 / (30 * Math.sqrt(2 * Math.PI))
// d² ranges from 0 to 3 × 255² inclusive.
export const SCORE_TABLE = Float64Array.from({ length: 195076 }, (_, d2) => Math.exp(-d2 / 1800) * MAX_PIXEL_SCORE)

export function distance(a: Pixels, b: Pixels, i: number) {
  return (a[i] - b[i]) ** 2 + (a[i + 1] - b[i + 1]) ** 2 + (a[i + 2] - b[i + 2]) ** 2
}
export function measure(data: Pixels, target: Target): Metrics {
  if (data.length !== target.data.length) throw new Error('Image dimensions do not match')
  let score = 0, sse = 0
  for (let i = 0; i < data.length; i += 4) {
    const d2 = distance(data, target.data, i)
    score += SCORE_TABLE[d2]; sse += d2
  }
  return { score, sse, rmse: Math.sqrt(sse / (target.width * target.height * 3)) }
}
export function flat(width: number, height: number, color: RGB): Pixels {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = color[0]; data[i + 1] = color[1]; data[i + 2] = color[2]; data[i + 3] = 255
  }
  return data
}
export function validateTarget(target: Target) {
  const { width, height, data } = target
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
      width > 512 || height > 512 || data.length !== width * height * 4) {
    throw new Error('Working image must be between 1 and 512 pixels per side')
  }
}

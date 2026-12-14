import { SCORE_TABLE, distance, flat } from './fitness'
import type { Pixels, RGB, Stroke, Target } from './types'

function alphaAt(s: Stroke, x: number, y: number) {
  if (s.shape === 'diamond') return Math.abs(x - s.x) + Math.abs(y - s.y) <= s.radius ? 1 : 0
  if (s.shape !== 'circle') return 1
  const d = Math.hypot(x - s.x, y - s.y) / s.radius
  if (d >= 1) return 0
  const core = 1 - s.softness
  const edge = d <= core ? 1 : (1 - d) / Math.max(0.001, s.softness)
  return s.opacity * edge * edge
}

/** Score and render use the same integer blend, including feathering and clipping. */
export function paint(data: Pixels, width: number, height: number, s: Stroke, target?: Target, commit = true) {
  let score = 0, sse = 0
  for (let y = Math.max(0, s.y - s.radius); y <= Math.min(height - 1, s.y + s.radius); y++) {
    for (let x = Math.max(0, s.x - s.radius); x <= Math.min(width - 1, s.x + s.radius); x++) {
      const alpha = alphaAt(s, x, y)
      if (alpha <= 0) continue
      const i = (y * width + x) * 4
      const r = Math.round(data[i] + (s.color[0] - data[i]) * alpha)
      const g = Math.round(data[i + 1] + (s.color[1] - data[i + 1]) * alpha)
      const b = Math.round(data[i + 2] + (s.color[2] - data[i + 2]) * alpha)
      if (target) {
        const old = distance(data, target.data, i)
        const next = (r - target.data[i]) ** 2 + (g - target.data[i + 1]) ** 2 + (b - target.data[i + 2]) ** 2
        score += SCORE_TABLE[next] - SCORE_TABLE[old]; sse += next - old
      }
      if (commit) { data[i] = r; data[i + 1] = g; data[i + 2] = b }
    }
  }
  return { score, sse }
}
export function replay(width: number, height: number, background: RGB, strokes: Stroke[], step = Infinity) {
  const pixels = flat(width, height, background)
  for (const stroke of strokes) {
    if (stroke.at > step) break
    paint(pixels, width, height, stroke)
  }
  return pixels
}

import { distance, flat, measure, validateTarget } from './fitness'
import { Random } from './random'
import { paint } from './stroke'
import type { EngineOptions, Metrics, Mode, Pixels, RGB, Stroke, Target } from './types'

export class Guided {
  readonly random: Random
  readonly pixels: Pixels
  readonly background: RGB
  readonly strokes: Stroke[] = []
  metrics: Metrics
  step = 0
  constructor(readonly target: Target, readonly options: EngineOptions, readonly mode: Mode = 'guided') {
    validateTarget(target)
    this.random = new Random(options.seed)
    this.background = options.background ?? [0, 0, 0]
    this.pixels = flat(target.width, target.height, this.background)
    this.metrics = measure(this.pixels, target)
  }
  advance() {
    const { width, height, data } = this.target
    const rng = this.random
    let p = rng.int(0, width * height - 1)
    // Studio only: bounded tournament between uniformly sampled error locations.
    if (this.options.studio && rng.next() < 0.55) {
      let worst = distance(this.pixels, data, p * 4)
      for (let j = 0; j < 5; j++) {
        const q = rng.int(0, width * height - 1), error = distance(this.pixels, data, q * 4)
        if (error > worst) { p = q; worst = error }
      }
    }
    const progress = Math.min(1, this.step / this.options.budget)
    const scale = Math.max(width, height) / 512 * this.options.brush
    const coarse = this.options.studio ? 1.8 * (1 - progress) ** 1.7 + 0.22 : 1
    const min = Math.max(1, Math.round(3 * scale))
    const max = Math.max(min, Math.round(30 * scale * coarse))
    const stroke: Stroke = {
      x: p % width, y: Math.floor(p / width), radius: rng.int(min, max),
      shape: this.mode === 'bloom' ? 'circle' : rng.next() < 0.5 ? 'square' : 'diamond',
      color: [data[p * 4], data[p * 4 + 1], data[p * 4 + 2]],
      opacity: this.mode === 'bloom' ? 0.72 : 1,
      softness: this.options.softness, at: ++this.step,
    }
    const delta = paint(this.pixels, width, height, stroke, this.target, false)
    if (delta.score > 1e-10) {
      paint(this.pixels, width, height, stroke)
      this.metrics.score += delta.score; this.metrics.sse += delta.sse
      this.metrics.rmse = Math.sqrt(this.metrics.sse / (width * height * 3))
      this.strokes.push(stroke)
    }
    if (this.step % 250 === 0) this.validate()
  }
  validate() {
    const full = measure(this.pixels, this.target)
    if (Math.abs(full.score - this.metrics.score) > 1e-7 || Math.abs(full.sse - this.metrics.sse) > 0.1) {
      throw new Error('Incremental fitness drift detected')
    }
    this.metrics = full
  }
}

import { flat, measure, validateTarget } from './fitness'
import { Random } from './random'
import { paint } from './stroke'
import type { EngineOptions, Metrics, Pixels, RGB, Target } from './types'

export const CLASSIC_COLORS: RGB[] = [
  [165, 42, 42], [255, 0, 0], [0, 128, 0], [128, 0, 128], [255, 192, 203],
  [0, 0, 0], [255, 255, 0], [255, 165, 0], [255, 255, 255], [0, 0, 255],
]
interface Member { pixels: Pixels; metrics: Metrics }
export class Classic {
  readonly random: Random
  population: Member[]
  best: Member
  step = 0
  constructor(readonly target: Target, readonly options: EngineOptions) {
    validateTarget(target)
    this.random = new Random(options.seed)
    this.population = CLASSIC_COLORS.map(c => {
      const pixels = flat(target.width, target.height, c)
      return { pixels, metrics: measure(pixels, target) }
    })
    this.best = this.rank()[0]
  }
  get pixels() { return this.best.pixels }
  get metrics() { return this.best.metrics }
  rank() {
    // Original Python sorts [fitness, index] in reverse order, including ties.
    return this.population.map((member, index) => ({ member, index }))
      .sort((a, b) => b.member.metrics.score - a.member.metrics.score || b.index - a.index).map(x => x.member)
  }
  advance() {
    const parents = this.rank().slice(0, 2), rng = this.random
    const { width, height } = this.target
    const maxRadius = Math.max(1, Math.min(30, Math.floor((Math.min(width, height) - 1) / 2)))
    const minRadius = Math.min(3, maxRadius)
    const children: Member[] = []
    for (let child = 0; child < 10; child++) {
      const pixels = new Uint8ClampedArray(width * height * 4)
      const block = rng.int(3, 30)
      for (let x = 0; x < width; x += block) {
        for (let y = 0; y < height; y += block) {
          const parent = parents[rng.int(0, 1)].pixels
          for (let yy = y; yy < Math.min(height, y + block); yy++) {
            const start = (yy * width + x) * 4, end = (yy * width + Math.min(width, x + block)) * 4
            pixels.set(parent.subarray(start, end), start)
          }
        }
      }
      // Both unmutated children also undergo crossover. No population elitism.
      if (child >= 2) {
        const x = rng.int(0, width - 1), y = rng.int(0, height - 1), i = (y * width + x) * 4
        const color = [0, 1, 2].map(c => rng.int(Math.max(0, pixels[i + c] - 16), Math.min(255, pixels[i + c] + 16))) as RGB
        const radius = rng.int(minRadius, maxRadius)
        paint(pixels, width, height, {
          x: width > 2 * radius ? rng.int(radius, width - radius - 1) : rng.int(0, width - 1),
          y: height > 2 * radius ? rng.int(radius, height - radius - 1) : rng.int(0, height - 1),
          radius, color, shape: rng.int(1, 2) === 1 ? 'square' : 'diamond', opacity: 1, softness: 0, at: this.step + 1,
        })
      }
      // A crossover changes the whole image: always rescore every pixel.
      const member = { pixels, metrics: measure(pixels, this.target) }
      children.push(member)
      if (member.metrics.score > this.best.metrics.score) this.best = member
    }
    this.population = children
    this.step++
  }
}

import { describe, expect, it } from 'vitest'
import { Classic, CLASSIC_COLORS } from './classic'
import { Guided } from './guided'
import { SCORE_TABLE, MAX_PIXEL_SCORE, flat, measure } from './fitness'
import { Random } from './random'
import { paint, replay } from './stroke'
import { Session } from './session'
import { boundedAppend, snapshotCap, nearestSnapshot } from './history'
import type { EngineOptions, Stroke, Target } from './types'

const options: EngineOptions = { seed: 2020, budget: 750, brush: 1, softness: 0.7, studio: true }
function fixture(width = 73, height = 41): Target {
  const data = flat(width, height, [0, 0, 0])
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set([x * 3 % 256, y * 5 % 256, (x * 11 + y * 13) % 256, 255], (y * width + x) * 4)
  return { width, height, data }
}
describe('fitness and painting', () => {
  it('precomputes all 195,076 possible values against the original formula', () => {
    expect(SCORE_TABLE.length).toBe(195076)
    let maxError = 0
    for (let d2 = 0; d2 <= 195075; d2++) {
      const historical = Math.exp(-0.5 * (Math.sqrt(d2) / 30) ** 2) / (30 * Math.sqrt(2 * Math.PI))
      maxError = Math.max(maxError, Math.abs(SCORE_TABLE[d2] - historical))
    }
    expect(maxError).toBeLessThan(1e-16)
    expect(measure(flat(9, 7, [255, 0, 0]), { width: 9, height: 7, data: flat(9, 7, [255, 0, 0]) }).score).toBeCloseTo(63 * MAX_PIXEL_SCORE, 12)
  })
  it('reports per-channel RGB RMSE, independently of Gaussian fitness', () => {
    const target = { width: 2, height: 3, data: flat(2, 3, [20, 40, 60]) }
    expect(measure(flat(2, 3, [10, 20, 30]), target).rmse).toBeCloseTo(Math.sqrt(1400 / 3), 10)
  })
  it.each(['square', 'diamond', 'circle'] as const)('scores actual %s pixels at a clipped edge', shape => {
    const target = fixture(), pixels = flat(target.width, target.height, [23, 67, 93])
    const before = measure(pixels, target), old = pixels.slice()
    const stroke: Stroke = { x: 0, y: 1, radius: 13, shape, color: [90, 150, 200], opacity: 0.6, softness: 0.8, at: 1 }
    const delta = paint(pixels, target.width, target.height, stroke, target, false)
    expect(pixels).toEqual(old)
    paint(pixels, target.width, target.height, stroke)
    const after = measure(pixels, target)
    expect(before.score + delta.score).toBeCloseTo(after.score, 10)
    expect(before.sse + delta.sse).toBe(after.sse)
    expect(pixels.slice(-4)).toEqual(old.slice(-4))
  })
  it('clips square and diamond corners without wrapping across non-square rows', () => {
    for (const shape of ['square', 'diamond'] as const) {
      const data = flat(11, 5, [0, 0, 0])
      paint(data, 11, 5, { x: 10, y: 0, radius: 2, shape, color: [255, 0, 0], opacity: 1, softness: 0, at: 1 })
      const painted = Array.from(data).filter((value, i) => i % 4 === 0 && value === 255).length
      expect(painted).toBe(shape === 'square' ? 9 : 6)
      expect(data[11 * 4]).toBe(0)
    }
  })
})
describe('seeded search and replay', () => {
  it.each(['guided', 'bloom'] as const)('%s replays exactly, stays deterministic, and validates deltas', mode => {
    const target = fixture(), a = new Guided(target, options, mode), b = new Guided(target, options, mode)
    const initial = a.metrics.score
    for (let i = 0; i < 750; i++) { a.advance(); b.advance() }
    expect(a.pixels).toEqual(b.pixels)
    expect(a.strokes).toEqual(b.strokes)
    expect(replay(target.width, target.height, a.background, a.strokes)).toEqual(a.pixels)
    expect(a.metrics.score).toBeGreaterThan(initial)
    expect(a.metrics.score).toBeCloseTo(measure(a.pixels, target).score, 10)
    const first = replay(target.width, target.height, a.background, a.strokes, 200)
    const uninterrupted = new Guided(target, options, mode)
    for (let i = 0; i < 200; i++) uninterrupted.advance()
    expect(first).toEqual(uninterrupted.pixels)
  })
  it('handles a one-pixel image and rejects invalid working dimensions', () => {
    const tiny = { width: 1, height: 1, data: flat(1, 1, [80, 90, 100]) }
    const g = new Guided(tiny, options); g.advance()
    expect(g.pixels).toEqual(tiny.data)
    const c = new Classic(tiny, options); c.advance()
    expect(c.pixels.length).toBe(4)
    expect(() => new Guided(fixture(513, 1), options)).toThrow('Working image')
  })
  it('uses the exact historical starting colors', () => {
    const c = new Classic(fixture(), options)
    expect(c.population).toHaveLength(10)
    expect(c.population.map(m => Array.from(m.pixels.slice(0, 3)))).toEqual(CLASSIC_COLORS)
  })
  it('crosses all ten children, mutates eight, and retains the best ever without population elitism', () => {
    const target = fixture(80, 67), c = new Classic(target, options)
    const parents = c.rank().slice(0, 2).map(p => Array.from(p.pixels.slice(0, 3)).join(','))
    const best = c.best, previous = c.metrics.score
    c.advance()
    const colors = c.population.map(member => {
      const found = new Set<string>()
      for (let i = 0; i < member.pixels.length; i += 4) found.add(Array.from(member.pixels.slice(i, i + 3)).join(','))
      return [...found]
    })
    expect(colors[0].sort()).toEqual([...parents].sort())
    expect(colors[1].sort()).toEqual([...parents].sort())
    for (let i = 2; i < 10; i++) expect(colors[i].some(color => !parents.includes(color))).toBe(true)
    expect(c.population.every(p => p !== best)).toBe(true)
    expect(c.metrics.score).toBeGreaterThanOrEqual(previous)
    let score = c.metrics.score
    for (let i = 0; i < 30; i++) {
      c.advance(); expect(c.metrics.score).toBeGreaterThanOrEqual(score); score = c.metrics.score
      expect(c.metrics.score).toBeCloseTo(measure(c.pixels, target).score, 10)
    }
  })
  it('Classic repeats exactly for a given seed', () => {
    const a = new Classic(fixture(), options), b = new Classic(fixture(), options)
    for (let i = 0; i < 8; i++) { a.advance(); b.advance() }
    expect(a.pixels).toEqual(b.pixels)
    expect(a.metrics).toEqual(b.metrics)
  })
  it('the random stream changes with a new seed', () => {
    const a = new Random(2020), b = new Random(2021)
    expect(Array.from({ length: 10 }, () => a.next())).not.toEqual(Array.from({ length: 10 }, () => b.next()))
  })
})
describe('cancellation and bounded history', () => {
  it('ignores stale updates and cancellation from a previous run after reset', () => {
    const session = new Session(); session.start(1); expect(session.accepts(1)).toBe(true)
    session.cancel(1); expect(session.accepts(1)).toBe(false)
    session.start(2); expect(session.accepts(1)).toBe(false)
    session.cancel(1); expect(session.accepts(2)).toBe(true)
    session.cancel(2); expect(session.accepts(2)).toBe(false)
  })
  it('caps snapshot bytes and keeps the first and newest samples', () => {
    const history: number[] = [], cap = snapshotCap(512, 512)
    for (let i = 0; i < 1000; i++) boundedAppend(history, i, cap)
    expect(history[0]).toBe(0); expect(history.at(-1)).toBe(999)
    expect(history.length * 512 * 512 * 4).toBeLessThanOrEqual(12 * 1024 * 1024)
    expect(nearestSnapshot([], 50)).toBeUndefined()
  })
})

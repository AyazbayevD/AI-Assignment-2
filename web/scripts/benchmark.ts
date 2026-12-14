import { readFileSync, writeFileSync } from 'node:fs'
import { cpus, totalmem, platform, arch } from 'node:os'
import { fileURLToPath } from 'node:url'
import { PNG } from 'pngjs'
import { Guided } from '../src/engine/guided'
import { measure } from '../src/engine/fitness'
import type { Metrics, Target } from '../src/engine/types'

function load(path: string): Target {
  const png = PNG.sync.read(readFileSync(fileURLToPath(new URL(path, import.meta.url))))
  return { width: png.width, height: png.height, data: new Uint8ClampedArray(png.data) }
}
const target = load('../../flowers.png')
const archive = load('../../results/RedFlowers/image41110.png')
if (target.width !== 512 || target.height !== 512 || archive.width !== 512 || archive.height !== 512) throw new Error('Expected the original full 512 × 512 flower pair')
const archived = measure(archive.data, target)
if (Math.abs(archived.score - 2330.26044) > 0.02 || Math.abs(archived.rmse - 67.51) > 0.1) throw new Error('Archive does not match the expected historical fixture')
const runs: (Metrics & { seed: number; proposals: number; accepted: number; ms: number })[] = []
for (const seed of [2020, 2021, 2022, 2023, 2024]) {
  const start = performance.now()
  const engine = new Guided(target, { seed, budget: 2000, brush: 1, softness: 0, studio: false })
  for (let n = 0; n < 2000; n++) engine.advance()
  engine.validate()
  const run = { seed, proposals: engine.step, accepted: engine.strokes.length, ...engine.metrics, ms: performance.now() - start }
  runs.push(run)
  console.log(JSON.stringify(run))
}
const median = (key: 'score' | 'rmse' | 'ms') => runs.map(x => x[key]).sort((a, b) => a - b)[2]
const sanity: Target = { width: 137, height: 83, data: new Uint8ClampedArray(137 * 83 * 4) }
for (let y = 0; y < sanity.height; y++) for (let x = 0; x < sanity.width; x++) {
  const i = (y * sanity.width + x) * 4
  sanity.data.set([Math.round(x / 136 * 220), Math.round(y / 82 * 180), (x + y) % 70 + 90, 255], i)
}
const check = new Guided(sanity, { seed: 2020, budget: 2000, brush: 1, softness: 0, studio: true })
const initial = { ...check.metrics }
for (let n = 0; n < 2000; n++) check.advance()
check.validate()
if (check.metrics.score <= initial.score || check.metrics.rmse >= initial.rmse) throw new Error('Non-square sanity check failed')
const report = {
  timestamp: new Date().toISOString(), runtime: process.version,
  hardware: { cpu: cpus()[0]?.model, logicalCpus: cpus().length, ramGiB: +(totalmem() / 2 ** 30).toFixed(2), platform: platform(), arch: arch() },
  configuration: { resolution: [512, 512], initial: 'black', proposals: 2000, radii: [3, 30], center: 'uniform random', shapes: 'square or diamond', objective: '2020 Gaussian', highErrorSampling: false, coarseToFine: false, archiveGeneration: 4111, archiveChild: 0 },
  archived, runs, median: { score: median('score'), rmse: median('rmse'), ms: median('ms') },
  goalsMet: median('score') > 2700 && median('rmse') < 45,
  sanity: { resolution: [137, 83], initial, final: check.metrics },
}
writeFileSync(new URL('../benchmark-results.json', import.meta.url), JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify(report, null, 2))

import { Classic } from './classic'
import { Guided } from './guided'
import { boundedAppend } from './history'
import { Session } from './session'
import type { Metrics, Pixels, Sample, Target } from './types'

export interface Racer { pixels: Pixels; metrics: Metrics; computeMs: number; steps: number; samples: Sample[] }
export interface RaceUpdate { id: number; done: boolean; wallMs: number; classic: Racer; guided: Racer; error?: string }
interface RaceRequest { type: 'start' | 'cancel'; id: number; target: Target; seed: number; timeBudgetMs: number }
const scope = self as unknown as { onmessage: (event: MessageEvent<RaceRequest>) => void; postMessage: (message: RaceUpdate | { id: number; error: string }) => void }
const session = new Session()
scope.onmessage = ({ data }) => {
  if (data.type === 'cancel') { session.cancel(data.id); return }
  session.start(data.id); void run(data)
}
async function run({ id, target, seed, timeBudgetMs }: RaceRequest) {
  try {
    const start = performance.now()
    const options = { seed, budget: Number.MAX_SAFE_INTEGER, brush: 1, softness: 0, studio: false }
    const init = performance.now(), classic = new Classic(target, options), middle = performance.now()
    const guided = new Guided(target, options), end = performance.now()
    const engines = [classic, guided], times = [middle - init, end - middle], history: Sample[][] = [[], []]
    let lastSend = 0
    const send = (done: boolean) => {
      const state = engines.map((engine, i) => {
        boundedAppend(history[i], { ...engine.metrics, step: engine.step, computeMs: times[i] }, 160)
        return { pixels: engine.pixels.slice(), metrics: { ...engine.metrics }, computeMs: times[i], steps: engine.step, samples: history[i] }
      })
      scope.postMessage({ id, done, wallMs: performance.now() - start, classic: state[0], guided: state[1] })
      lastSend = performance.now()
    }
    send(false)
    while (session.accepts(id)) {
      // One worker, alternating 8ms slices: no CPU contention between contestants.
      for (let i = 0; i < engines.length; i++) {
        const batch = performance.now()
        while (times[i] < timeBudgetMs && performance.now() - batch < 8) {
          const before = performance.now(); engines[i].advance(); times[i] += performance.now() - before
        }
        // The race has live canvases and a bounded chart, not a replay archive.
        if (engines[i] instanceof Guided) (engines[i] as Guided).strokes.length = 0
      }
      const done = times.every(t => t >= timeBudgetMs)
      if (done || performance.now() - lastSend >= 100) send(done)
      if (done) return
      await new Promise(resolve => setTimeout(resolve, 0))
    }
  } catch (e) {
    if (session.accepts(id)) scope.postMessage({ id, error: e instanceof Error ? e.message : String(e) })
  }
}

import { Classic } from './classic'
import { Guided } from './guided'
import { Session } from './session'
import { boundedAppend, snapshotCap } from './history'
import type { Sample, Snapshot, StartMessage, WorkerRequest, WorkerResponse } from './types'

const session = new Session()
const scope = self as unknown as { onmessage: (event: MessageEvent<WorkerRequest>) => void; postMessage: (message: WorkerResponse) => void }
scope.onmessage = ({ data }) => {
  if (data.type === 'cancel') { session.cancel(data.id); return }
  session.start(data.id)
  void run(data)
}

async function run(message: StartMessage) {
  const { id, target, options, mode, timeBudgetMs } = message
  try {
    const wallStart = performance.now(), initStart = performance.now()
    const engine = mode === 'classic' ? new Classic(target, options) : new Guided(target, options, mode)
    let computeMs = performance.now() - initStart, lastSend = 0, sentStrokes = 0
    const samples: Sample[] = [], snapshots: Snapshot[] = []
    const cap = snapshotCap(target.width, target.height)
    function send(done: boolean) {
      if (!session.accepts(id)) return
      const sample = { ...engine.metrics, step: engine.step, computeMs }
      boundedAppend(samples, sample, 200)
      if (engine instanceof Classic) boundedAppend(snapshots, { ...sample, pixels: engine.pixels.slice() }, cap)
      const strokes = engine instanceof Guided ? engine.strokes.slice(sentStrokes) : []
      if (engine instanceof Guided) sentStrokes = engine.strokes.length
      scope.postMessage({
        type: 'update', id, mode, step: engine.step, budget: options.budget, done,
        computeMs, wallMs: performance.now() - wallStart, metrics: { ...engine.metrics }, strokes,
        samples, snapshots, background: engine instanceof Guided ? engine.background : [0, 0, 0],
      })
      lastSend = performance.now()
    }
    send(false)
    while (session.accepts(id)) {
      const batchStart = performance.now()
      // Time races use equal active compute budgets; never charge waiting or preview delivery.
      do {
        if (timeBudgetMs !== undefined ? computeMs >= timeBudgetMs : engine.step >= options.budget) break
        const start = performance.now()
        engine.advance()
        computeMs += performance.now() - start
      } while (performance.now() - batchStart < 8)
      const done = timeBudgetMs !== undefined ? computeMs >= timeBudgetMs : engine.step >= options.budget
      if (done || performance.now() - lastSend >= 80) send(done)
      if (done) return
      // Yield after ≤8ms plus one indivisible proposal/generation. Termination is also supported by the client.
      await new Promise(resolve => setTimeout(resolve, 0))
    }
  } catch (error) {
    if (session.accepts(id)) scope.postMessage({ type: 'error', id, message: error instanceof Error ? error.message : String(error) })
  }
}

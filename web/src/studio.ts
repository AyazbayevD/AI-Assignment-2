import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import { flat, measure } from './engine/fitness'
import { nearestSnapshot } from './engine/history'
import { paint, replay } from './engine/stroke'
import { Session } from './engine/session'
import type { EngineOptions, Mode, Pixels, RGB, Sample, Snapshot, Stroke, Target, WorkerResponse } from './engine/types'

export function useStudio() {
  const target = shallowRef<Target>({ width: 1, height: 1, data: flat(1, 1, [0, 0, 0]) })
  const pixels = shallowRef<Pixels>(target.value.data)
  const mode = ref<Mode>('guided'), seed = ref(2020), detail = ref(6000), brush = ref(1), softness = ref(0.7)
  const steps = ref(0), selected = ref(0), budget = ref(6000), computeMs = ref(0), wallMs = ref(0)
  const done = ref(false), playing = ref(false), error = ref(''), accepted = ref(0), reduced = ref(false)
  const samples = shallowRef<Sample[]>([]), thumbs = ref<string[]>([]), sample = shallowRef<Sample>()
  let strokes: Stroke[] = [], snapshots: Snapshot[] = [], background: RGB = [0, 0, 0]
  let worker: Worker | undefined, id = 0, raf = 0, playbackTime = 0, previousTime = 0, drawnStep = -1, applied = 0, thumbTimer = 0
  let renderPixels: Pixels = target.value.data
  const session = new Session()
  const unit = computed(() => mode.value === 'classic' ? 'generations' : 'proposals')
  const computationProgress = computed(() => Math.min(100, steps.value / budget.value * 100))
  function stop() {
    if (worker) { worker.postMessage({ type: 'cancel', id }); worker.terminate(); worker = undefined }
    session.cancel(id)
  }
  function render(step: number) {
    const t = target.value
    if (mode.value === 'classic') {
      const snap = nearestSnapshot(snapshots, step)
      if (snap) { pixels.value = snap.pixels; sample.value = snap }
    } else {
      if (step < drawnStep || drawnStep < 0) {
        renderPixels = flat(t.width, t.height, background); applied = 0
      }
      while (applied < strokes.length && strokes[applied].at <= step) paint(renderPixels, t.width, t.height, strokes[applied++])
      pixels.value = renderPixels.slice()
      sample.value = { ...measure(renderPixels, t), step, computeMs: computeMs.value }
    }
    drawnStep = step
  }
  function seek(step: number) {
    playing.value = false; selected.value = Math.max(0, Math.min(steps.value, Math.round(step)))
    playbackTime = selected.value / budget.value * 12000; render(selected.value)
  }
  function toggle() {
    if (!playing.value && selected.value >= budget.value) { selected.value = 0; playbackTime = 0; drawnStep = -1 }
    playing.value = !playing.value
  }
  function animate(now: number) {
    const dt = previousTime ? Math.min(100, now - previousTime) : 0; previousTime = now
    if (playing.value) {
      // Only move playback time while a computed frame is available.
      if (selected.value < steps.value || !done.value) playbackTime = Math.min(12000, playbackTime + dt)
      const next = Math.min(steps.value, Math.floor(playbackTime / 12000 * budget.value))
      if (next !== selected.value) { selected.value = next; render(next) }
      if (done.value && next >= budget.value) playing.value = false
    }
    raf = requestAnimationFrame(animate)
  }
  function makeThumbs() {
    const t = target.value, canvas = document.createElement('canvas'), tiny = document.createElement('canvas')
    canvas.width = t.width; canvas.height = t.height; tiny.width = 112; tiny.height = Math.round(112 * t.height / t.width)
    thumbs.value = [0, 0.2, 0.4, 0.6, 0.8, 1].map(f => {
      const step = Math.round(steps.value * f)
      const data = mode.value === 'classic' ? nearestSnapshot(snapshots, step)?.pixels ?? flat(t.width, t.height, background) : replay(t.width, t.height, background, strokes, step)
      canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(data), t.width, t.height), 0, 0)
      tiny.getContext('2d')!.drawImage(canvas, 0, 0, tiny.width, tiny.height)
      return tiny.toDataURL('image/png')
    })
  }
  function start(nextTarget = target.value) {
    stop(); clearTimeout(thumbTimer); id++; session.start(id)
    target.value = nextTarget; steps.value = 0; selected.value = 0; computeMs.value = 0; wallMs.value = 0
    budget.value = mode.value === 'classic' ? Math.round(detail.value / 20) : detail.value
    done.value = false; error.value = ''; accepted.value = 0; samples.value = []; thumbs.value = []; sample.value = undefined
    strokes = []; snapshots = []; background = [0, 0, 0]; drawnStep = -1; applied = 0
    pixels.value = flat(nextTarget.width, nextTarget.height, background)
    playbackTime = 0; playing.value = !reduced.value
    const options: EngineOptions = { seed: seed.value, budget: budget.value, brush: brush.value, softness: softness.value, studio: true }
    worker = new Worker(new URL('./engine/worker.ts', import.meta.url), { type: 'module' })
    worker.onerror = () => { error.value = 'The painting worker stopped. Try restarting with a smaller detail budget.'; playing.value = false; stop() }
    worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
      if (!session.accepts(data.id)) return
      if (data.type === 'error') { error.value = data.message; playing.value = false; stop(); return }
      strokes.push(...data.strokes); snapshots = data.snapshots; samples.value = data.samples; background = data.background
      accepted.value = strokes.length; steps.value = data.step; computeMs.value = data.computeMs; wallMs.value = data.wallMs; done.value = data.done
      if (selected.value === 0) render(0)
      if (data.done) {
        if (reduced.value && !playing.value) { selected.value = steps.value; render(steps.value) }
        thumbTimer = window.setTimeout(makeThumbs, 50)
      }
    }
    worker.postMessage({ type: 'start', id, mode: mode.value, target: nextTarget, options })
    if (!raf) raf = requestAnimationFrame(animate)
  }
  function randomize() { seed.value = crypto.getRandomValues(new Uint32Array(1))[0]; start() }
  function stopForRace() {
    playing.value = false
    if (!done.value) { stop(); budget.value = Math.max(1, steps.value); done.value = true; makeThumbs() }
  }
  function recipe() {
    return { version: 1, mode: mode.value, seed: seed.value, width: target.value.width, height: target.value.height, background, selectedStep: selected.value, strokes: strokes.filter(s => s.at <= selected.value) }
  }
  onBeforeUnmount(() => { stop(); cancelAnimationFrame(raf); clearTimeout(thumbTimer) })
  return { target, pixels, mode, seed, detail, brush, softness, steps, selected, budget, computeMs, wallMs, done, playing, error, accepted, reduced, samples, thumbs, unit, sample, computationProgress, start, stop, seek, toggle, randomize, stopForRace, recipe }
}

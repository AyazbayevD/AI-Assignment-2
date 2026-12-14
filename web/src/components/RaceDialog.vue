<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { resizeTarget, canvasFrom } from '../images'
import type { Target } from '../engine/types'
import type { RaceUpdate, Racer } from '../engine/race.worker'
import Icon from './Icon.vue'

const props = defineProps<{ target: Target; seed: number }>()
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>(), classicCanvas = ref<HTMLCanvasElement>(), guidedCanvas = ref<HTMLCanvasElement>()
const state = shallowRef<RaceUpdate>(), running = ref(false), error = ref(''), stopped = ref(false)
const input = resizeTarget(props.target, 128)
let worker: Worker | undefined, id = 0
function render(canvas: HTMLCanvasElement | undefined, racer: Racer | undefined) {
  if (!canvas || !racer) return
  canvas.width = input.width; canvas.height = input.height
  canvas.getContext('2d')!.drawImage(canvasFrom({ ...input, data: racer.pixels }), 0, 0)
}
watch(state, () => { render(classicCanvas.value, state.value?.classic); render(guidedCanvas.value, state.value?.guided) })
function stop() { id++; worker?.terminate(); worker = undefined; running.value = false; stopped.value = true }
function start() {
  stop(); stopped.value = false; state.value = undefined; error.value = ''; running.value = true
  const activeId = id
  worker = new Worker(new URL('../engine/race.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = ({ data }: MessageEvent<RaceUpdate>) => {
    if (data.id !== activeId || id !== activeId) return
    if (data.error) { error.value = data.error; stop(); return }
    state.value = data
    if (data.done) { running.value = false; worker?.terminate(); worker = undefined }
  }
  worker.onerror = () => { error.value = 'The race worker stopped. Please try again.'; stop() }
  worker.postMessage({ type: 'start', id: activeId, target: input, seed: props.seed, timeBudgetMs: 2000 })
}
function line(racer?: Racer) {
  return racer?.samples.map(p => `${36 + Math.min(1, p.computeMs / 2000) * 594},${130 - p.rmse / 255 * 112}`).join(' ') ?? ''
}
const difference = computed(() => state.value ? state.value.classic.metrics.rmse - state.value.guided.metrics.rmse : 0)
onMounted(() => { dialog.value!.showModal(); start() })
onBeforeUnmount(stop)
</script>
<template>
  <dialog ref="dialog" class="race-dialog" @cancel.prevent="emit('close')" @click="e => { if (e.target === dialog) emit('close') }">
    <div class="race-content">
      <header class="race-header"><div><div class="eyebrow">A LITTLE FRIENDLY COMPETITION</div><h2>2020, meet today.</h2></div><button class="icon-button" aria-label="Close race" @click="emit('close')"><Icon name="close" /></button></header>
      <p class="race-intro">Same image. Same time. Two very different ways to paint.</p>
      <div class="race-conditions"><span>2.0 s active compute each</span><span>{{ input.width }} × {{ input.height }} px</span><span>Seed {{ seed }}</span></div>
      <div class="racers">
        <article class="racer"><div class="racer-heading"><span class="color-dot classic-dot"></span><h3>Classic 2020</h3><span>THE ORIGINAL</span></div><canvas ref="classicCanvas" aria-label="Classic race artwork" :style="{ aspectRatio: `${input.width}/${input.height}` }" /><p>Invents colors from its children.</p><div class="race-numbers"><div><strong>{{ state?.classic.metrics.rmse.toFixed(2) ?? '—' }}</strong><span>RGB RMSE ↓</span></div><div><strong>{{ state?.classic.metrics.score.toFixed(2) ?? '—' }}</strong><span>Best 2020 score ↑</span></div></div><small>{{ state?.classic.steps.toLocaleString() ?? '0' }} generations · {{ ((state?.classic.computeMs ?? 0) / 1000).toFixed(3) }} s compute</small></article>
        <article class="racer"><div class="racer-heading"><span class="color-dot"></span><h3>Guided Mosaic</h3><span>THE REMIX</span></div><canvas ref="guidedCanvas" aria-label="Guided race artwork" :style="{ aspectRatio: `${input.width}/${input.height}` }" /><p>Samples a target color for each shape.</p><div class="race-numbers"><div><strong>{{ state?.guided.metrics.rmse.toFixed(2) ?? '—' }}</strong><span>RGB RMSE ↓</span></div><div><strong>{{ state?.guided.metrics.score.toFixed(2) ?? '—' }}</strong><span>Best 2020 score ↑</span></div></div><small>{{ state?.guided.steps.toLocaleString() ?? '0' }} proposals · {{ ((state?.guided.computeMs ?? 0) / 1000).toFixed(3) }} s compute</small></article>
      </div>
      <div class="chart-heading"><span>IMAGE ERROR <small>Lower is closer</small></span><span>Classic <i class="classic-dot"></i> Guided <i></i></span></div>
      <svg class="error-chart" viewBox="0 0 650 153" role="img" aria-label="RGB RMSE versus active computation time for both algorithms">
        <path d="M36 18H630M36 74H630M36 130H630" class="chart-grid" /><text x="3" y="22">255</text><text x="3" y="78">128</text><text x="15" y="134">0</text><text x="36" y="150">0 s</text><text x="320" y="150">1 s</text><text x="610" y="150">2 s</text>
        <polyline :points="line(state?.classic)" stroke="#b6c8a9" /><polyline :points="line(state?.guided)" stroke="#e99bdb" />
      </svg>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p class="race-verdict" role="status">{{ running ? 'The race is on…' : stopped ? 'Stopped early. Actual compute times are shown above.' : `Guided finished with ${Math.abs(difference).toFixed(2)} ${difference >= 0 ? 'less' : 'more'} RGB error.` }}<small v-if="state">{{ (state.wallMs / 1000).toFixed(2) }} s elapsed</small></p>
      <details class="race-method"><summary>How is this fair?</summary><p>Both algorithms get 2 seconds of measured active computation, including initialization, in alternating 8 ms batches in one worker. Waiting and preview delivery are excluded. A final indivisible generation or proposal may slightly exceed the budget; actual times are shown. Both use the same input, resolution, seed and Gaussian fitness. The chart reports per-channel RGB RMSE of each best-scoring image.</p><p>One Classic generation creates and evaluates ten children. One Guided proposal tries one shape. Their counts measure different work. Classic uses the original 3–30 pixel radii; Guided scales those radii to this preview resolution. Guided also has access to target colors; Classic only uses the target for scoring.</p></details>
      <footer class="race-footer"><button class="button secondary" @click="emit('close')">Back to my studio</button><button class="button primary" @click="running ? stop() : start()"><Icon :name="running ? 'pause' : 'flag'" :size="17" />{{ running ? 'Stop race' : 'Race again' }}</button></footer>
    </div>
  </dialog>
</template>

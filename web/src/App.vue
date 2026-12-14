<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { botanicalDemo } from './demo'
import { canvasFrom, exportPng, readImage, resizeTarget } from './images'
import { useStudio } from './studio'
import type { Mode, Target } from './engine/types'
import Icon from './components/Icon.vue'
import PaintCanvas from './components/PaintCanvas.vue'
import RaceDialog from './components/RaceDialog.vue'

const studio = useStudio()
const { target, pixels, mode, seed, detail, brush, softness, steps, selected, budget, computeMs, wallMs, done, playing, error, accepted, reduced, thumbs, unit, sample, computationProgress } = studio
const source = shallowRef<Target>(), input = ref<HTMLInputElement>(), divider = ref(0), race = ref(false), about = ref(false)
const name = ref('Botanical daydream'), sourceThumb = ref(''), loading = ref(false), uploadError = ref(''), notice = ref(''), dragging = ref(false)
let fileRequest = 0, noticeTimer = 0, media: MediaQueryList | undefined
const styles: { id: Mode; name: string; caption: string; icon: string }[] = [
  { id: 'guided', name: 'Guided Mosaic', caption: 'Little shapes. A bigger picture.', icon: 'diamond' },
  { id: 'bloom', name: 'Soft Bloom', caption: 'Overlapping pools of color.', icon: 'spark' },
  { id: 'classic', name: 'Classic 2020', caption: 'The assignment that started it.', icon: 'flag' },
]
const styleName = computed(() => styles.find(s => s.id === mode.value)!.name)
const playbackLabel = computed(() => playing.value ? 'Pause playback' : selected.value >= budget.value ? 'Replay evolution' : 'Play evolution')
const selectedNumber = computed(() => mode.value === 'classic' ? sample.value?.step ?? 0 : selected.value)
function restart() { if (source.value) studio.start(mode.value === 'classic' ? resizeTarget(source.value, 160) : source.value) }
function chooseMode(value: Mode) { if (mode.value !== value) { mode.value = value; restart() } }
function demo() {
  fileRequest++; loading.value = false; uploadError.value = ''; race.value = false
  source.value = botanicalDemo(); name.value = 'Botanical daydream'; sourceThumb.value = canvasFrom(source.value).toDataURL(); restart()
}
async function load(file?: File) {
  if (!file) return
  const request = ++fileRequest; loading.value = true; uploadError.value = ''
  try {
    const next = await readImage(file)
    if (request !== fileRequest) return
    race.value = false; source.value = next; name.value = file.name.replace(/\.[^.]+$/, ''); sourceThumb.value = canvasFrom(next).toDataURL(); restart()
  } catch (e) { if (request === fileRequest) uploadError.value = e instanceof Error ? e.message : String(e) }
  finally { if (request === fileRequest) loading.value = false; if (input.value) input.value.value = '' }
}
function drop(event: DragEvent) { dragging.value = false; void load(event.dataTransfer?.files[0]) }
function flash(message: string) { notice.value = message; clearTimeout(noticeTimer); noticeTimer = window.setTimeout(() => notice.value = '', 3500) }
async function save() {
  try {
    await exportPng({ ...target.value, data: pixels.value }, `evopaint-${mode.value}-${seed.value}-frame-${selectedNumber.value}.png`)
    flash('Your selected frame is saved.')
  } catch (e) { error.value = String(e) }
}
function saveRecipe() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(studio.recipe(), null, 2)], { type: 'application/json' }))
  const link = document.createElement('a'); link.href = url; link.download = `evopaint-${seed.value}-strokes.json`; link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
function openRace() { studio.stopForRace(); race.value = true }
function updateMotion(event: MediaQueryListEvent) { reduced.value = event.matches; if (event.matches) studio.seek(steps.value) }
onMounted(() => { media = matchMedia('(prefers-reduced-motion: reduce)'); reduced.value = media.matches; media.addEventListener('change', updateMotion); demo() })
onBeforeUnmount(() => { fileRequest++; clearTimeout(noticeTimer); media?.removeEventListener('change', updateMotion) })
</script>
<template>
  <div class="app-shell" @dragover.prevent="dragging = true" @dragleave.prevent="e => { if (!e.relatedTarget) dragging = false }" @drop.prevent="drop">
    <header class="topbar">
      <a class="brand" href="./" aria-label="EvoPaint studio"><svg class="brand-mark" width="35" height="35" viewBox="0 0 64 64" aria-hidden="true"><g fill="currentColor"><ellipse cx="32" cy="32" rx="8" ry="28"/><ellipse cx="32" cy="32" rx="8" ry="28" transform="rotate(60 32 32)"/><ellipse cx="32" cy="32" rx="8" ry="28" transform="rotate(120 32 32)"/></g><circle cx="32" cy="32" r="5" fill="#171719"/></svg>EvoPaint<span class="brand-beta">STUDIO</span></a>
      <span class="topbar-note">An experiment in beautiful imperfection.</span>
      <div class="topbar-actions"><button class="text-button about-button" @click="about = !about"><Icon name="info" :size="16" />The story</button><button class="button race-button" @click="openRace"><Icon name="flag" :size="16" />Race 2020<Icon name="arrow" :size="16" /></button></div>
    </header>

    <main>
      <div class="studio-heading"><div><div class="eyebrow">FROM RANDOMNESS, SOMETHING LOVELY</div><h1>Let it grow<span>.</span></h1></div><p>Can you beat my 2020 AI assignment?<br /><span>Make a painting. Find your moment. Keep it.</span></p></div>

      <section v-if="about" class="story-panel"><button class="icon-button" aria-label="Close story" @click="about = false"><Icon name="close" /></button><h2>A small assignment, a new canvas.</h2><p>In 2020, Danat Ayazbayev taught ten colored images to evolve with squares, diamonds and a little randomness. EvoPaint brings that experiment into your browser. Classic keeps the original rules; Guided borrows one color from your photo for each proposed shape. Every mark has to earn its place by improving the score.</p><p>Your photo stays on this device. The included botanical is an original illustration made for this studio. The historical Python project, report and results remain in the repository.</p></section>

      <div class="studio-grid">
        <section class="workspace" aria-label="Painting workspace">
          <div class="workspace-top"><div><span class="live-dot" :class="{ active: playing }"></span>{{ playing ? 'EVOLVING' : 'YOUR CANVAS' }}</div><span>{{ target.width }} × {{ target.height }}<span class="dim"> px</span><span class="workspace-separator">/</span>{{ styleName }}</span></div>
          <div class="canvas-stage">
            <div class="canvas-wrap"><PaintCanvas :target="target" :pixels="pixels" :divider="divider" @divider="divider = $event" /></div>
            <div class="floating-tools" aria-label="Canvas tools"><button class="tool-button" :aria-label="playbackLabel" :title="playbackLabel" @click="studio.toggle"><Icon :name="playing ? 'pause' : 'play'" /></button><span></span><button class="tool-button" aria-label="Restart evolution" title="Restart evolution" @click="restart"><Icon name="reset" /></button><button class="tool-button" aria-label="Randomize seed" title="Try a new seed" @click="studio.randomize"><Icon name="shuffle" /></button><span></span><button class="tool-button" :class="{ selected: divider > 0 }" aria-label="Compare with original" :aria-pressed="divider > 0" title="Compare with original" @click="divider = divider > 0 ? 0 : 50"><Icon name="compare" /></button></div>
            <div class="stage-caption"><span>{{ name }}</span><span>NO TWO SEEDS ALIKE</span></div>
          </div>

          <div class="timeline">
            <div class="timeline-heading"><div><span class="eyebrow">FIND YOUR MOMENT</span><span class="timeline-tip">Scrub back. Sometimes less is more.</span></div><span class="frame-count"><strong>{{ selectedNumber.toLocaleString() }}</strong> / {{ budget.toLocaleString() }} <span>{{ unit }}</span></span></div>
            <div class="timeline-track"><div class="timeline-thumbs"><button v-for="(thumb, i) in thumbs" :key="i" :aria-label="`View ${Math.round(i / 5 * 100)} percent of evolution`" @click="studio.seek(steps * i / 5)"><img :src="thumb" alt="" /></button><div v-if="!thumbs.length" class="timeline-placeholder">{{ done ? 'Preparing your moments…' : 'Collecting your moments…' }}</div></div><input class="timeline-slider" type="range" min="0" :max="Math.max(1, steps)" :value="selected" aria-label="Evolution timeline" @input="studio.seek(Number(($event.target as HTMLInputElement).value))" /></div>
            <div class="timeline-labels"><span>THE FIRST MARK</span><span>{{ playing ? '12-second playback · computation runs independently' : 'Choose a frame, then save your artwork' }}</span><span>THE LATEST</span></div>
          </div>
        </section>

        <aside class="controls" aria-label="Painting controls">
          <section class="control-section source-section"><div class="section-heading"><h2>Your inspiration</h2><span>01</span></div><button class="source-card" @click="input?.click()"><img v-if="sourceThumb" :src="sourceThumb" alt="Original reference thumbnail" /><span><strong>{{ loading ? 'Opening image…' : name }}</strong><small>{{ source?.width }} × {{ source?.height }} · {{ name === 'Botanical daydream' ? 'Studio original' : 'On your device' }}</small></span><Icon name="upload" :size="17" /></button><button class="upload-button" @click="input?.click()"><Icon name="upload" :size="16" />Drop a photo or browse</button><div class="file-note">JPG, PNG, WebP · up to 20 MB <button v-if="name !== 'Botanical daydream'" class="inline-button" @click="demo">Use demo</button></div><input ref="input" class="file-input" type="file" accept="image/jpeg,image/png,image/webp" aria-label="Upload a photo" @change="load(($event.target as HTMLInputElement).files?.[0])" /><p v-if="uploadError" class="error" role="alert">{{ uploadError }}</p></section>
          <section class="control-section style-section"><div class="section-heading"><h2>Make it yours</h2><span>02</span></div><span class="control-label">Painting style</span><div class="style-options"><button v-for="style in styles" :key="style.id" class="style-option" :class="{ chosen: mode === style.id }" :aria-pressed="mode === style.id" @click="chooseMode(style.id)"><span class="style-icon" :class="style.id"><Icon :name="style.icon" :size="20" /></span><span><strong>{{ style.name }}</strong><small>{{ style.caption }}</small></span><span class="radio-dot"></span></button></div><label class="control-label detail-label" for="detail">Detail budget <span>{{ mode === 'classic' ? 'generations' : 'proposals' }}</span></label><select id="detail" v-model.number="detail" @change="restart"><option :value="2000">A little abstract · {{ mode === 'classic' ? '100' : '2,000' }}</option><option :value="6000">A happy medium · {{ mode === 'classic' ? '300' : '6,000' }}</option><option :value="12000">All the little things · {{ mode === 'classic' ? '600' : '12,000' }}</option></select><details class="advanced"><summary>Fine-tune the experiment<Icon name="chevron" :size="15" /></summary><div><label for="brush">Brush size <span>{{ brush.toFixed(1) }}×</span></label><input id="brush" v-model.number="brush" type="range" min="0.5" max="2" step="0.1" :disabled="mode === 'classic'" @change="restart" /><label for="softness">Softness <span>{{ Math.round(softness * 100) }}%</span></label><input id="softness" v-model.number="softness" type="range" min="0.1" max="1" step="0.05" :disabled="mode !== 'bloom'" @change="restart" /><label for="seed">Random seed</label><div class="seed-field"><input id="seed" v-model.number="seed" type="number" min="0" max="4294967295" step="1" @change="seed = Math.max(0, Math.min(4294967295, Math.floor(Number(seed) || 0))); restart()" /><button class="icon-button" aria-label="New random seed" @click="studio.randomize"><Icon name="shuffle" :size="17" /></button></div><p>{{ mode === 'classic' ? 'Classic keeps the original 3–30 px brushes and ±16 color jitter at a smaller preview resolution.' : mode === 'bloom' ? 'Softness controls each circle’s real radial falloff.' : 'Square and diamond fills stay crisp. Try Soft Bloom for softer edges.' }}</p><button v-if="mode !== 'classic'" class="inline-button" @click="saveRecipe">Download selected stroke recipe ↗</button></div></details></section>
          <section class="control-section progress-section"><div class="progress-heading"><span class="eyebrow">{{ done ? 'THE PAINTING IS READY' : 'LOOKING FOR GOOD MARKS' }}</span><span>{{ Math.round(computationProgress) }}%</span></div><div class="progress-track"><div :style="{ width: `${computationProgress}%` }"></div></div><div class="progress-stats"><span>{{ steps.toLocaleString() }} {{ unit }}<small>{{ mode === 'classic' ? 'Best-ever frame retained' : `${accepted.toLocaleString()} accepted marks` }}</small></span><span>{{ (wallMs / 1000).toFixed(2) }} s<small>{{ (computeMs / 1000).toFixed(2) }} s compute</small></span></div><div v-if="sample" class="selected-score"><span>Selected frame error</span><strong>{{ sample.rmse.toFixed(1) }} <small>RGB RMSE</small></strong></div></section>
          <button class="button primary save-button" @click="save"><Icon name="download" :size="18" />Save this moment<span>PNG</span></button><p class="save-note">Just the artwork. Exactly this frame.</p>
          <p v-if="error" class="error" role="alert">{{ error }}</p>
        </aside>
      </div>
      <footer class="studio-footer"><span><Icon name="lock" :size="13" />Your photos stay yours. Everything happens in your browser.</span><button class="text-button" @click="about = !about">Made from a little curiosity<span>2020 → NOW</span></button></footer>
    </main>
    <div v-if="dragging" class="drop-overlay"><Icon name="image" :size="48" /><h2>A new beginning.</h2><p>Drop your photo to make it a painting.</p></div>
    <div v-if="notice" class="toast" role="status"><Icon name="check" :size="17" />{{ notice }}</div>
    <RaceDialog v-if="race && source" :target="source" :seed="seed" @close="race = false" />
  </div>
</template>

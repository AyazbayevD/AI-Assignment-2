<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import type { Pixels, Target } from '../engine/types'
import Icon from './Icon.vue'

const props = defineProps<{ target: Target; pixels: Pixels; divider: number; label?: string }>()
const emit = defineEmits<{ divider: [value: number] }>()
const result = ref<HTMLCanvasElement>(), original = ref<HTMLCanvasElement>(), frame = ref<HTMLDivElement>()
function render() {
  for (const [canvas, data] of [[original.value, props.target.data], [result.value, props.pixels]] as const) {
    if (!canvas || data.length !== props.target.width * props.target.height * 4) continue
    canvas.width = props.target.width; canvas.height = props.target.height
    canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(data), props.target.width, props.target.height), 0, 0)
  }
}
function drag(event: PointerEvent) {
  const element = event.currentTarget as HTMLElement
  element.setPointerCapture(event.pointerId)
  function move(e: PointerEvent) {
    const rect = frame.value!.getBoundingClientRect()
    emit('divider', Math.max(0, Math.min(100, (e.clientX - rect.left) / rect.width * 100)))
  }
  move(event)
  element.onpointermove = move
  element.onpointerup = () => { element.onpointermove = null; element.onpointerup = null }
  element.onpointercancel = () => { element.onpointermove = null }
}
function key(event: KeyboardEvent) {
  const directions: Record<string, number> = { ArrowLeft: -2, ArrowRight: 2 }
  if (event.key in directions) { event.preventDefault(); emit('divider', Math.max(0, Math.min(100, props.divider + directions[event.key]))) }
  if (event.key === 'Home') { event.preventDefault(); emit('divider', 0) }
  if (event.key === 'End') { event.preventDefault(); emit('divider', 100) }
}
onMounted(render)
watch(() => [props.pixels, props.target], render)
</script>
<template>
  <div ref="frame" class="painting" :style="{ aspectRatio: `${target.width} / ${target.height}`, width: `min(100%, ${590 * target.width / target.height}px)` }" data-testid="painting">
    <canvas ref="result" class="result-canvas" aria-label="Selected evolved artwork" />
    <canvas ref="original" class="original-canvas" :style="{ clipPath: `inset(0 ${100 - divider}% 0 0)` }" aria-label="Original reference image" />
    <span v-if="divider > 14" class="canvas-label original-label">ORIGINAL</span>
    <span v-if="divider < 85" class="canvas-label result-label">{{ label ?? 'YOUR EVOLUTION' }}</span>
    <div class="divider" :style="{ left: `${divider}%` }" role="slider" tabindex="0" aria-label="Original and result divider" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(divider)" @pointerdown="drag" @keydown="key">
      <span class="divider-handle"><Icon name="compare" :size="17" /></span>
    </div>
  </div>
</template>

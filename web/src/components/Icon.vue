<script setup lang="ts">
defineProps<{ name: string; size?: number }>()
const paths: Record<string, string> = {
  play: 'm8 5 11 7-11 7Z', pause: 'M8 5v14M16 5v14',
  reset: 'M3 10a9 9 0 1 1 1 8M3 4v6h6',
  shuffle: 'M3 5h3c5 0 7 14 12 14h3m-4-4 4 4-4 4M3 19h3c2 0 4-3 6-7m2-4c1-2 2-3 4-3h3m-4-4 4 4-4 4',
  upload: 'M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5',
  download: 'M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4',
  compare: 'M12 2v20M8 5H3v14h5M16 5h5v14h-5',
  arrow: 'M4 12h16m-6-6 6 6-6 6', close: 'm5 5 14 14M19 5 5 19',
  chevron: 'm7 10 5 5 5-5', info: 'M12 11v6M12 7h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
  check: 'm5 12 4 4L19 6', lock: 'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5Z',
  flag: 'M5 22V3h14l-3 4 3 4H5', image: 'M3 3h18v18H3Zm0 13 5-5 4 4 3-3 6 7M15 7h.01',
  diamond: 'm12 2 10 10-10 10L2 12Z', spark: 'm12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z',
}
</script>
<template><svg :width="size ?? 20" :height="size ?? 20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="paths[name] ?? paths.spark" /></svg></template>

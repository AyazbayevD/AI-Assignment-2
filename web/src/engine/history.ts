import type { Sample, Snapshot } from './types'

// Preserve the first and newest points, uniformly thinning older history.
export function boundedAppend<T>(items: T[], item: T, cap: number) {
  items.push(item)
  if (items.length > cap) {
    const keep = items.filter((_, i) => i === 0 || i === items.length - 1 || i % 2 === 0)
    items.splice(0, items.length, ...keep)
  }
}
export function snapshotCap(width: number, height: number) {
  return Math.max(4, Math.min(48, Math.floor(12 * 1024 * 1024 / (width * height * 4))))
}
export function atOrBefore<T extends Sample>(items: T[], step: number): T | undefined {
  for (let i = items.length - 1; i >= 0; i--) if (items[i].step <= step) return items[i]
  return items[0]
}
export function nearestSnapshot(items: Snapshot[], step: number) { return atOrBefore(items, step) }
